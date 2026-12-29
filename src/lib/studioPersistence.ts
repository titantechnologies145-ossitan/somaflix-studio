import type { JSONContent } from '@tiptap/core';
import type { Chapter, BinderSection, ChapterSnapshot, ChapterStatus, ReviewComment, StoryNote, StoryNoteCategory } from '../types/studio';
import { refreshStudioImageUrls } from './storage';
import { supabase } from './supabase';

export const STUDIO_STATE_KEY = 'somaflix-studio:the-art-of-beginning:v1';
export const STUDIO_SNAPSHOTS_KEY = `${STUDIO_STATE_KEY}:snapshots`;
export const STUDIO_STORY_NOTES_KEY = `${STUDIO_STATE_KEY}:story-notes`;

export type SaveStatus = 'saving' | 'saved' | 'error';

export interface PersistedStudioState {
  version: 1;
  bookTitle: string;
  chapters: Chapter[];
  activeChapterId: string;
  savedAt: string;
}

interface StudioStateFallback {
  bookTitle: string;
  chapters: Chapter[];
  activeChapterId: string;
}

export interface CloudStudioContext {
  ownerId: string;
  bookId: string;
}

export interface CloudStudioSnapshot {
  context: CloudStudioContext;
  bookTitle: string;
  chapters: Chapter[];
  comments: ReviewComment[];
}

export interface CloudStudioFallback {
  bookTitle: string;
  author: string;
  language: string;
  chapters: Chapter[];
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

export async function loadCloudStudioState(ownerId: string, fallback: CloudStudioFallback): Promise<CloudStudioSnapshot> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const { data: existingBook, error: bookError } = await supabase
    .from('studio_books')
    .select('id, title, author, language, updated_at')
    .eq('owner_id', ownerId)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (bookError) throw bookError;

  let book = existingBook as Record<string, unknown> | null;
  if (!book) {
    const { data: createdBook, error: createBookError } = await supabase
      .from('studio_books')
      .insert({ owner_id: ownerId, title: fallback.bookTitle, author: fallback.author, language: fallback.language })
      .select('id, title, author, language, updated_at')
      .single();
    if (createBookError) throw createBookError;
    book = createdBook as Record<string, unknown>;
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
    chapters,
    comments: (commentRows ?? []).map((row) => mapCommentRow(row as Record<string, unknown>, chapterTitles.get(String(row.chapter_id)) ?? 'Chapter')),
  };
}

export async function saveCloudStudioState(context: CloudStudioContext, bookTitle: string, chapters: Chapter[]) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const now = new Date().toISOString();
  const { error: bookError } = await supabase
    .from('studio_books')
    .update({ title: bookTitle, updated_at: now })
    .eq('id', context.bookId)
    .eq('owner_id', context.ownerId);
  if (bookError) throw bookError;

  const positions: Record<DbSection, number> = { front: 0, body: 0, back: 0 };
  for (const chapter of chapters) {
    const section = toDbSection(chapter.section);
    const { error } = await supabase
      .from('studio_chapters')
      .update({
        section,
        title: chapter.title,
        sort_order: positions[section]++,
        status: normalizeChapterStatus(chapter.status),
        content: cloneJson(chapter.content),
        word_count: chapter.wordCount,
        updated_at: now,
      })
      .eq('id', chapter.id)
      .eq('book_id', context.bookId);
    if (error) throw error;
  }
  return { syncedAt: now };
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

export async function createCloudChapterSnapshot(context: CloudStudioContext, chapter: Chapter, label: string) {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('studio_chapter_snapshots')
    .insert({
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

export function loadLocalStoryNotes() {
  return readLocalStoryNotes().sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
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

export function loadStudioState(fallback: StudioStateFallback): PersistedStudioState {
  try {
    const raw = window.localStorage.getItem(STUDIO_STATE_KEY);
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
      savedAt: typeof saved.savedAt === 'string' ? saved.savedAt : new Date().toISOString(),
    };
  } catch {
    return {
      version: 1,
      bookTitle: fallback.bookTitle,
      chapters: fallback.chapters,
      activeChapterId: fallback.activeChapterId,
      savedAt: new Date().toISOString(),
    };
  }
}

export function saveStudioState(state: Omit<PersistedStudioState, 'version' | 'savedAt'>) {
  const payload: PersistedStudioState = {
    ...state,
    version: 1,
    savedAt: new Date().toISOString(),
  };
  window.localStorage.setItem(STUDIO_STATE_KEY, JSON.stringify(payload));
}
