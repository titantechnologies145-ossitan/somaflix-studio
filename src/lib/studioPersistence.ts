import type { JSONContent } from '@tiptap/core';
import type { BetaChapterScope, BetaFeedback, BetaLink, Chapter, BinderSection, ChapterSnapshot, ChapterStatus, PageBorderPreset, PublishMetadata, ReviewComment, StoryNote, StoryNoteCategory } from '../types/studio';
import { refreshStudioImageUrls } from './storage';
import { supabase } from './supabase';

export const STUDIO_STATE_KEY = 'somaflix-studio:the-art-of-beginning:v1';
export const STUDIO_SNAPSHOTS_KEY = `${STUDIO_STATE_KEY}:snapshots`;
export const STUDIO_STORY_NOTES_KEY = `${STUDIO_STATE_KEY}:story-notes`;
export const STUDIO_BETA_LINKS_KEY = `${STUDIO_STATE_KEY}:beta-links`;
export const STUDIO_BETA_FEEDBACK_KEY = `${STUDIO_STATE_KEY}:beta-feedback`;
export const STUDIO_COMMENT_REPORTS_KEY = `${STUDIO_STATE_KEY}:comment-reports`;
const LOCAL_BOOKS_INDEX_KEY = 'somaflix-studio:local-books:v1';
const LOCAL_ACTIVE_BOOK_KEY = 'somaflix-studio:local-active-book:v1';

export interface LocalStudioBookSummary {
  id: string;
  title: string;
  author: string;
  updatedAt: string;
}

export interface CloudStudioBookSummary extends LocalStudioBookSummary {}

function localBookStorageKey(bookId: string) {
  return `${STUDIO_STATE_KEY}:book:${bookId}`;
}

export function getActiveLocalStudioBookId() {
  try { return window.localStorage.getItem(LOCAL_ACTIVE_BOOK_KEY); } catch { return null; }
}

export function setActiveLocalStudioBookId(bookId: string) {
  window.localStorage.setItem(LOCAL_ACTIVE_BOOK_KEY, bookId);
}

export function registerLocalStudioBook(bookId: string, title: string, author = '') {
  const books = loadLocalStudioBooks();
  const updatedAt = new Date().toISOString();
  const next = books.some((book) => book.id === bookId)
    ? books.map((book) => book.id === bookId ? { ...book, title, author, updatedAt } : book)
    : [{ id: bookId, title, author, updatedAt }, ...books];
  window.localStorage.setItem(LOCAL_BOOKS_INDEX_KEY, JSON.stringify(next));
}

export function loadLocalStudioBooks() {
  let indexed: LocalStudioBookSummary[] = [];
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(LOCAL_BOOKS_INDEX_KEY) ?? '[]');
    if (Array.isArray(parsed)) indexed = parsed.filter((row): row is LocalStudioBookSummary => Boolean(row) && typeof row === 'object' && typeof (row as LocalStudioBookSummary).id === 'string' && typeof (row as LocalStudioBookSummary).title === 'string');
  } catch { /* The legacy local draft remains available if the index is unreadable. */ }
  try {
    const legacy = JSON.parse(window.localStorage.getItem(STUDIO_STATE_KEY) ?? 'null') as Partial<PersistedStudioState> | null;
    if (legacy && typeof legacy.bookTitle === 'string' && !indexed.some((book) => book.id === 'local-default')) {
      indexed.push({ id: 'local-default', title: legacy.bookTitle, author: '', updatedAt: legacy.savedAt ?? new Date().toISOString() });
    }
  } catch { /* Ignore corrupt optional local project index entries. */ }
  return indexed.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export type SaveStatus = 'saving' | 'saved' | 'error';

export interface PersistedStudioState {
  version: 1;
  bookTitle: string;
  chapters: Chapter[];
  activeChapterId: string;
  publishMetadata?: PublishMetadata;
  savedAt: string;
}

interface StudioStateFallback {
  bookTitle: string;
  chapters: Chapter[];
  activeChapterId: string;
  publishMetadata?: PublishMetadata;
}

export interface CloudStudioContext {
  ownerId: string;
  bookId: string;
}

export interface CloudStudioSnapshot {
  context: CloudStudioContext;
  bookTitle: string;
  bookAuthor: string;
  publishMetadata: PublishMetadata;
  chapters: Chapter[];
  comments: ReviewComment[];
}

export interface CloudStudioFallback {
  bookTitle: string;
  author: string;
  language: string;
  chapters: Chapter[];
  publishMetadata?: PublishMetadata;
}

export interface BetaLinkInput {
  label: string;
  chapterScope: BetaChapterScope;
  chapterIds: string[];
  expiresAt: string | null;
}

export interface BetaFeedbackInput {
  betaLinkId: string;
  betaToken?: string;
  bookId: string;
  chapterId: string;
  readerName: string;
  rating: number;
  reaction: string;
  note: string;
  paragraphRef?: string;
}

export interface BetaReaderContent {
  link: BetaLink;
  title: string;
  author: string;
  language: string;
  chapters: Chapter[];
}

