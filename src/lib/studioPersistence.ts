import type { Chapter } from '../types/studio';

export const STUDIO_STATE_KEY = 'somaflix-studio:the-art-of-beginning:v1';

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
      chapters: saved.chapters,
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
