import type { JSONContent } from '@tiptap/core';
import type { BinderSection, ChapterStatus, PublishMetadata } from '../types/studio';

const DB_NAME = 'somaflix-studio-offline';
const DB_VERSION = 1;
const BOOKS_STORE = 'books';
const CHAPTERS_STORE = 'chapters';
const QUEUE_STORE = 'queue';
const MEDIA_STORE = 'media';

export type OfflineQueueOperationType = 'chapter_upsert' | 'chapter_delete' | 'snapshot_create' | 'snapshot_delete' | 'comment_mutation' | 'comment_report' | 'story_note_mutation';

export interface OfflineBookDraft {
  id: string;
  ownerId: string;
  title: string;
  publishMetadata?: PublishMetadata;
  localUpdatedAt: string;
  syncedAt: string | null;
  dirty: boolean;
}

export interface OfflineChapterDraft {
  id: string;
  bookId: string;
  title: string;
  section: BinderSection;
  sortOrder: number;
  status: ChapterStatus;
  wordCount: number;
  content: JSONContent;
  localUpdatedAt: string;
  syncedAt: string | null;
  dirty: boolean;
}

export interface OfflineStudioDraft {
  book: OfflineBookDraft | null;
  chapters: OfflineChapterDraft[];
}

export interface PendingOfflineOperation {
  id: string;
  type: OfflineQueueOperationType;
  bookId: string;
  chapterId?: string;
  payload: unknown;
  createdAt: string;
}

export interface OfflineMediaCacheEntry {
  id: string;
  bookId: string;
  name: string;
  storagePath: string | null;
  src: string;
  cachedAt: string;
  blob?: Blob;
}

let databasePromise: Promise<IDBDatabase | null> | null = null;

function randomId(prefix: string) {
  return globalThis.crypto?.randomUUID?.() ?? `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function openDatabase() {
  if (databasePromise) return databasePromise;
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  databasePromise = new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(BOOKS_STORE)) database.createObjectStore(BOOKS_STORE, { keyPath: 'id' });
      if (!database.objectStoreNames.contains(CHAPTERS_STORE)) {
        const store = database.createObjectStore(CHAPTERS_STORE, { keyPath: 'id' });
        store.createIndex('bookId', 'bookId', { unique: false });
      }
      if (!database.objectStoreNames.contains(QUEUE_STORE)) {
        const store = database.createObjectStore(QUEUE_STORE, { keyPath: 'id' });
        store.createIndex('bookId', 'bookId', { unique: false });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!database.objectStoreNames.contains(MEDIA_STORE)) {
        const store = database.createObjectStore(MEDIA_STORE, { keyPath: 'id' });
        store.createIndex('bookId', 'bookId', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
  return databasePromise;
}

function requestResult<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed.'));
  });
}

async function getAll<T>(storeName: string) {
  const database = await openDatabase();
  if (!database) return [] as T[];
  const transaction = database.transaction(storeName, 'readonly');
  return requestResult(transaction.objectStore(storeName).getAll() as IDBRequest<T[]>).catch(() => [] as T[]);
}

async function put(storeName: string, value: unknown) {
  const database = await openDatabase();
  if (!database) return;
  const transaction = database.transaction(storeName, 'readwrite');
  transaction.objectStore(storeName).put(value);
  await new Promise<void>((resolve) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => resolve();
    transaction.onabort = () => resolve();
  });
}

async function remove(storeName: string, id: string) {
  const database = await openDatabase();
  if (!database) return;
  const transaction = database.transaction(storeName, 'readwrite');
  transaction.objectStore(storeName).delete(id);
  await new Promise<void>((resolve) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => resolve();
    transaction.onabort = () => resolve();
  });
}

export async function loadOfflineStudioDraft(): Promise<OfflineStudioDraft> {
  const books = await getAll<OfflineBookDraft>(BOOKS_STORE);
  const book = books.sort((a, b) => b.localUpdatedAt.localeCompare(a.localUpdatedAt))[0] ?? null;
  if (!book) return { book: null, chapters: [] };
  const chapters = (await getAll<OfflineChapterDraft>(CHAPTERS_STORE))
    .filter((chapter) => chapter.bookId === book.id)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  return { book, chapters };
}

export async function cacheBookDraft(draft: OfflineBookDraft) {
  await put(BOOKS_STORE, draft);
}

export async function cacheChapterDraft(draft: OfflineChapterDraft) {
  await put(CHAPTERS_STORE, draft);
}

export async function deleteCachedChapterDraft(chapterId: string) {
  await remove(CHAPTERS_STORE, chapterId);
}

export async function queueOfflineOperation(input: Omit<PendingOfflineOperation, 'id' | 'createdAt'> & { id?: string; createdAt?: string }) {
  const operations = await getAll<PendingOfflineOperation>(QUEUE_STORE);
  const existing = input.type === 'chapter_upsert'
    ? operations.find((operation) => operation.type === input.type && operation.bookId === input.bookId)
    : undefined;
  await put(QUEUE_STORE, {
    ...input,
    id: existing?.id ?? input.id ?? randomId('offline-op'),
    createdAt: input.createdAt ?? existing?.createdAt ?? new Date().toISOString(),
  });
}

export async function listPendingOfflineOperations(bookId?: string) {
  const operations = await getAll<PendingOfflineOperation>(QUEUE_STORE);
  return operations
    .filter((operation) => !bookId || operation.bookId === bookId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function removePendingOfflineOperation(id: string) {
  await remove(QUEUE_STORE, id);
}

export async function cacheOfflineMedia(entry: OfflineMediaCacheEntry) {
  await put(MEDIA_STORE, entry);
}

export async function loadOfflineMedia(bookId: string) {
  return (await getAll<OfflineMediaCacheEntry>(MEDIA_STORE)).filter((entry) => entry.bookId === bookId);
}