export const DEFAULT_PUBLISH_METADATA: PublishMetadata = {
  subtitle: '',
  blurb: '',
  isbnEbook: '',
  isbnPrint: '',
  publisher: 'SomaFlix',
  publicationDate: '',
  language: 'en',
  pageOrientation: 'portrait',
  pageBorder: 'none',
  pageBorderScope: 'all-pages',
  bisacCategories: [],
  keywords: [],
  coverVariation: 'default',
  readerSlug: 'the-art-of-beginning',
};

export function normalizePublishMetadata(value: unknown, fallbackLanguage = DEFAULT_PUBLISH_METADATA.language): PublishMetadata {
  const raw = value && typeof value === 'object' ? value as Partial<PublishMetadata> : {};
  const list = (input: unknown) => Array.isArray(input)
    ? input.filter((item): item is string => typeof item === 'string').map((item) => item.trim()).filter(Boolean)
    : [];
  const pageBorders: PageBorderPreset[] = ['none', 'classic-hairline', 'double-frame', 'ornamental-corners', 'editorial-rules'];
  return {
    ...DEFAULT_PUBLISH_METADATA,
    ...raw,
    subtitle: typeof raw.subtitle === 'string' ? raw.subtitle : '',
    blurb: typeof raw.blurb === 'string' ? raw.blurb : '',
    isbnEbook: typeof raw.isbnEbook === 'string' ? raw.isbnEbook : '',
    isbnPrint: typeof raw.isbnPrint === 'string' ? raw.isbnPrint : '',
    publisher: typeof raw.publisher === 'string' ? raw.publisher : DEFAULT_PUBLISH_METADATA.publisher,
    publicationDate: typeof raw.publicationDate === 'string' ? raw.publicationDate : '',
    language: typeof raw.language === 'string' && raw.language.trim() ? raw.language : fallbackLanguage,
    pageOrientation: raw.pageOrientation === 'landscape' ? 'landscape' : 'portrait',
    pageBorder: pageBorders.includes(raw.pageBorder as PageBorderPreset) ? raw.pageBorder as PageBorderPreset : 'none',
    pageBorderScope: raw.pageBorderScope === 'chapter-openers' ? 'chapter-openers' : 'all-pages',
    bisacCategories: list(raw.bisacCategories),
    keywords: list(raw.keywords),
    coverVariation: raw.coverVariation === 'minimal' || raw.coverVariation === 'serif' ? raw.coverVariation : 'default',
    readerSlug: typeof raw.readerSlug === 'string' ? raw.readerSlug : DEFAULT_PUBLISH_METADATA.readerSlug,
    ...(typeof raw.coverLabel === 'string' ? { coverLabel: raw.coverLabel } : {}),
    ...(typeof raw.coverUrl === 'string' ? { coverUrl: raw.coverUrl } : {}),
  };
}

function isMissingPublishMetadataColumn(error: unknown) {
  const candidate = error as { code?: string; message?: string } | null;
  return candidate?.code === '42703'
    || candidate?.code === 'PGRST204'
    || /publish_metadata|column .* does not exist/i.test(candidate?.message ?? '');
}

type DbSection = 'front' | 'body' | 'back';

function toDbSection(section: BinderSection): DbSection {
  if (section === 'front-matter') return 'front';
  if (section === 'back-matter') return 'back';
  return 'body';
}

function fromDbSection(section: unknown): BinderSection {
  if (section === 'front') return 'front-matter';
  if (section === 'back') return 'back-matter';
  return 'body';
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function normalizeChapterStatus(value: unknown): ChapterStatus {
  if (value === 'locked' || value === 'Locked') return 'locked';
  if (value === 'under_review' || value === 'In review') return 'under_review';
  return 'draft';
}

function isChapter(value: unknown): value is Chapter {
  if (!value || typeof value !== 'object') return false;
  const chapter = value as Partial<Chapter>;
  return typeof chapter.id === 'string'
    && typeof chapter.title === 'string'
    && typeof chapter.section === 'string'
    && typeof chapter.wordCount === 'number'
    && !!chapter.content
    && typeof chapter.content === 'object';
}

function initialsFor(name: string) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
  return initials || 'SF';
}

function formatCommentTimestamp(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Recently';
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function chapterRowsForInsert(bookId: string, chapters: Chapter[]) {
  const positions: Record<DbSection, number> = { front: 0, body: 0, back: 0 };
  return chapters.map((chapter) => {
    const section = toDbSection(chapter.section);
    return {
      book_id: bookId,
      section,
      title: chapter.title,
      sort_order: positions[section]++,
      status: normalizeChapterStatus(chapter.status),
      content: cloneJson(chapter.content),
      word_count: chapter.wordCount,
    };
  });
}

function mapChapterRow(row: Record<string, unknown>, content: JSONContent): Chapter {
  return {
    id: String(row.id),
    title: String(row.title ?? 'Untitled chapter'),
    section: fromDbSection(row.section),
    content,
    wordCount: Number(row.word_count ?? 0),
    status: normalizeChapterStatus(row.status),
    updatedAt: typeof row.updated_at === 'string' ? row.updated_at : undefined,
  };
}

async function mapSnapshotRow(row: Record<string, unknown>): Promise<ChapterSnapshot> {
  const rawContent = (row.content && typeof row.content === 'object'
    ? row.content
    : { type: 'doc', content: [] }) as JSONContent;
  return {
    id: String(row.id),
    bookId: String(row.book_id),
    chapterId: String(row.chapter_id),
    label: String(row.label ?? 'Snapshot'),
    content: await refreshStudioImageUrls(rawContent),
    wordCount: Number(row.word_count ?? 0),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

function mapCommentRow(row: Record<string, unknown>, chapterTitle: string): ReviewComment {
  const author = String(row.author_name ?? 'Studio author');
  const createdAt = String(row.created_at ?? '');
  return {
    id: String(row.id),
    chapterId: String(row.chapter_id),
    author,
    initials: initialsFor(author),
    location: `${chapterTitle} · chapter`,
    body: String(row.body ?? ''),
    timestamp: formatCommentTimestamp(createdAt),
    resolved: Boolean(row.resolved),
  };
}

async function insertStarterChapters(bookId: string, chapters: Chapter[]) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('studio_chapters')
    .insert(chapterRowsForInsert(bookId, chapters))
    .select('id, book_id, section, title, sort_order, status, content, word_count, updated_at');
  if (error) throw error;
  return data ?? [];
}

export async function listCloudStudioBooks(ownerId: string): Promise<CloudStudioBookSummary[]> {
  if (!supabase) throw new Error('Supabase is not configured.');
  let rows: Record<string, unknown>[];
  const withMetadata = await supabase.from('studio_books').select('id, title, author, updated_at').eq('owner_id', ownerId).order('updated_at', { ascending: false });
  if (withMetadata.error) throw withMetadata.error;
  rows = (withMetadata.data ?? []) as Record<string, unknown>[];
  return rows.map((row) => ({ id: String(row.id), title: String(row.title ?? 'Untitled book'), author: String(row.author ?? ''), updatedAt: String(row.updated_at ?? '') }));
}

export async function createCloudStudioBook(ownerId: string, input: { title: string; author: string; chapters: Chapter[]; publishMetadata: PublishMetadata }): Promise<CloudStudioSnapshot> {
  if (!supabase) throw new Error('Supabase is not configured.');
  let book: Record<string, unknown>;
  const created = await supabase.from('studio_books')
    .insert({ owner_id: ownerId, title: input.title, author: input.author, language: input.publishMetadata.language, publish_metadata: normalizePublishMetadata(input.publishMetadata) })
    .select('id, title, author, language, publish_metadata, updated_at')
    .single();
  if (created.error && isMissingPublishMetadataColumn(created.error)) {
    const legacy = await supabase.from('studio_books')
      .insert({ owner_id: ownerId, title: input.title, author: input.author, language: input.publishMetadata.language })
      .select('id, title, author, language, updated_at')
      .single();
    if (legacy.error) throw legacy.error;
    book = legacy.data as Record<string, unknown>;
  } else {
    if (created.error) throw created.error;
    book = created.data as Record<string, unknown>;
  }
  const bookId = String(book.id);
  try {
    const rows = await insertStarterChapters(bookId, input.chapters);
    const chapters = await Promise.all(rows.map(async (row) => {
      const record = row as Record<string, unknown>;
      const rawContent = (record.content && typeof record.content === 'object' ? record.content : { type: 'doc', content: [] }) as JSONContent;
      return mapChapterRow(record, await refreshStudioImageUrls(rawContent));
    }));
    const sectionOrder: Record<BinderSection, number> = { 'front-matter': 0, body: 1, 'back-matter': 2 };
    chapters.sort((a, b) => sectionOrder[a.section] - sectionOrder[b.section]);
    return {
      context: { ownerId, bookId },
      bookTitle: String(book.title ?? input.title),
      bookAuthor: String(book.author ?? input.author),
      publishMetadata: normalizePublishMetadata(book.publish_metadata ?? input.publishMetadata, String(book.language ?? input.publishMetadata.language)),
      chapters,
      comments: [],
    };
  } catch (error) {
    await supabase.from('studio_books').delete().eq('id', bookId).eq('owner_id', ownerId);
    throw error;
  }
}

export async function loadCloudStudioState(ownerId: string, fallback: CloudStudioFallback, requestedBookId?: string): Promise<CloudStudioSnapshot> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const withMetadata = requestedBookId
    ? await supabase.from('studio_books').select('id, title, author, language, publish_metadata, updated_at').eq('owner_id', ownerId).eq('id', requestedBookId).maybeSingle()
    : await supabase.from('studio_books').select('id, title, author, language, publish_metadata, updated_at').eq('owner_id', ownerId).order('updated_at', { ascending: false }).limit(1).maybeSingle();
  let existingBook = withMetadata.data as Record<string, unknown> | null;
  if (withMetadata.error && isMissingPublishMetadataColumn(withMetadata.error)) {
    const legacy = requestedBookId
      ? await supabase.from('studio_books').select('id, title, author, language, updated_at').eq('owner_id', ownerId).eq('id', requestedBookId).maybeSingle()
      : await supabase.from('studio_books').select('id, title, author, language, updated_at').eq('owner_id', ownerId).order('updated_at', { ascending: false }).limit(1).maybeSingle();
    if (legacy.error) throw legacy.error;
    existingBook = legacy.data as Record<string, unknown> | null;
  } else if (withMetadata.error) {
    throw withMetadata.error;
  }

  let book = existingBook as Record<string, unknown> | null;
  if (!book) {
    const metadata = normalizePublishMetadata(fallback.publishMetadata, fallback.language);
    const createdWithMetadata = await supabase
      .from('studio_books')
      .insert({ owner_id: ownerId, title: fallback.bookTitle, author: fallback.author, language: fallback.language, publish_metadata: metadata })
      .select('id, title, author, language, publish_metadata, updated_at')
      .single();
    if (createdWithMetadata.error && isMissingPublishMetadataColumn(createdWithMetadata.error)) {
      const legacy = await supabase
        .from('studio_books')
        .insert({ owner_id: ownerId, title: fallback.bookTitle, author: fallback.author, language: fallback.language })
        .select('id, title, author, language, updated_at')
        .single();
      if (legacy.error) throw legacy.error;
      book = legacy.data as Record<string, unknown>;
    } else {
      if (createdWithMetadata.error) throw createdWithMetadata.error;
      book = createdWithMetadata.data as Record<string, unknown>;
    }
  }

  const bookId = String(book.id);
  const { data: chapterRows, error: chapterError } = await supabase
    .from('studio_chapters')
    .select('id, book_id, section, title, sort_order, status, content, word_count, updated_at')
    .eq('book_id', bookId)
    .order('section', { ascending: true })
    .order('sort_order', { ascending: true });
  if (chapterError) throw chapterError;

  const rows = chapterRows ?? [];
  const sourceRows = rows.length ? rows : await insertStarterChapters(bookId, fallback.chapters);
  const chapters = await Promise.all(sourceRows.map(async (row) => {
    const rawContent = (row.content && typeof row.content === 'object'
      ? row.content
      : { type: 'doc', content: [] }) as JSONContent;
    const content = await refreshStudioImageUrls(rawContent);
    return mapChapterRow(row as Record<string, unknown>, content);
  }));
  const sectionOrder: Record<BinderSection, number> = { 'front-matter': 0, body: 1, 'back-matter': 2 };
  chapters.sort((a, b) => sectionOrder[a.section] - sectionOrder[b.section]);

  const chapterTitles = new Map(chapters.map((chapter) => [chapter.id, chapter.title]));
  const { data: commentRows, error: commentError } = await supabase
    .from('studio_comments')
    .select('id, book_id, chapter_id, author_name, body, resolved, created_at')
    .eq('book_id', bookId)
    .order('created_at', { ascending: true });
  if (commentError) throw commentError;

  return {
    context: { ownerId, bookId },
    bookTitle: String(book.title ?? fallback.bookTitle),
    bookAuthor: String(book.author ?? fallback.author),
    publishMetadata: normalizePublishMetadata(book.publish_metadata ?? fallback.publishMetadata, String(book.language ?? fallback.language)),
    chapters,
    comments: (commentRows ?? []).map((row) => mapCommentRow(row as Record<string, unknown>, chapterTitles.get(String(row.chapter_id)) ?? 'Chapter')),
  };
}

export async function saveCloudStudioState(context: CloudStudioContext, bookTitle: string, chapters: Chapter[], publishMetadata?: PublishMetadata, confirmedDeletedChapterIds: string[] = []) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const now = new Date().toISOString();
  const metadata = normalizePublishMetadata(publishMetadata);
  const withMetadata = await supabase
    .from('studio_books')
    .update({ title: bookTitle, language: metadata.language, updated_at: now, publish_metadata: metadata })
    .eq('id', context.bookId)
    .eq('owner_id', context.ownerId);
  if (withMetadata.error && isMissingPublishMetadataColumn(withMetadata.error)) {
    const legacy = await supabase
      .from('studio_books')
      .update({ title: bookTitle, language: metadata.language, updated_at: now })
      .eq('id', context.bookId)
      .eq('owner_id', context.ownerId);
    if (legacy.error) throw legacy.error;
  } else if (withMetadata.error) {
    throw withMetadata.error;
  }

  const { data: existingRows, error: existingError } = await supabase
    .from('studio_chapters')
    .select('id')
    .eq('book_id', context.bookId);
  if (existingError) throw existingError;
  const existingIds = new Set((existingRows ?? []).map((row) => String((row as { id?: unknown }).id ?? '')));
  const positions: Record<DbSection, number> = { front: 0, body: 0, back: 0 };
  for (const chapter of chapters) {
    const section = toDbSection(chapter.section);
    const values = {
      section,
      title: chapter.title,
      sort_order: positions[section]++,
      status: normalizeChapterStatus(chapter.status),
      content: cloneJson(chapter.content),
      word_count: chapter.wordCount,
      updated_at: now,
    };
    const result = existingIds.has(chapter.id)
      ? await supabase.from('studio_chapters').update(values).eq('id', chapter.id).eq('book_id', context.bookId)
      : await supabase.from('studio_chapters').insert({ id: chapter.id, book_id: context.bookId, ...values });
    if (result.error) throw result.error;
  }
  const explicitlyDeletedIds = [...new Set(confirmedDeletedChapterIds.filter((id) => typeof id === 'string' && id.length > 0))];
  if (explicitlyDeletedIds.length) {
    const { error } = await supabase.from('studio_chapters').delete().eq('book_id', context.bookId).in('id', explicitlyDeletedIds);
    if (error) throw error;
  }
  return { syncedAt: now };
}

export async function deleteCloudChapter(context: CloudStudioContext, chapterId: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase
    .from('studio_chapters')
    .delete()
    .eq('id', chapterId)
    .eq('book_id', context.bookId);
  if (error) throw error;
}

const BETA_LINK_SELECT = 'id, book_id, owner_id, token, label, chapter_scope, chapter_ids, active, expires_at, created_at';
const BETA_FEEDBACK_SELECT = 'id, beta_link_id, book_id, chapter_id, reader_name, rating, reaction, note, paragraph_ref, created_at';

function randomBetaToken() {
  const uuid = globalThis.crypto?.randomUUID?.();
  return uuid ? uuid.replace(/-/g, '') : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}

function mapBetaLinkRow(row: Record<string, unknown>): BetaLink {
  const bookId = row.book_id ?? row.bookId;
  const ownerId = row.owner_id ?? row.ownerId;
  const chapterScope = row.chapter_scope ?? row.chapterScope;
  const chapterIds = row.chapter_ids ?? row.chapterIds;
  const expiresAt = row.expires_at ?? row.expiresAt;
  const createdAt = row.created_at ?? row.createdAt;
  return {
    id: String(row.id), bookId: String(bookId ?? 'local-book'), ownerId: String(ownerId ?? 'local-owner'), token: String(row.token),
    label: String(row.label ?? 'Beta reader link'), chapterScope: chapterScope === 'selected' ? 'selected' : 'all',
    chapterIds: Array.isArray(chapterIds) ? chapterIds.filter((id): id is string => typeof id === 'string') : [],
    active: row.active !== false, expiresAt: typeof expiresAt === 'string' ? expiresAt : null,
    createdAt: String(createdAt ?? new Date().toISOString()),
  };
}

function mapBetaFeedbackRow(row: Record<string, unknown>): BetaFeedback {
  const rating = Number(row.rating ?? 0);
  return {
    id: String(row.id), betaLinkId: String(row.beta_link_id ?? row.betaLinkId), bookId: String(row.book_id ?? row.bookId), chapterId: String(row.chapter_id ?? row.chapterId),
    readerName: String(row.reader_name ?? row.readerName ?? 'Anonymous reader'), rating: Math.max(1, Math.min(5, Number.isFinite(rating) ? rating : 1)),
    reaction: String(row.reaction ?? ''), note: String(row.note ?? ''), paragraphRef: String(row.paragraph_ref ?? row.paragraphRef ?? ''),
    createdAt: String(row.created_at ?? row.createdAt ?? new Date().toISOString()),
  };
}

function betaLinkIsUsable(link: BetaLink) {
  return link.active && (!link.expiresAt || new Date(link.expiresAt).getTime() > Date.now());
}

export async function loadCloudBetaLinks(context: CloudStudioContext) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.from('studio_beta_links').select(BETA_LINK_SELECT).eq('book_id', context.bookId).eq('owner_id', context.ownerId).order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => mapBetaLinkRow(row as Record<string, unknown>));
}

export async function createCloudBetaLink(context: CloudStudioContext, input: BetaLinkInput) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.from('studio_beta_links').insert({
    book_id: context.bookId, owner_id: context.ownerId, token: randomBetaToken(),
    label: input.label.trim() || 'Beta reader link', chapter_scope: input.chapterScope,
    chapter_ids: input.chapterScope === 'selected' ? input.chapterIds : [], active: true, expires_at: input.expiresAt || null,
  }).select(BETA_LINK_SELECT).single();
  if (error) throw error;
  return mapBetaLinkRow(data as Record<string, unknown>);
}

export async function deactivateCloudBetaLink(context: CloudStudioContext, linkId: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.from('studio_beta_links').update({ active: false }).eq('id', linkId).eq('book_id', context.bookId).eq('owner_id', context.ownerId);
  if (error) throw error;
}

export async function deleteCloudBetaLink(context: CloudStudioContext, linkId: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.from('studio_beta_links').delete().eq('id', linkId).eq('book_id', context.bookId).eq('owner_id', context.ownerId);
  if (error) throw error;
}

export async function loadCloudBetaFeedback(context: CloudStudioContext) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.from('studio_beta_feedback').select(BETA_FEEDBACK_SELECT).eq('book_id', context.bookId).order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => mapBetaFeedbackRow(row as Record<string, unknown>));
}

export async function loadCloudBetaLinkByToken(token: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.rpc('studio_get_beta_reader_payload', { input_token: token });
  if (error) throw error;
  if (!data) return null;
  const payload = data as { link?: Record<string, unknown> };
  return payload.link ? mapBetaLinkRow(payload.link) : null;
}

export async function loadCloudBetaReaderContent(token: string): Promise<BetaReaderContent | null> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.rpc('studio_get_beta_reader_payload', { input_token: token });
  if (error) throw error;
  if (!data || typeof data !== 'object') return null;
  const payload = data as { link?: Record<string, unknown>; book?: Record<string, unknown>; chapters?: unknown[] };
  if (!payload.link || !payload.book) return null;
  const link = mapBetaLinkRow(payload.link);
  const sectionOrder: Record<BinderSection, number> = { 'front-matter': 0, body: 1, 'back-matter': 2 };
  const chapters = await Promise.all((payload.chapters ?? []).map(async (row) => {
    const record = row as Record<string, unknown>;
    const rawContent = (record.content && typeof record.content === 'object' ? record.content : { type: 'doc', content: [] }) as JSONContent;
    let content = rawContent;
    try { content = await refreshStudioImageUrls(rawContent); } catch { /* Text remains available if private assets cannot be signed. */ }
    return mapChapterRow(record, content);
  }));
  chapters.sort((a, b) => sectionOrder[a.section] - sectionOrder[b.section] || a.title.localeCompare(b.title));
  return { link, title: String(payload.book.title ?? 'SomaFlix book'), author: String(payload.book.author ?? ''), language: String(payload.book.language ?? 'en'), chapters };
}

export async function createCloudBetaFeedback(input: BetaFeedbackInput) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.rpc('studio_submit_beta_feedback', {
    input_token: input.betaToken ?? input.betaLinkId,
    input_chapter_id: input.chapterId,
    input_reader_name: input.readerName,
    input_rating: Math.max(1, Math.min(5, Math.round(input.rating))),
    input_reaction: input.reaction,
    input_note: input.note,
    input_paragraph_ref: input.paragraphRef?.trim() || null,
  });
  if (error) throw error;
}

function readLocalBetaLinks() {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STUDIO_BETA_LINKS_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.map((row) => mapBetaLinkRow(row as Record<string, unknown>)) : [];
  } catch { return [] as BetaLink[]; }
}

function writeLocalBetaLinks(links: BetaLink[]) {
  window.localStorage.setItem(STUDIO_BETA_LINKS_KEY, JSON.stringify(links));
}

function readLocalBetaFeedback() {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STUDIO_BETA_FEEDBACK_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.map((row) => mapBetaFeedbackRow(row as Record<string, unknown>)) : [];
  } catch { return [] as BetaFeedback[]; }
}

function writeLocalBetaFeedback(feedback: BetaFeedback[]) {
  window.localStorage.setItem(STUDIO_BETA_FEEDBACK_KEY, JSON.stringify(feedback));
}

export function loadLocalBetaLinks(bookId = 'local-book') {
  return readLocalBetaLinks().filter((link) => link.bookId === bookId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function createLocalBetaLink(ownerId: string, bookId: string, input: BetaLinkInput) {
  const now = new Date().toISOString();
  const link: BetaLink = { id: `local-beta-${Date.now()}`, bookId, ownerId, token: randomBetaToken(), label: input.label.trim() || 'Beta reader link', chapterScope: input.chapterScope, chapterIds: input.chapterScope === 'selected' ? input.chapterIds : [], active: true, expiresAt: input.expiresAt || null, createdAt: now };
  writeLocalBetaLinks([...readLocalBetaLinks(), link]);
  return link;
}

export function updateLocalBetaLink(linkId: string, update: Partial<Pick<BetaLink, 'active'>>) {
  writeLocalBetaLinks(readLocalBetaLinks().map((link) => link.id === linkId ? { ...link, ...update } : link));
}

export function deleteLocalBetaLink(linkId: string) {
  writeLocalBetaLinks(readLocalBetaLinks().filter((link) => link.id !== linkId));
}

export function loadLocalBetaLinkByToken(token: string) {
  const link = readLocalBetaLinks().find((item) => item.token === token);
  return link && betaLinkIsUsable(link) ? link : null;
}

export function loadLocalBetaFeedback(bookId = 'local-book') {
  return readLocalBetaFeedback().filter((feedback) => feedback.bookId === bookId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function createLocalBetaFeedback(input: BetaFeedbackInput) {
  const feedback: BetaFeedback = {
    id: `local-feedback-${Date.now()}-${Math.random().toString(16).slice(2)}`, betaLinkId: input.betaLinkId, bookId: input.bookId, chapterId: input.chapterId,
    readerName: input.readerName.trim() || 'Anonymous reader', rating: Math.max(1, Math.min(5, Math.round(input.rating))), reaction: input.reaction,
    note: input.note.trim(), paragraphRef: input.paragraphRef?.trim() ?? '', createdAt: new Date().toISOString(),
  };
  writeLocalBetaFeedback([...readLocalBetaFeedback(), feedback]);
  return feedback;
}

export async function loadCloudChapterSnapshots(context: CloudStudioContext, chapterId: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('studio_chapter_snapshots')
    .select('id, book_id, chapter_id, owner_id, label, content, word_count, created_at')
    .eq('book_id', context.bookId)
    .eq('chapter_id', chapterId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return Promise.all((data ?? []).map((row) => mapSnapshotRow(row as Record<string, unknown>)));
}

export async function createCloudChapterSnapshot(context: CloudStudioContext, chapter: Chapter, label: string, snapshotId?: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('studio_chapter_snapshots')
    .insert({
      ...(snapshotId ? { id: snapshotId } : {}),
      book_id: context.bookId,
      chapter_id: chapter.id,
      owner_id: context.ownerId,
      label: label.trim() || 'Snapshot',
      content: cloneJson(chapter.content),
      word_count: chapter.wordCount,
    })
    .select('id, book_id, chapter_id, owner_id, label, content, word_count, created_at')
    .single();
  if (error) throw error;
  return mapSnapshotRow(data as Record<string, unknown>);
}

export async function deleteCloudChapterSnapshot(context: CloudStudioContext, snapshotId: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase
    .from('studio_chapter_snapshots')
    .delete()
    .eq('id', snapshotId)
    .eq('book_id', context.bookId);
  if (error) throw error;
}

function readLocalSnapshots(): ChapterSnapshot[] {
  try {
    const raw = window.localStorage.getItem(STUDIO_SNAPSHOTS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((snapshot): snapshot is ChapterSnapshot => Boolean(snapshot) && typeof snapshot === 'object' && typeof (snapshot as ChapterSnapshot).id === 'string' && typeof (snapshot as ChapterSnapshot).chapterId === 'string');
  } catch {
    return [];
  }
}

function writeLocalSnapshots(snapshots: ChapterSnapshot[]) {
  window.localStorage.setItem(STUDIO_SNAPSHOTS_KEY, JSON.stringify(snapshots));
}

export function loadLocalChapterSnapshots(chapterId: string) {
  return readLocalSnapshots()
    .filter((snapshot) => snapshot.chapterId === chapterId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function createLocalChapterSnapshot(chapter: Chapter, label: string): ChapterSnapshot {
  const snapshot: ChapterSnapshot = {
    id: globalThis.crypto?.randomUUID?.() ?? `local-snapshot-${Date.now()}`,
    bookId: 'local-book',
    chapterId: chapter.id,
    label: label.trim() || 'Snapshot',
    content: cloneJson(chapter.content),
    wordCount: chapter.wordCount,
    createdAt: new Date().toISOString(),
  };
  writeLocalSnapshots([...readLocalSnapshots(), snapshot]);
  return snapshot;
}

export function deleteLocalChapterSnapshot(snapshotId: string) {
  writeLocalSnapshots(readLocalSnapshots().filter((snapshot) => snapshot.id !== snapshotId));
}

function normalizeStoryNoteCategory(value: unknown): StoryNoteCategory {
  return value === 'character' || value === 'location' || value === 'timeline' || value === 'research'
    ? value
    : 'research';
}

function mapStoryNoteRow(row: Record<string, unknown>): StoryNote {
  const now = new Date().toISOString();
  return {
    id: String(row.id),
    bookId: String(row.book_id ?? 'local-book'),
    ownerId: String(row.owner_id ?? 'local-owner'),
    category: normalizeStoryNoteCategory(row.category),
    title: String(row.title ?? 'Untitled note'),
    body: String(row.body ?? ''),
    updatedAt: String(row.updated_at ?? now),
    createdAt: String(row.created_at ?? now),
  };
}

const STORY_NOTE_SELECT = 'id, book_id, owner_id, category, title, body, updated_at, created_at';

export async function loadCloudStoryNotes(context: CloudStudioContext) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('studio_story_notes')
    .select(STORY_NOTE_SELECT)
    .eq('book_id', context.bookId)
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => mapStoryNoteRow(row as Record<string, unknown>));
}

export async function createCloudStoryNote(context: CloudStudioContext, input: Pick<StoryNote, 'category' | 'title' | 'body'>) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('studio_story_notes')
    .insert({
      book_id: context.bookId,
      owner_id: context.ownerId,
      category: input.category,
      title: input.title.trim(),
      body: input.body,
    })
    .select(STORY_NOTE_SELECT)
    .single();
  if (error) throw error;
  return mapStoryNoteRow(data as Record<string, unknown>);
}

export async function updateCloudStoryNote(context: CloudStudioContext, note: StoryNote) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('studio_story_notes')
    .update({ category: note.category, title: note.title.trim(), body: note.body })
    .eq('id', note.id)
    .eq('book_id', context.bookId)
    .select(STORY_NOTE_SELECT)
    .single();
  if (error) throw error;
  return mapStoryNoteRow(data as Record<string, unknown>);
}

export async function deleteCloudStoryNote(context: CloudStudioContext, noteId: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase
    .from('studio_story_notes')
    .delete()
    .eq('id', noteId)
    .eq('book_id', context.bookId);
  if (error) throw error;
}

function readLocalStoryNotes(): StoryNote[] {
  try {
    const raw = window.localStorage.getItem(STUDIO_STORY_NOTES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((note): note is Record<string, unknown> => Boolean(note) && typeof note === 'object' && typeof (note as Record<string, unknown>).id === 'string')
      .map((note) => mapStoryNoteRow(note));
  } catch {
    return [];
  }
}

function writeLocalStoryNotes(notes: StoryNote[]) {
  window.localStorage.setItem(STUDIO_STORY_NOTES_KEY, JSON.stringify(notes));
}

export function loadLocalStoryNotes(bookId?: string) {
  return readLocalStoryNotes().filter((note) => !bookId || note.bookId === bookId).sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

export function createLocalStoryNote(ownerId: string, bookId: string, input: Pick<StoryNote, 'category' | 'title' | 'body'>) {
  const now = new Date().toISOString();
  const note: StoryNote = {
    id: globalThis.crypto?.randomUUID?.() ?? `local-note-${Date.now()}`,
    bookId,
    ownerId,
    category: input.category,
    title: input.title.trim(),
    body: input.body,
    updatedAt: now,
    createdAt: now,
  };
  writeLocalStoryNotes([...readLocalStoryNotes(), note]);
  return note;
}

export function updateLocalStoryNote(note: StoryNote) {
  const updated: StoryNote = { ...note, title: note.title.trim(), updatedAt: new Date().toISOString() };
  const notes = readLocalStoryNotes();
  writeLocalStoryNotes(notes.some((item) => item.id === note.id)
    ? notes.map((item) => item.id === note.id ? updated : item)
    : [...notes, updated]);
  return updated;
}

export function deleteLocalStoryNote(noteId: string) {
  writeLocalStoryNotes(readLocalStoryNotes().filter((note) => note.id !== noteId));
}

export async function createCloudComment(context: CloudStudioContext, chapterId: string, authorName: string, body: string, chapterTitle: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('studio_comments')
    .insert({ book_id: context.bookId, chapter_id: chapterId, author_name: authorName, body, resolved: false })
    .select('id, book_id, chapter_id, author_name, body, resolved, created_at')
    .single();
  if (error) throw error;
  return mapCommentRow(data as Record<string, unknown>, chapterTitle);
}

export async function updateCloudComment(context: CloudStudioContext, commentId: string, resolved: boolean) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase
    .from('studio_comments')
    .update({ resolved })
    .eq('id', commentId)
    .eq('book_id', context.bookId);
  if (error) throw error;
}

export async function deleteCloudComment(context: CloudStudioContext, commentId: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase
    .from('studio_comments')
    .delete()
    .eq('id', commentId)
    .eq('book_id', context.bookId);
  if (error) throw error;
}

export interface CommentReportInput {
  commentId: string;
  authorName: string;
  commentBody: string;
  reason: string;
  details: string;
}

export async function createCloudCommentReport(context: CloudStudioContext, input: CommentReportInput) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.from('studio_comment_reports').insert({
    book_id: context.bookId,
    owner_id: context.ownerId,
    comment_id: /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.commentId) ? input.commentId : null,
    comment_author: input.authorName,
    comment_body: input.commentBody,
    reason: input.reason,
    details: input.details.trim(),
  });
  if (error) throw error;
}

export function createLocalCommentReport(bookId: string, input: CommentReportInput) {
  let reports: Array<CommentReportInput & { id: string; bookId: string; createdAt: string }> = [];
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STUDIO_COMMENT_REPORTS_KEY) ?? '[]');
    if (Array.isArray(parsed)) reports = parsed as typeof reports;
  } catch {
    reports = [];
  }
  const report = {
    ...input,
    id: globalThis.crypto?.randomUUID?.() ?? `local-report-${Date.now()}`,
    bookId,
    createdAt: new Date().toISOString(),
  };
  window.localStorage.setItem(STUDIO_COMMENT_REPORTS_KEY, JSON.stringify([...reports, report]));
}

export function loadStudioState(fallback: StudioStateFallback, requestedBookId?: string): PersistedStudioState {
  try {
    const bookId = requestedBookId ?? getActiveLocalStudioBookId();
    const bookKey = bookId ? localBookStorageKey(bookId) : null;
    const raw = (bookKey ? window.localStorage.getItem(bookKey) : null)
      ?? (bookId === 'local-default' || !bookId ? window.localStorage.getItem(STUDIO_STATE_KEY) : null);
    if (!raw) throw new Error('No local Studio state found');

    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') throw new Error('Invalid local Studio state');

    const saved = parsed as Partial<PersistedStudioState>;
    if (saved.version !== 1 || !Array.isArray(saved.chapters) || saved.chapters.length === 0 || !saved.chapters.every(isChapter)) {
      throw new Error('Unsupported local Studio state');
    }

    const activeChapterId = typeof saved.activeChapterId === 'string'
      && saved.chapters.some((chapter) => chapter.id === saved.activeChapterId)
      ? saved.activeChapterId
      : saved.chapters[0]?.id ?? fallback.activeChapterId;

    return {
      version: 1,
      bookTitle: typeof saved.bookTitle === 'string' ? saved.bookTitle : fallback.bookTitle,
      chapters: saved.chapters.map((chapter) => ({ ...chapter, status: normalizeChapterStatus(chapter.status) })),
      activeChapterId,
      publishMetadata: normalizePublishMetadata(saved.publishMetadata ?? fallback.publishMetadata),
      savedAt: typeof saved.savedAt === 'string' ? saved.savedAt : new Date().toISOString(),
    };
  } catch {
    return {
      version: 1,
      bookTitle: fallback.bookTitle,
      chapters: fallback.chapters,
      activeChapterId: fallback.activeChapterId,
      publishMetadata: normalizePublishMetadata(fallback.publishMetadata),
      savedAt: new Date().toISOString(),
    };
  }
}

export function saveStudioState(state: Omit<PersistedStudioState, 'version' | 'savedAt'>) {
  const payload: PersistedStudioState = {
    ...state,
    publishMetadata: normalizePublishMetadata(state.publishMetadata),
    version: 1,
    savedAt: new Date().toISOString(),
  };
  const activeBookId = getActiveLocalStudioBookId();
  window.localStorage.setItem(activeBookId ? localBookStorageKey(activeBookId) : STUDIO_STATE_KEY, JSON.stringify(payload));
}
