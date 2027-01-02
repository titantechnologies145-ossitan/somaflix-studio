import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChapterBinder } from './components/ChapterBinder';
import { EditorCanvas } from './components/EditorCanvas';
import { ConflictPrompt } from './components/ConflictPrompt';
import { ReviewSidebar } from './components/ReviewSidebar';
import { TopBar } from './components/TopBar';
import { StudioHome, type CreateStudioBookInput, type StudioBookSummary } from './components/StudioHome';
import { mockChapters, mockComments } from './mock/studioData';
import type { JSONContent } from '@tiptap/core';
import { countDocumentWords } from './editor/document';
import type { BetaFeedback, BetaLink, BinderSection, Chapter, ChapterSnapshot, ChapterStatus, PublishMetadata, ReviewComment, ReviewPanel, StoryNote, StudioMediaAsset, StudioMode } from './types/studio';
import { ObjectUrlRegistry } from './editor/objectUrlRegistry';
import {
  createCloudComment,
  createCloudCommentReport,
  createCloudStudioBook,
  createCloudBetaLink,
  createLocalBetaLink,
  createCloudChapterSnapshot,
  deleteCloudChapterSnapshot,
  deleteCloudComment,
  deleteCloudChapter,
  createCloudStoryNote,
  createLocalChapterSnapshot,
  createLocalCommentReport,
  deleteLocalChapterSnapshot,
  createLocalStoryNote,
  deleteCloudStoryNote,
  deleteCloudBetaLink,
  deleteLocalBetaLink,
  deactivateCloudBetaLink,
  deleteLocalStoryNote,
  loadCloudChapterSnapshots,
  loadCloudBetaFeedback,
  loadCloudBetaLinks,
  loadCloudStoryNotes,
  loadCloudStudioState,
  listCloudStudioBooks,
  loadLocalStudioBooks,
  getActiveLocalStudioBookId,
  registerLocalStudioBook,
  setActiveLocalStudioBookId,
  loadLocalChapterSnapshots,
  loadLocalBetaFeedback,
  loadLocalBetaLinks,
  loadLocalStoryNotes,
  loadStudioState,
  saveCloudStudioState,
  saveStudioState,
  updateLocalBetaLink,
  updateCloudStoryNote,
  updateLocalStoryNote,
  updateCloudComment,
  type BetaLinkInput,
  DEFAULT_PUBLISH_METADATA,
  type CloudStudioContext,
  type SaveStatus,
} from './lib/studioPersistence';
import { supabase } from './lib/supabase';
import { deleteStudioImage, listStudioImages, mergeStudioMediaAssets } from './lib/storage';
import {
  cacheBookDraft,
  cacheChapterDraft,
  deleteCachedChapterDraft,
  listPendingOfflineOperations,
  loadOfflineStudioDraft,
  queueOfflineOperation,
  removePendingOfflineOperation,
  type OfflineChapterDraft,
  type OfflineStudioDraft,
} from './lib/offlineCache';

const BOOK_TITLE = 'The Art of Beginning';
const BOOK_AUTHOR = 'SomaFlix author';

type SyncState = 'local' | 'offline' | 'syncing' | 'synced' | 'conflict';
type MobileStudioTab = 'binder' | 'editor' | 'preview' | 'inspector';

interface LayoutPreferences {
  leftCollapsed: boolean;
  rightCollapsed: boolean;
}

function readLayoutPreferences(ownerId?: string): LayoutPreferences {
  try {
    const raw = localStorage.getItem(`somaflix-studio-layout:v1:${ownerId || 'session'}`);
    if (!raw) return { leftCollapsed: false, rightCollapsed: false };
    const value = JSON.parse(raw) as Partial<LayoutPreferences>;
    return { leftCollapsed: value.leftCollapsed === true, rightCollapsed: value.rightCollapsed === true };
  } catch {
    return { leftCollapsed: false, rightCollapsed: false };
  }
}

interface ChapterConflict {
  local: OfflineChapterDraft;
  remote: Chapter;
}

function browserIsOnline() {
  return typeof navigator === 'undefined' || navigator.onLine;
}

const binderSectionOrder: Record<BinderSection, number> = { 'front-matter': 0, body: 1, 'back-matter': 2 };

function insertChapterAtSectionEnd(chapters: Chapter[], nextChapter: Chapter) {
  const insertionIndex = chapters.findIndex((chapter) => binderSectionOrder[chapter.section] > binderSectionOrder[nextChapter.section]);
  return insertionIndex < 0
    ? [...chapters, nextChapter]
    : [...chapters.slice(0, insertionIndex), nextChapter, ...chapters.slice(insertionIndex)];
}

function createChapterId() {
  return globalThis.crypto?.randomUUID?.()
    ?? 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
      const random = Math.floor(Math.random() * 16);
      return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16);
    });
}

function localHomeProjectList(): StudioBookSummary[] {
  const saved = loadLocalStudioBooks();
  return saved.length
    ? saved.map((book) => ({ ...book, storage: 'local' }))
    : [{ id: 'local-book', title: BOOK_TITLE, author: BOOK_AUTHOR, updatedAt: new Date().toISOString(), storage: 'local' }];
}

// Network emulation tools (and some browsers) can leave navigator.onLine set to
// true even though a request failed at the transport layer. Treat those errors
// as offline so the user sees the cached-draft state and the change is queued
// instead of being presented as a collaboration conflict.
function isConnectivityError(error: unknown) {
  if (error instanceof TypeError) return true;
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /failed to fetch|network(?:error| request failed)|load failed|fetch failed|offline/i.test(message);
}

function chapterFromOfflineDraft(draft: OfflineChapterDraft): Chapter {
  return {
    id: draft.id,
    title: draft.title,
    section: draft.section,
    status: draft.status,
    wordCount: draft.wordCount,
    content: draft.content,
    updatedAt: draft.syncedAt ?? undefined,
  };
}

export default function App() {
  const initialState = useMemo(() => loadStudioState({
    bookTitle: BOOK_TITLE,
    chapters: mockChapters,
    activeChapterId: 'chapter-1',
    publishMetadata: DEFAULT_PUBLISH_METADATA,
  }), []);
  const cloudMode = Boolean(supabase);
  const [bookTitle, setBookTitle] = useState(initialState.bookTitle);
  const [bookAuthor, setBookAuthor] = useState(BOOK_AUTHOR);
  const [publishMetadata, setPublishMetadata] = useState<PublishMetadata>(initialState.publishMetadata ?? DEFAULT_PUBLISH_METADATA);
  const [chapters, setChapters] = useState(initialState.chapters);
  const [comments, setComments] = useState<ReviewComment[]>(cloudMode ? [] : mockComments);
  const [snapshots, setSnapshots] = useState<ChapterSnapshot[]>([]);
  const [storyNotes, setStoryNotes] = useState<StoryNote[]>([]);
  const [betaLinks, setBetaLinks] = useState<BetaLink[]>([]);
  const [betaFeedback, setBetaFeedback] = useState<BetaFeedback[]>([]);
  const [listedMediaAssets, setListedMediaAssets] = useState<StudioMediaAsset[]>([]);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [syncState, setSyncState] = useState<SyncState>(cloudMode ? (browserIsOnline() ? 'syncing' : 'offline') : 'local');
  const [chapterConflict, setChapterConflict] = useState<ChapterConflict | null>(null);
  const [cloudContext, setCloudContext] = useState<CloudStudioContext | null>(null);
  const [ownerName, setOwnerName] = useState('You');
  const [cloudReady, setCloudReady] = useState(!cloudMode);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [showHome, setShowHome] = useState(true);
  const [localBookId, setLocalBookId] = useState(() => getActiveLocalStudioBookId() ?? 'local-book');
  const [homeProjects, setHomeProjects] = useState<StudioBookSummary[]>(() => localHomeProjectList());
  const [homeProjectsLoading, setHomeProjectsLoading] = useState(cloudMode);
  const objectUrls = useRef(new ObjectUrlRegistry());
  const [activeChapterId, setActiveChapterId] = useState(initialState.activeChapterId);
  const [focusChapterId, setFocusChapterId] = useState<string | null>(null);
  const [editorRevision, setEditorRevision] = useState(0);
  const [mode, setMode] = useState<StudioMode>('editor');
  const [mobileTab, setMobileTab] = useState<MobileStudioTab>('editor');
  const [mobileExportSheetOpen, setMobileExportSheetOpen] = useState(true);
  const [mobileKeyboardOpen, setMobileKeyboardOpen] = useState(false);
  const [reviewPanel, setReviewPanel] = useState<ReviewPanel>('story-bible');
  const [leftCollapsed, setLeftCollapsed] = useState(() => readLayoutPreferences().leftCollapsed);
  const [rightCollapsed, setRightCollapsed] = useState(() => readLayoutPreferences().rightCollapsed);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>(cloudMode ? 'saving' : 'saved');
  const [exportLabel, setExportLabel] = useState<string | null>(null);
  const isExporting = exportLabel !== null;
  const [exportError, setExportError] = useState<string | null>(null);
  const cloudLoadStartedFor = useRef<string | null>(null);
  const skipNextCloudSave = useRef(false);
  const pendingLocalChanges = useRef(false);
  const pendingChapterDeletes = useRef(new Set<string>());
  const chaptersRef = useRef(chapters);
  const offlineDraftRef = useRef<OfflineStudioDraft | null>(null);
  const offlineDraftPromise = useRef<Promise<OfflineStudioDraft> | null>(null);
  const getOfflineDraft = () => {
    if (!offlineDraftPromise.current) offlineDraftPromise.current = loadOfflineStudioDraft();
    return offlineDraftPromise.current;
  };
  const activeChapter = useMemo(() => chapters.find((chapter) => chapter.id === activeChapterId) ?? chapters[0], [activeChapterId, chapters]);
  const bodyChapterNumber = chapters.filter((chapter) => chapter.section === 'body').findIndex((chapter) => chapter.id === activeChapter.id) + 1;
  const chapterBreadcrumb = activeChapter.section === 'body'
    ? `Chapter ${bodyChapterNumber}: ${activeChapter.title}`
    : `${activeChapter.section === 'front-matter' ? 'Front Matter' : 'Back Matter'}: ${activeChapter.title}`;
  const mediaAssets = useMemo(() => mergeStudioMediaAssets(chapters, listedMediaAssets), [chapters, listedMediaAssets]);
  const layoutOwnerKey = cloudContext?.ownerId ?? 'session';
  const loadedLayoutOwner = useRef(layoutOwnerKey);

  useEffect(() => {
    chaptersRef.current = chapters;
  }, [chapters]);

  useEffect(() => {
    const updateKeyboardState = () => {
      const target = document.activeElement;
      const isTextEntry = target instanceof HTMLElement && (
        target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)
      );
      const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
      const keyboardInset = Math.max(0, window.innerHeight - viewportHeight - (window.visualViewport?.offsetTop ?? 0));
      document.documentElement.style.setProperty('--mobile-keyboard-height', `${keyboardInset}px`);
      setMobileKeyboardOpen(isTextEntry && window.innerWidth < 640 && keyboardInset > 120);
    };
    const scheduleUpdate = () => requestAnimationFrame(updateKeyboardState);
    document.addEventListener('focusin', scheduleUpdate);
    document.addEventListener('focusout', scheduleUpdate);
    window.visualViewport?.addEventListener('resize', scheduleUpdate);
    window.addEventListener('resize', scheduleUpdate);
    scheduleUpdate();
    return () => {
      document.removeEventListener('focusin', scheduleUpdate);
      document.removeEventListener('focusout', scheduleUpdate);
      window.visualViewport?.removeEventListener('resize', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      document.documentElement.style.removeProperty('--mobile-keyboard-height');
    };
  }, []);

  useEffect(() => {
    if (loadedLayoutOwner.current !== layoutOwnerKey) {
      loadedLayoutOwner.current = layoutOwnerKey;
      const savedLayout = readLayoutPreferences(layoutOwnerKey);
      setLeftCollapsed(savedLayout.leftCollapsed);
      setRightCollapsed(savedLayout.rightCollapsed);
      return;
    }
    try {
      localStorage.setItem(`somaflix-studio-layout:v1:${layoutOwnerKey}`, JSON.stringify({ leftCollapsed, rightCollapsed }));
    } catch {
      // Layout preferences are optional and do not affect manuscript editing.
    }
  }, [layoutOwnerKey, leftCollapsed, rightCollapsed]);

  useEffect(() => {
    const handleLayoutShortcut = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || !event.altKey || event.shiftKey || event.repeat || event.defaultPrevented) return;
      if (event.getModifierState('AltGraph')) return;
      const target = event.target;
      if (target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      const key = event.key.toLowerCase();
      if (key === 'b') setLeftCollapsed((collapsed) => !collapsed);
      else if (key === 'i') setRightCollapsed((collapsed) => !collapsed);
      else if (key === 'f') { setLeftCollapsed(true); setRightCollapsed(true); }
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', handleLayoutShortcut);
    return () => window.removeEventListener('keydown', handleLayoutShortcut);
  }, []);

  useEffect(() => {
    objectUrls.current.sync(chapters.map((chapter) => chapter.content));
  }, [chapters]);

  useEffect(() => () => objectUrls.current.dispose(), []);

  useEffect(() => {
    if (cloudMode) return undefined;
    let cancelled = false;
    void getOfflineDraft().then((draft) => {
      if (cancelled || !draft.book || draft.book.id !== 'local-book' || !draft.chapters.length) return;
      offlineDraftRef.current = draft;
      const cachedChapters = draft.chapters.map(chapterFromOfflineDraft);
      setBookTitle(draft.book.title || BOOK_TITLE);
      setPublishMetadata(draft.book.publishMetadata ?? DEFAULT_PUBLISH_METADATA);
      setChapters(cachedChapters);
      setActiveChapterId((currentId) => cachedChapters.some((chapter) => chapter.id === currentId) ? currentId : cachedChapters[0]?.id ?? currentId);
      if (draft.chapters.some((chapter) => chapter.dirty)) {
        pendingLocalChanges.current = true;
        setSyncState(cloudMode && !browserIsOnline() ? 'offline' : cloudMode ? 'syncing' : 'local');
      }
      setEditorRevision((revision) => revision + 1);
    }).catch(() => {
      // IndexedDB is an enhancement; localStorage remains the fallback.
    });
    return () => { cancelled = true; };
  }, [cloudMode]);

  const cacheCurrentDraft = useCallback(async (title: string, nextChapters: Chapter[], dirty: boolean, syncedAt?: string, nextMetadata: PublishMetadata = publishMetadata) => {
    const now = new Date().toISOString();
    const bookId = cloudContext?.bookId ?? localBookId;
    const ownerId = cloudContext?.ownerId ?? offlineDraftRef.current?.book?.ownerId ?? 'local-owner';
    await cacheBookDraft({
      id: bookId,
      ownerId,
      title,
      publishMetadata: nextMetadata,
      localUpdatedAt: now,
      syncedAt: syncedAt ?? offlineDraftRef.current?.book?.syncedAt ?? null,
      dirty,
    });
    const priorChapters = new Map((offlineDraftRef.current?.chapters ?? []).map((chapter) => [chapter.id, chapter]));
    const positions: Record<BinderSection, number> = { 'front-matter': 0, body: 0, 'back-matter': 0 };
    const draftChapters = nextChapters.map((chapter) => {
      const prior = priorChapters.get(chapter.id);
      const chapterSyncedAt = dirty ? prior?.syncedAt ?? chapter.updatedAt ?? null : syncedAt ?? chapter.updatedAt ?? now;
      return {
        id: chapter.id,
        bookId,
        title: chapter.title,
        section: chapter.section,
        sortOrder: positions[chapter.section]++,
        status: chapter.status,
        wordCount: chapter.wordCount,
        content: chapter.content,
        localUpdatedAt: now,
        syncedAt: chapterSyncedAt,
        dirty,
      };
    });
    await Promise.all(draftChapters.map((draft) => cacheChapterDraft(draft)));
    offlineDraftRef.current = {
      book: { id: bookId, ownerId, title, publishMetadata: nextMetadata, localUpdatedAt: now, syncedAt: syncedAt ?? offlineDraftRef.current?.book?.syncedAt ?? null, dirty },
      chapters: draftChapters,
    };
  }, [cloudContext, localBookId, publishMetadata]);

  useEffect(() => {
    if (cloudMode && !cloudContext && !offlineDraftRef.current?.book) return undefined;
    const timer = window.setTimeout(() => {
      void cacheCurrentDraft(bookTitle, chapters, cloudMode ? pendingLocalChanges.current : false, undefined, publishMetadata);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [bookTitle, chapters, cloudMode, publishMetadata, cacheCurrentDraft]);

  useEffect(() => {
    const client = supabase;
    if (!client) return undefined;
    let cancelled = false;

    const hydrateCloudState = async () => {
      const { data, error: sessionError } = await client.auth.getSession();
      if (cancelled) return;
      const user = data.session?.user;
      if (sessionError || !user) {
        setCloudError(sessionError?.message ?? 'No authenticated Studio user was found.');
        setSaveStatus('error');
        setSyncState(browserIsOnline() ? 'conflict' : 'offline');
        return;
      }
      if (cloudLoadStartedFor.current === user.id) return;
      cloudLoadStartedFor.current = user.id;
      setOwnerName(String(user.user_metadata?.full_name ?? user.user_metadata?.name ?? user.email ?? 'You'));
      setSaveStatus('saving');
      try {
        const loadedOfflineDraft = await getOfflineDraft();
        const offlineDraft = loadedOfflineDraft.book?.ownerId === user.id ? loadedOfflineDraft : { book: null, chapters: [] };
        if (offlineDraft.book) offlineDraftRef.current = offlineDraft;
        const snapshot = await loadCloudStudioState(user.id, {
          bookTitle: BOOK_TITLE,
          author: BOOK_AUTHOR,
          language: 'en',
          chapters: mockChapters,
          publishMetadata: DEFAULT_PUBLISH_METADATA,
        });
        if (cancelled) return;
        const remoteById = new Map(snapshot.chapters.map((chapter) => [chapter.id, chapter]));
        const dirtyLocalChapters = (offlineDraft.book?.dirty ? offlineDraft.chapters : offlineDraft.chapters.filter((chapter) => chapter.dirty));
        const conflicts = dirtyLocalChapters
          .map((local) => ({ local, remote: remoteById.get(local.id) }))
          .filter((item): item is { local: OfflineChapterDraft; remote: Chapter } => Boolean(item.remote && item.local.syncedAt && item.remote.updatedAt && new Date(item.remote.updatedAt).getTime() > new Date(item.local.syncedAt).getTime()));
        const localById = new Map(dirtyLocalChapters.map((chapter) => [chapter.id, chapter]));
        const hydratedChapters = snapshot.chapters.map((remote) => localById.has(remote.id) ? chapterFromOfflineDraft(localById.get(remote.id) as OfflineChapterDraft) : remote);
        const remoteIds = new Set(snapshot.chapters.map((chapter) => chapter.id));
        dirtyLocalChapters.filter((local) => !remoteIds.has(local.id)).forEach((local) => hydratedChapters.push(chapterFromOfflineDraft(local)));
        skipNextCloudSave.current = true;
        pendingLocalChanges.current = dirtyLocalChapters.length > 0;
        setBookTitle(offlineDraft.book?.dirty ? offlineDraft.book.title : snapshot.bookTitle);
        setBookAuthor(snapshot.bookAuthor || BOOK_AUTHOR);
        setPublishMetadata(offlineDraft.book?.dirty && offlineDraft.book.publishMetadata
          ? offlineDraft.book.publishMetadata
          : snapshot.publishMetadata);
        setChapters(hydratedChapters);
        setEditorRevision((revision) => revision + 1);
        setComments(snapshot.comments);
        setCloudContext(snapshot.context);
        setActiveChapterId((currentId) => hydratedChapters.some((chapter) => chapter.id === currentId) ? currentId : hydratedChapters[0]?.id ?? currentId);
        if (conflicts[0]) {
          setChapterConflict(conflicts[0]);
          setSyncState('conflict');
        } else {
          setSyncState(browserIsOnline() ? pendingLocalChanges.current ? 'syncing' : 'synced' : 'offline');
        }
        setCloudError(null);
        setCloudReady(true);
        setSaveStatus('saved');
      } catch (error) {
        if (cancelled) return;
        setCloudError(error instanceof Error ? error.message : 'Could not load your Studio workspace.');
        setSaveStatus('error');
      }
    };

    void hydrateCloudState();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!cloudMode) {
      setHomeProjects(localHomeProjectList());
      setHomeProjectsLoading(false);
      return undefined;
    }
    if (!cloudReady || !cloudContext) {
      setHomeProjectsLoading(true);
      return undefined;
    }
    let cancelled = false;
    setHomeProjectsLoading(true);
    void listCloudStudioBooks(cloudContext.ownerId)
      .then((books) => {
        if (!cancelled) setHomeProjects(books.map((book) => ({ ...book, storage: 'cloud' })));
      })
      .catch((error: unknown) => {
        if (!cancelled) setCloudError(error instanceof Error ? error.message : 'Could not load your book list.');
      })
      .finally(() => { if (!cancelled) setHomeProjectsLoading(false); });
    return () => { cancelled = true; };
  }, [cloudContext, cloudMode, cloudReady]);

  useEffect(() => {
    if (cloudMode) return undefined;
    if (!cloudReady) return undefined;
    setSaveStatus('saving');
    const timer = window.setTimeout(() => {
      try {
        saveStudioState({ bookTitle, chapters, activeChapterId, publishMetadata });
        setSaveStatus('saved');
      } catch {
        setSaveStatus('error');
      }
    }, 450);
    return () => window.clearTimeout(timer);
  }, [activeChapterId, bookTitle, chapters, cloudMode, cloudReady, publishMetadata]);

  useEffect(() => {
    if (!cloudMode || !cloudReady || !cloudContext) return undefined;
    if (skipNextCloudSave.current) {
      skipNextCloudSave.current = false;
      return undefined;
    }
    if (!browserIsOnline()) {
      setSyncState('offline');
      const timer = window.setTimeout(() => {
        const deletedChapterIds = [...pendingChapterDeletes.current];
        void queueOfflineOperation({
          type: 'chapter_upsert',
          bookId: cloudContext.bookId,
          payload: { bookTitle, chapters, publishMetadata, deletedChapterIds },
        });
      }, 650);
      return () => window.clearTimeout(timer);
    }
    setSaveStatus('saving');
    setSyncState('syncing');
    const chaptersAtSave = chapters;
    const titleAtSave = bookTitle;
    const metadataAtSave = publishMetadata;
    const timer = window.setTimeout(() => {
      const deletedChapterIdsAtSave = [...pendingChapterDeletes.current];
      void saveCloudStudioState(cloudContext, titleAtSave, chaptersAtSave, metadataAtSave, deletedChapterIdsAtSave)
        .then(({ syncedAt }) => {
          setCloudError(null);
          if (chaptersRef.current === chaptersAtSave) {
            pendingLocalChanges.current = false;
            deletedChapterIdsAtSave.forEach((id) => pendingChapterDeletes.current.delete(id));
            void cacheCurrentDraft(titleAtSave, chaptersAtSave, false, syncedAt, metadataAtSave);
          }
          setSaveStatus('saved');
          setSyncState('synced');
        })
        .catch((error: unknown) => {
          setSaveStatus('error');
          const offline = !browserIsOnline() || isConnectivityError(error);
          setSyncState(offline ? 'offline' : 'conflict');
          if (offline) {
            setCloudError(null);
            setSyncState('offline');
            void queueOfflineOperation({ type: 'chapter_upsert', bookId: cloudContext.bookId, payload: { bookTitle: titleAtSave, chapters: chaptersAtSave, publishMetadata: metadataAtSave, deletedChapterIds: deletedChapterIdsAtSave } });
          } else {
            setCloudError(error instanceof Error ? error.message : 'Could not save your Studio workspace.');
          }
        });
    }, 650);
    return () => window.clearTimeout(timer);
  }, [bookTitle, chapters, publishMetadata, cloudContext, cloudMode, cloudReady, cacheCurrentDraft]);

  useEffect(() => {
    if (cloudMode) return undefined;
    const flushLocalState = () => {
      try {
        saveStudioState({ bookTitle, chapters, activeChapterId, publishMetadata });
      } catch {
        // The normal debounced effect reports storage failures in the top bar.
      }
    };
    window.addEventListener('beforeunload', flushLocalState);
    window.addEventListener('pagehide', flushLocalState);
    return () => {
      window.removeEventListener('beforeunload', flushLocalState);
      window.removeEventListener('pagehide', flushLocalState);
    };
  }, [activeChapterId, bookTitle, chapters, publishMetadata, cloudMode]);

  useEffect(() => {
    let cancelled = false;
    const loadSnapshots = async () => {
      if (cloudMode && cloudContext && cloudReady) {
        try {
          const loaded = await loadCloudChapterSnapshots(cloudContext, activeChapter.id);
          if (!cancelled) setSnapshots(loaded);
        } catch (error) {
          if (!cancelled) setCloudError(error instanceof Error ? error.message : 'Could not load chapter snapshots.');
        }
        return;
      }
      setSnapshots(loadLocalChapterSnapshots(activeChapter.id));
    };
    void loadSnapshots();
    return () => { cancelled = true; };
  }, [activeChapter.id, cloudContext, cloudMode, cloudReady]);

  useEffect(() => {
    let cancelled = false;
    const loadStoryNotes = async () => {
      if (cloudMode && cloudContext && cloudReady) {
        try {
          const loaded = await loadCloudStoryNotes(cloudContext);
          if (!cancelled) setStoryNotes(loaded);
        } catch (error) {
          if (!cancelled) {
            setCloudError(error instanceof Error ? error.message : 'Could not load Story Bible notes.');
            setStoryNotes(loadLocalStoryNotes(localBookId));
          }
        }
        return;
      }
      setStoryNotes(loadLocalStoryNotes(localBookId));
    };
    void loadStoryNotes();
    return () => { cancelled = true; };
  }, [cloudContext, cloudMode, cloudReady, localBookId]);

  useEffect(() => {
    let cancelled = false;
    const loadBetaWorkspace = async () => {
      if (cloudMode && cloudContext && cloudReady) {
        try {
          const [links, feedback] = await Promise.all([loadCloudBetaLinks(cloudContext), loadCloudBetaFeedback(cloudContext)]);
          if (!cancelled) {
            setBetaLinks(links);
            setBetaFeedback(feedback);
          }
          return;
        } catch {
          // A Studio project can be upgraded later; local links remain usable meanwhile.
        }
      }
      if (!cancelled) {
        setBetaLinks(loadLocalBetaLinks(cloudContext?.bookId ?? localBookId));
        setBetaFeedback(loadLocalBetaFeedback(cloudContext?.bookId ?? localBookId));
      }
    };
    void loadBetaWorkspace();
    return () => { cancelled = true; };
  }, [cloudContext, cloudMode, cloudReady, localBookId]);

  const refreshMediaAssets = useCallback(async () => {
    setMediaLoading(true);
    setMediaError(null);
    if (!cloudMode || !cloudContext || !cloudReady) {
      setListedMediaAssets([]);
      setMediaLoading(false);
      return;
    }
    try {
      setListedMediaAssets(await listStudioImages(cloudContext.ownerId));
    } catch (error) {
      setMediaError(error instanceof Error ? error.message : 'Could not load Studio assets.');
    } finally {
      setMediaLoading(false);
    }
  }, [cloudContext, cloudMode, cloudReady]);

  useEffect(() => {
    void refreshMediaAssets();
  }, [refreshMediaAssets]);

  const deleteMediaAsset = async (asset: StudioMediaAsset) => {
    if (asset.references.length) throw new Error('Referenced assets cannot be deleted.');
    if (cloudMode && asset.storagePath) {
      await deleteStudioImage(asset.storagePath);
      setListedMediaAssets((current) => current.filter((item) => item.storagePath !== asset.storagePath));
    }
  };

  const flushQueuedChanges = useCallback(async () => {
    if (!cloudMode || !cloudReady || !cloudContext || !browserIsOnline()) return;
    const operations = await listPendingOfflineOperations(cloudContext.bookId);
    if (!operations.length) {
      if (!chapterConflict) setSyncState('synced');
      return;
    }
    setSyncState('syncing');
    for (const operation of operations) {
      try {
        if (operation.type === 'chapter_upsert') {
          const payload = operation.payload as { bookTitle: string; chapters: Chapter[]; publishMetadata?: PublishMetadata; deletedChapterIds?: string[] };
          const result = await saveCloudStudioState(cloudContext, payload.bookTitle, payload.chapters, payload.publishMetadata, payload.deletedChapterIds ?? []);
          pendingLocalChanges.current = false;
          payload.deletedChapterIds?.forEach((id) => pendingChapterDeletes.current.delete(id));
          await cacheCurrentDraft(payload.bookTitle, payload.chapters, false, result.syncedAt, payload.publishMetadata ?? publishMetadata);
        } else if (operation.type === 'chapter_delete') {
          const payload = operation.payload as { chapterId: string };
          await deleteCloudChapter(cloudContext, payload.chapterId);
        } else if (operation.type === 'snapshot_create') {
          const payload = operation.payload as { chapter: Chapter; label: string; snapshotId?: string };
          await createCloudChapterSnapshot(cloudContext, payload.chapter, payload.label, payload.snapshotId);
        } else if (operation.type === 'snapshot_delete') {
          const payload = operation.payload as { snapshotId: string };
          await deleteCloudChapterSnapshot(cloudContext, payload.snapshotId);
        } else if (operation.type === 'comment_mutation') {
          const payload = operation.payload as { kind: 'create' | 'resolve' | 'delete'; chapterId: string; body?: string; authorName?: string; chapterTitle?: string; commentId?: string; resolved?: boolean };
          if (payload.kind === 'create') await createCloudComment(cloudContext, payload.chapterId, payload.authorName ?? ownerName, payload.body ?? '', payload.chapterTitle ?? 'Chapter');
          if (payload.kind === 'resolve' && payload.commentId) await updateCloudComment(cloudContext, payload.commentId, Boolean(payload.resolved));
          if (payload.kind === 'delete' && payload.commentId) await deleteCloudComment(cloudContext, payload.commentId);
        } else if (operation.type === 'comment_report') {
          const payload = operation.payload as Parameters<typeof createCloudCommentReport>[1];
          await createCloudCommentReport(cloudContext, payload);
        } else if (operation.type === 'story_note_mutation') {
          const payload = operation.payload as { kind: 'create' | 'update' | 'delete'; note?: StoryNote; noteId?: string; input?: Pick<StoryNote, 'category' | 'title' | 'body'> };
          if (payload.kind === 'create' && payload.input) await createCloudStoryNote(cloudContext, payload.input);
          if (payload.kind === 'update' && payload.note) await updateCloudStoryNote(cloudContext, payload.note);
          if (payload.kind === 'delete' && payload.noteId) await deleteCloudStoryNote(cloudContext, payload.noteId);
        }
        await removePendingOfflineOperation(operation.id);
      } catch (error) {
        setCloudError(error instanceof Error ? error.message : 'Some offline changes could not be synced.');
        setSyncState('conflict');
        return;
      }
    }
    setSaveStatus('saved');
    setSyncState(chapterConflict ? 'conflict' : 'synced');
  }, [cacheCurrentDraft, chapterConflict, cloudContext, cloudMode, cloudReady, ownerName, publishMetadata]);

  useEffect(() => {
    const handleOffline = () => {
      if (cloudMode) setSyncState('offline');
    };
    const handleOnline = () => {
      if (cloudMode) {
        setSyncState('syncing');
        void flushQueuedChanges();
      }
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    if (cloudMode && cloudContext && browserIsOnline()) void flushQueuedChanges();
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [cloudContext, cloudMode, flushQueuedChanges]);

  const updateChapterDocument = (chapterId: string, content: JSONContent, wordCount: number) => {
    pendingLocalChanges.current = true;
    setChapters((currentChapters) => currentChapters.map((chapter) => (
      chapter.id === chapterId ? { ...chapter, content, wordCount, updatedAt: new Date().toISOString() } : chapter
    )));
  };

  const updateChapterStatus = (chapterId: string, status: ChapterStatus) => {
    pendingLocalChanges.current = true;
    setChapters((currentChapters) => currentChapters.map((chapter) => (
      chapter.id === chapterId ? { ...chapter, status, updatedAt: new Date().toISOString() } : chapter
    )));
  };

  const addChapter = (section: BinderSection) => {
    const now = new Date().toISOString();
    const id = createChapterId();
    const content: JSONContent = { type: 'doc', content: [{ type: 'paragraph' }] };
    const chapter: Chapter = { id, title: 'New chapter', section, content, wordCount: countDocumentWords(content), status: 'draft', updatedAt: now };
    pendingLocalChanges.current = true;
    setChapters((current) => insertChapterAtSectionEnd(current, chapter));
    setActiveChapterId(id);
    setFocusChapterId(id);
    setMode('editor');
  };

  const renameChapter = (chapter: Chapter) => {
    if (chapter.status === 'locked') {
      window.alert('Unlock this chapter before renaming it.');
      return;
    }
    const title = window.prompt('Rename chapter', chapter.title)?.trim();
    if (!title || title === chapter.title) return;
    pendingLocalChanges.current = true;
    setChapters((current) => current.map((item) => item.id === chapter.id ? { ...item, title, updatedAt: new Date().toISOString() } : item));
  };

  const duplicateChapter = (chapter: Chapter) => {
    const id = createChapterId();
    const duplicate: Chapter = {
      ...chapter,
      id,
      title: `${chapter.title} (copy)`,
      content: JSON.parse(JSON.stringify(chapter.content)) as JSONContent,
      status: 'draft',
      updatedAt: new Date().toISOString(),
    };
    pendingLocalChanges.current = true;
    setChapters((current) => insertChapterAtSectionEnd(current, duplicate));
    setActiveChapterId(id);
    setFocusChapterId(id);
    setMode('editor');
  };

  const setBulkChapterStatus = (status: ChapterStatus) => {
    const now = new Date().toISOString();
    pendingLocalChanges.current = true;
    setChapters((current) => current.map((chapter) => chapter.status === 'locked' ? chapter : { ...chapter, status, updatedAt: now }));
  };

  const deleteChapter = async (chapter: Chapter) => {
    if (chapter.status === 'locked') {
      window.alert('Unlock this chapter before deleting it.');
      return;
    }
    if (chapters.length <= 1) {
      window.alert('Keep at least one chapter in the manuscript. Add another chapter before deleting this one.');
      return;
    }
    if (!window.confirm(`Delete “${chapter.title}”? Its comments, snapshots, and beta-reader feedback will also be deleted.`)) return;
    if (cloudMode && !cloudContext) {
      window.alert('Wait for the cloud manuscript to finish loading before deleting a chapter.');
      return;
    }
    if (cloudMode && cloudContext) {
      pendingChapterDeletes.current.add(chapter.id);
      const deletion = { type: 'chapter_delete' as const, bookId: cloudContext.bookId, chapterId: chapter.id, payload: { chapterId: chapter.id } };
      if (!browserIsOnline()) {
        await queueOfflineOperation(deletion);
        setSyncState('offline');
      } else {
        try {
          await deleteCloudChapter(cloudContext, chapter.id);
        } catch (error) {
          if (!isConnectivityError(error)) {
            pendingChapterDeletes.current.delete(chapter.id);
            window.alert(error instanceof Error ? error.message : 'Could not delete the chapter. Try again.');
            return;
          }
          await queueOfflineOperation(deletion);
          setSyncState('offline');
        }
      }
    }
    await deleteCachedChapterDraft(chapter.id);
    const remaining = chapters.filter((item) => item.id !== chapter.id);
    pendingLocalChanges.current = true;
    setChapters(remaining);
    setSnapshots((current) => current.filter((snapshot) => snapshot.chapterId !== chapter.id));
    setComments((current) => current.filter((comment) => comment.chapterId !== chapter.id));
    setBetaFeedback((current) => current.filter((item) => item.chapterId !== chapter.id));
    const nextChapter = remaining.find((item) => item.section === chapter.section) ?? remaining[0];
    setActiveChapterId((currentId) => currentId === chapter.id ? nextChapter.id : currentId);
  };

  const reorderChapter = (chapterId: string, targetSection: BinderSection, targetIndex: number) => {
    const moving = chapters.find((chapter) => chapter.id === chapterId);
    if (!moving || moving.status === 'locked') return;
    pendingLocalChanges.current = true;
    setChapters((currentChapters) => {
      const movingChapter = currentChapters.find((chapter) => chapter.id === chapterId);
      if (!movingChapter || movingChapter.status === 'locked') return currentChapters;

      const remaining = currentChapters.filter((chapter) => chapter.id !== chapterId);
      const grouped: Record<BinderSection, typeof currentChapters> = {
        'front-matter': remaining.filter((chapter) => chapter.section === 'front-matter'),
        body: remaining.filter((chapter) => chapter.section === 'body'),
        'back-matter': remaining.filter((chapter) => chapter.section === 'back-matter'),
      };
      const nextChapter = { ...movingChapter, section: targetSection, updatedAt: new Date().toISOString() };
      const destination = grouped[targetSection];
      const sourceIndex = currentChapters
        .filter((chapter) => chapter.section === movingChapter.section)
        .findIndex((chapter) => chapter.id === chapterId);
      const adjustedIndex = movingChapter.section === targetSection && sourceIndex < targetIndex
        ? targetIndex - 1
        : targetIndex;
      destination.splice(Math.max(0, Math.min(adjustedIndex, destination.length)), 0, nextChapter);
      return [...grouped['front-matter'], ...grouped.body, ...grouped['back-matter']];
    });
  };

  const addComment = async (chapterId: string, body: string) => {
    const chapter = chapters.find((item) => item.id === chapterId);
    if (!chapter) throw new Error('Chapter not found.');
    const localComment = {
      id: globalThis.crypto?.randomUUID?.() ?? `local-comment-${Date.now()}`,
      chapterId,
      author: ownerName,
      initials: ownerName.split(/\s+/).map((part) => part[0] ?? '').join('').slice(0, 2).toUpperCase() || 'YO',
      location: `${chapter.title} · chapter`,
      body,
      timestamp: 'Just now',
      resolved: false,
    };
    if (cloudMode && cloudContext) {
      if (!browserIsOnline()) {
        setComments((current) => [...current, localComment]);
        await queueOfflineOperation({ type: 'comment_mutation', bookId: cloudContext.bookId, chapterId, payload: { kind: 'create', chapterId, body, authorName: ownerName, chapterTitle: chapter.title } });
        setSyncState('offline');
        return;
      }
      setSaveStatus('saving');
      const comment = await createCloudComment(cloudContext, chapterId, ownerName, body, chapter.title);
      setComments((current) => [...current, comment]);
      setSaveStatus('saved');
      return;
    }
    setComments((current) => [...current, localComment]);
  };

  const resolveComment = async (commentId: string, resolved: boolean) => {
    const comment = comments.find((item) => item.id === commentId);
    if (!comment) return;
    if (cloudMode && cloudContext) {
      if (!browserIsOnline()) {
        setComments((current) => current.map((item) => item.id === commentId ? { ...item, resolved } : item));
        await queueOfflineOperation({ type: 'comment_mutation', bookId: cloudContext.bookId, chapterId: comment.chapterId, payload: { kind: 'resolve', chapterId: comment.chapterId, commentId, resolved } });
        setSyncState('offline');
        return;
      }
      setSaveStatus('saving');
      await updateCloudComment(cloudContext, commentId, resolved);
      setSaveStatus('saved');
    }
    setComments((current) => current.map((item) => item.id === commentId ? { ...item, resolved } : item));
  };

  const deleteComment = async (commentId: string) => {
    const comment = comments.find((item) => item.id === commentId);
    if (!comment) return;
    if (cloudMode && cloudContext) {
      if (!browserIsOnline()) {
        await queueOfflineOperation({ type: 'comment_mutation', bookId: cloudContext.bookId, chapterId: comment.chapterId, payload: { kind: 'delete', chapterId: comment.chapterId, commentId } });
        setSyncState('offline');
      } else {
        try {
          await deleteCloudComment(cloudContext, commentId);
        } catch (error) {
          if (!isConnectivityError(error)) throw error;
          await queueOfflineOperation({ type: 'comment_mutation', bookId: cloudContext.bookId, chapterId: comment.chapterId, payload: { kind: 'delete', chapterId: comment.chapterId, commentId } });
          setSyncState('offline');
        }
      }
    }
    setComments((current) => current.filter((item) => item.id !== commentId));
  };

  const reportComment = async (comment: ReviewComment, reason: string, details: string): Promise<'admin' | 'queued' | 'local'> => {
    const input = { commentId: comment.id, authorName: comment.author, commentBody: comment.body, reason, details };
    if (cloudMode && cloudContext) {
      if (!browserIsOnline()) {
        createLocalCommentReport(cloudContext.bookId, input);
        await queueOfflineOperation({ type: 'comment_report', bookId: cloudContext.bookId, chapterId: comment.chapterId, payload: input });
        setSyncState('offline');
        return 'queued';
      }
      try {
        await createCloudCommentReport(cloudContext, input);
        return 'admin';
      } catch (error) {
        if (!isConnectivityError(error)) throw error;
        createLocalCommentReport(cloudContext.bookId, input);
        await queueOfflineOperation({ type: 'comment_report', bookId: cloudContext.bookId, chapterId: comment.chapterId, payload: input });
        setSyncState('offline');
        return 'queued';
      }
    }
    createLocalCommentReport(localBookId, input);
    return 'local';
  };

  const saveSnapshot = async (label: string, chapterId = activeChapter.id) => {
    const chapter = chapters.find((item) => item.id === chapterId);
    if (!chapter) throw new Error('Chapter not found.');
    setSaveStatus('saving');
    if (cloudMode && cloudContext && !browserIsOnline()) {
      const snapshot = createLocalChapterSnapshot(chapter, label);
      setSnapshots((current) => [snapshot, ...current]);
      await queueOfflineOperation({ type: 'snapshot_create', bookId: cloudContext.bookId, chapterId: chapter.id, payload: { chapter, label, snapshotId: snapshot.id } });
      setSyncState('offline');
      return;
    }
    const snapshot = cloudMode && cloudContext
      ? await createCloudChapterSnapshot(cloudContext, chapter, label)
      : createLocalChapterSnapshot(chapter, label);
    setSnapshots((current) => [snapshot, ...current]);
    setSaveStatus('saved');
  };

  const deleteSnapshot = async (snapshot: ChapterSnapshot) => {
    if (cloudMode && cloudContext) {
      if (!browserIsOnline()) {
        await queueOfflineOperation({ type: 'snapshot_delete', bookId: cloudContext.bookId, chapterId: snapshot.chapterId, payload: { snapshotId: snapshot.id } });
        setSyncState('offline');
      } else {
        try {
          await deleteCloudChapterSnapshot(cloudContext, snapshot.id);
        } catch (error) {
          if (!isConnectivityError(error)) throw error;
          await queueOfflineOperation({ type: 'snapshot_delete', bookId: cloudContext.bookId, chapterId: snapshot.chapterId, payload: { snapshotId: snapshot.id } });
          setSyncState('offline');
        }
      }
    }
    deleteLocalChapterSnapshot(snapshot.id);
    setSnapshots((current) => current.filter((item) => item.id !== snapshot.id));
  };

  const restoreSnapshot = async (snapshot: ChapterSnapshot) => {
    const currentChapter = chapters.find((item) => item.id === snapshot.chapterId);
    if (!currentChapter) throw new Error('Chapter not found.');
    // Keep a safety point before every restore. This protects edits made after
    // the last debounce or edits that were not yet synced when restore starts.
    const safetyLabel = `Auto-safety before restoring ${snapshot.label}`;
    const safetySnapshot = cloudMode && cloudContext && browserIsOnline()
      ? await createCloudChapterSnapshot(cloudContext, currentChapter, safetyLabel)
      : createLocalChapterSnapshot(currentChapter, safetyLabel);
    setSnapshots((current) => [safetySnapshot, ...current]);
    pendingLocalChanges.current = true;
    setChapters((current) => current.map((chapter) => chapter.id === snapshot.chapterId
      ? { ...chapter, content: snapshot.content, wordCount: snapshot.wordCount, updatedAt: new Date().toISOString() }
      : chapter));
    setEditorRevision((revision) => revision + 1);
  };

  const createStoryNote = async (input: Pick<StoryNote, 'category' | 'title' | 'body'>) => {
    if (!input.title.trim()) throw new Error('Add a title before saving this note.');
    if (cloudMode && cloudContext && !browserIsOnline()) {
      const note = createLocalStoryNote(cloudContext.ownerId, cloudContext.bookId, input);
      setStoryNotes((current) => [note, ...current]);
      await queueOfflineOperation({ type: 'story_note_mutation', bookId: cloudContext.bookId, payload: { kind: 'create', input } });
      setSyncState('offline');
      return;
    }
    if (cloudMode && cloudContext) {
      try {
        setSaveStatus('saving');
        const note = await createCloudStoryNote(cloudContext, input);
        setStoryNotes((current) => [note, ...current]);
        setCloudError(null);
        setSaveStatus('saved');
        return;
      } catch (error) {
        setCloudError(error instanceof Error ? error.message : 'Could not save this note to the cloud.');
        setSaveStatus('error');
        if (!browserIsOnline()) {
          const note = createLocalStoryNote(cloudContext.ownerId, cloudContext.bookId, input);
          setStoryNotes((current) => [note, ...current]);
          await queueOfflineOperation({ type: 'story_note_mutation', bookId: cloudContext.bookId, payload: { kind: 'create', input } });
          setSyncState('offline');
          return;
        }
      }
    }
    const note = createLocalStoryNote(cloudContext?.ownerId ?? 'local-owner', cloudContext?.bookId ?? localBookId, input);
    setStoryNotes((current) => [note, ...current]);
  };

  const updateStoryNote = async (note: StoryNote) => {
    if (cloudMode && cloudContext && note.bookId === cloudContext.bookId && !browserIsOnline()) {
      const updated = updateLocalStoryNote(note);
      setStoryNotes((current) => current.map((item) => item.id === updated.id ? updated : item));
      await queueOfflineOperation({ type: 'story_note_mutation', bookId: cloudContext.bookId, payload: { kind: 'update', note } });
      setSyncState('offline');
      return;
    }
    if (cloudMode && cloudContext && note.bookId === cloudContext.bookId) {
      try {
        setSaveStatus('saving');
        const updated = await updateCloudStoryNote(cloudContext, note);
        setStoryNotes((current) => current.map((item) => item.id === updated.id ? updated : item));
        setCloudError(null);
        setSaveStatus('saved');
        return;
      } catch (error) {
        setCloudError(error instanceof Error ? error.message : 'Could not update this note in the cloud.');
        setSaveStatus('error');
        if (!browserIsOnline()) {
          const updated = updateLocalStoryNote(note);
          setStoryNotes((current) => current.map((item) => item.id === updated.id ? updated : item));
          await queueOfflineOperation({ type: 'story_note_mutation', bookId: cloudContext.bookId, payload: { kind: 'update', note } });
          setSyncState('offline');
          return;
        }
      }
    }
    const updated = updateLocalStoryNote(note);
    setStoryNotes((current) => current.map((item) => item.id === updated.id ? updated : item));
  };

  const deleteStoryNote = async (noteId: string) => {
    const note = storyNotes.find((item) => item.id === noteId);
    if (cloudMode && cloudContext && note?.bookId === cloudContext.bookId && !browserIsOnline()) {
      deleteLocalStoryNote(noteId);
      setStoryNotes((current) => current.filter((item) => item.id !== noteId));
      await queueOfflineOperation({ type: 'story_note_mutation', bookId: cloudContext.bookId, payload: { kind: 'delete', noteId } });
      setSyncState('offline');
      return;
    }
    if (cloudMode && cloudContext && note?.bookId === cloudContext.bookId) {
      try {
        setSaveStatus('saving');
        await deleteCloudStoryNote(cloudContext, noteId);
        setStoryNotes((current) => current.filter((item) => item.id !== noteId));
        setCloudError(null);
        setSaveStatus('saved');
        return;
      } catch (error) {
        setCloudError(error instanceof Error ? error.message : 'Could not delete this note from the cloud.');
        setSaveStatus('error');
        if (!browserIsOnline()) {
          deleteLocalStoryNote(noteId);
          setStoryNotes((current) => current.filter((item) => item.id !== noteId));
          await queueOfflineOperation({ type: 'story_note_mutation', bookId: cloudContext.bookId, payload: { kind: 'delete', noteId } });
          setSyncState('offline');
          return;
        }
      }
    }
    deleteLocalStoryNote(noteId);
    setStoryNotes((current) => current.filter((item) => item.id !== noteId));
  };

  const keepLocalConflictDraft = () => {
    if (!chapterConflict) return;
    pendingLocalChanges.current = true;
    setChapterConflict(null);
    setSyncState(browserIsOnline() ? 'syncing' : 'offline');
    setChapters((current) => current.map((chapter) => chapter.id === chapterConflict.local.id
      ? { ...chapter, updatedAt: new Date().toISOString() }
      : chapter));
  };

  const loadCloudConflictVersion = () => {
    if (!chapterConflict) return;
    const conflictId = chapterConflict.remote.id;
    setChapters((current) => current.map((chapter) => chapter.id === conflictId ? chapterConflict.remote : chapter));
    pendingLocalChanges.current = Boolean(offlineDraftRef.current?.chapters.some((chapter) => chapter.dirty && chapter.id !== conflictId));
    setChapterConflict(null);
    setSyncState(browserIsOnline() ? 'synced' : 'offline');
    setEditorRevision((revision) => revision + 1);
    void cacheCurrentDraft(bookTitle, chaptersRef.current.map((chapter) => chapter.id === conflictId ? chapterConflict.remote : chapter), pendingLocalChanges.current, chapterConflict.remote.updatedAt);
  };

  const saveCloudConflictSnapshot = async () => {
    if (!chapterConflict || !cloudContext) return;
    const snapshot = await createCloudChapterSnapshot(cloudContext, chapterConflict.remote, `Cloud version before resolving ${chapterConflict.remote.title}`);
    if (activeChapter.id === chapterConflict.remote.id) setSnapshots((current) => [snapshot, ...current]);
    keepLocalConflictDraft();
  };

  const updatePublishMetadata = (nextMetadata: PublishMetadata) => {
    pendingLocalChanges.current = true;
    setPublishMetadata(nextMetadata);
  };

  const createBetaLink = async (input: BetaLinkInput) => {
    const link = cloudMode && cloudContext
      ? await createCloudBetaLink(cloudContext, input)
      : createLocalBetaLink(cloudContext?.ownerId ?? 'local-owner', cloudContext?.bookId ?? localBookId, input);
    setBetaLinks((current) => [link, ...current]);
  };

  const deactivateBetaLink = async (link: BetaLink) => {
    if (cloudMode && cloudContext && !link.id.startsWith('local-beta-')) await deactivateCloudBetaLink(cloudContext, link.id);
    else updateLocalBetaLink(link.id, { active: false });
    setBetaLinks((current) => current.map((item) => item.id === link.id ? { ...item, active: false } : item));
  };

  const deleteBetaLink = async (link: BetaLink) => {
    if (cloudMode && cloudContext && !link.id.startsWith('local-beta-')) await deleteCloudBetaLink(cloudContext, link.id);
    else deleteLocalBetaLink(link.id);
    setBetaLinks((current) => current.filter((item) => item.id !== link.id));
    setBetaFeedback((current) => current.filter((item) => item.betaLinkId !== link.id));
  };

  const exportBook = async () => {
    setExportError(null);
    setExportLabel('Preparing EPUB…');
    try {
      const { createEpub, downloadEpub } = await import('./export/epub');
      const epub = await createEpub({ title: bookTitle, author: bookAuthor, language: publishMetadata.language, chapters, pageBorder: publishMetadata.pageBorder ?? 'none', pageBorderScope: publishMetadata.pageBorderScope ?? 'all-pages' });
      downloadEpub(epub, bookTitle);
    } catch {
      setExportError('Could not create the EPUB. Please try again.');
    } finally {
      setExportLabel(null);
    }
  };

  const exportDocxBook = async () => {
    setExportError(null);
    setExportLabel('Preparing DOCX…');
    try {
      const { createDocx, downloadDocx } = await import('./export/docx');
      const docx = await createDocx({ title: bookTitle, author: bookAuthor, chapters, pageOrientation: publishMetadata.pageOrientation ?? 'portrait' });
      downloadDocx(docx, bookTitle);
    } catch {
      setExportError('Could not create the DOCX. Please try again.');
    } finally {
      setExportLabel(null);
    }
  };

  const printPdfBook = async () => {
    setExportError(null);
    setExportLabel('Preparing PDF…');
    try {
      const { printBook } = await import('./export/pdf');
      printBook({ title: bookTitle, author: bookAuthor, language: publishMetadata.language, chapters, pageOrientation: publishMetadata.pageOrientation ?? 'portrait', pageBorder: publishMetadata.pageBorder ?? 'none', pageBorderScope: publishMetadata.pageBorderScope ?? 'all-pages' });
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'Could not open print preview.');
    } finally {
      setExportLabel(null);
    }
  };

  const createBook = async (input: CreateStudioBookInput) => {
    const title = input.title.trim();
    if (!title) throw new Error('Enter a title to create your book.');
    if (cloudMode && !cloudReady) throw new Error('Your secure Studio workspace is still loading. Please try again in a moment.');
    if (cloudMode && !cloudContext) throw new Error('Sign in to your Studio account before creating a cloud book.');
    if (cloudMode && !browserIsOnline()) throw new Error('You are offline. Reconnect to create a cloud book; your current drafts remain cached locally.');

    const author = input.author.trim() || ownerName;
    const slug = title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'untitled-book';
    const nextMetadata: PublishMetadata = { ...DEFAULT_PUBLISH_METADATA, subtitle: input.subtitle.trim(), language: publishMetadata.language || 'en', readerSlug: slug };
    const makeChapter = (chapterTitle: string, section: BinderSection): Chapter => {
      const content: JSONContent = { type: 'doc', content: [{ type: 'paragraph' }] };
      return { id: createChapterId(), title: chapterTitle, section, content, wordCount: countDocumentWords(content), status: 'draft', updatedAt: new Date().toISOString() };
    };
    const seedChapters = input.template === 'starter'
      ? [makeChapter('Copyright & dedication', 'front-matter'), makeChapter('Chapter 1', 'body'), makeChapter('About the author', 'back-matter')]
      : [makeChapter('Chapter 1', 'body')];

    if (cloudMode && cloudContext) {
      const snapshot = await createCloudStudioBook(cloudContext.ownerId, { title, author, chapters: seedChapters, publishMetadata: nextMetadata });
      skipNextCloudSave.current = true;
      pendingLocalChanges.current = false;
      pendingChapterDeletes.current.clear();
      offlineDraftRef.current = { book: null, chapters: [] };
      setCloudContext(snapshot.context);
      setBookTitle(snapshot.bookTitle);
      setBookAuthor(snapshot.bookAuthor);
      setPublishMetadata(snapshot.publishMetadata);
      setChapters(snapshot.chapters);
      setComments(snapshot.comments);
      setActiveChapterId(snapshot.chapters[0]?.id ?? '');
      setFocusChapterId(snapshot.chapters[0]?.id ?? null);
      setEditorRevision((revision) => revision + 1);
      setSnapshots([]);
      setStoryNotes([]);
      setBetaLinks([]);
      setBetaFeedback([]);
      setListedMediaAssets([]);
      setSaveStatus('saved');
      setSyncState('synced');
      setCloudError(null);
      setHomeProjects((current) => [{ id: snapshot.context.bookId, title: snapshot.bookTitle, author: snapshot.bookAuthor, updatedAt: new Date().toISOString(), storage: 'cloud' }, ...current.filter((book) => book.id !== snapshot.context.bookId)]);
    } else {
      const priorId = getActiveLocalStudioBookId();
      if (priorId) {
        setActiveLocalStudioBookId(priorId);
        registerLocalStudioBook(priorId, bookTitle, bookAuthor);
        saveStudioState({ bookTitle, chapters, activeChapterId, publishMetadata });
      } else {
        saveStudioState({ bookTitle, chapters, activeChapterId, publishMetadata });
        setActiveLocalStudioBookId('local-default');
        registerLocalStudioBook('local-default', bookTitle, bookAuthor);
      }
      const nextId = `local-${createChapterId()}`;
      setActiveLocalStudioBookId(nextId);
      setLocalBookId(nextId);
      registerLocalStudioBook(nextId, title, author);
      const firstChapterId = seedChapters[0]?.id ?? '';
      saveStudioState({ bookTitle: title, chapters: seedChapters, activeChapterId: firstChapterId, publishMetadata: nextMetadata });
      pendingLocalChanges.current = false;
      offlineDraftRef.current = { book: null, chapters: [] };
      setCloudContext(null);
      setBookTitle(title);
      setBookAuthor(author);
      setPublishMetadata(nextMetadata);
      setChapters(seedChapters);
      setComments([]);
      setActiveChapterId(firstChapterId);
      setFocusChapterId(firstChapterId || null);
      setEditorRevision((revision) => revision + 1);
      setSnapshots([]);
      setStoryNotes([]);
      setBetaLinks([]);
      setBetaFeedback([]);
      setListedMediaAssets([]);
      setHomeProjects(localHomeProjectList());
      setSaveStatus('saved');
      setSyncState('local');
    }
    setMode('editor');
    setReviewPanel('comments');
    setShowHome(false);
  };

  const openBook = async (book: StudioBookSummary) => {
    if (book.storage === 'cloud') {
      const ownerId = cloudContext?.ownerId;
      if (!ownerId || !cloudReady) throw new Error('Your secure Studio workspace is still loading. Please try again.');
      if (!browserIsOnline()) throw new Error('You are offline. Reconnect to open this cloud manuscript.');
      if (cloudContext?.bookId === book.id) { setShowHome(false); return; }
      const snapshot = await loadCloudStudioState(ownerId, { bookTitle: BOOK_TITLE, author: ownerName, language: 'en', chapters: mockChapters, publishMetadata: DEFAULT_PUBLISH_METADATA }, book.id);
      skipNextCloudSave.current = true;
      pendingLocalChanges.current = false;
      pendingChapterDeletes.current.clear();
      offlineDraftRef.current = { book: null, chapters: [] };
      setCloudContext(snapshot.context);
      setBookTitle(snapshot.bookTitle);
      setBookAuthor(snapshot.bookAuthor);
      setPublishMetadata(snapshot.publishMetadata);
      setChapters(snapshot.chapters);
      setComments(snapshot.comments);
      setActiveChapterId(snapshot.chapters[0]?.id ?? '');
      setFocusChapterId(null);
      setEditorRevision((revision) => revision + 1);
      setSaveStatus('saved');
      setSyncState('synced');
      setCloudError(null);
    } else {
      setActiveLocalStudioBookId(book.id);
      setLocalBookId(book.id);
      offlineDraftRef.current = { book: null, chapters: [] };
      if (book.id === 'local-book' && !loadLocalStudioBooks().some((item) => item.id === book.id)) registerLocalStudioBook(book.id, book.title, book.author);
      const loaded = loadStudioState({ bookTitle: BOOK_TITLE, chapters: mockChapters, activeChapterId: 'chapter-1', publishMetadata: DEFAULT_PUBLISH_METADATA }, book.id);
      setCloudContext(null);
      setBookTitle(loaded.bookTitle);
      setBookAuthor(book.author || ownerName);
      setPublishMetadata(loaded.publishMetadata ?? DEFAULT_PUBLISH_METADATA);
      setChapters(loaded.chapters);
      setComments([]);
      setActiveChapterId(loaded.activeChapterId);
      setFocusChapterId(null);
      setEditorRevision((revision) => revision + 1);
      setSnapshots([]);
      setStoryNotes(loadLocalStoryNotes(book.id));
      setBetaLinks(loadLocalBetaLinks(book.id));
      setBetaFeedback(loadLocalBetaFeedback(book.id));
      setSyncState('local');
      setSaveStatus('saved');
    }
    setMode('editor');
    setShowHome(false);
  };

  if (showHome) {
    const currentProject = cloudContext
      ? homeProjects.find((book) => book.storage === 'cloud' && book.id === cloudContext.bookId)
      : homeProjects.find((book) => book.storage === 'local' && book.id === (getActiveLocalStudioBookId() ?? 'local-default'))
        ?? homeProjects.find((book) => book.storage === 'local');
    const projects = currentProject ? [currentProject, ...homeProjects.filter((book) => book.id !== currentProject.id || book.storage !== currentProject.storage)] : homeProjects;
    return <StudioHome authorName={ownerName} projects={projects} isLoading={homeProjectsLoading} isWorkspaceReady={!cloudMode || cloudReady && Boolean(cloudContext)} onOpenBook={openBook} onCreateBook={createBook} />;
  }

  return (
    <div className={`studio-app studio-app-editor${mobileKeyboardOpen ? ' mobile-keyboard-open' : ''}`}>
      <TopBar bookTitle={bookTitle} chapterBreadcrumb={chapterBreadcrumb} wordCount={activeChapter.wordCount} accountName={ownerName} mode={mode} onModeChange={setMode} saveStatus={saveStatus} syncState={syncState} isExporting={isExporting} exportLabel={exportLabel} exportError={exportError} onExportEpub={exportBook} onExportDocx={exportDocxBook} onPrintPdf={printPdfBook} storageMode={cloudMode ? 'cloud' : 'local'} leftCollapsed={leftCollapsed} rightCollapsed={rightCollapsed} onToggleBinder={() => setLeftCollapsed((collapsed) => !collapsed)} onToggleInspector={() => setRightCollapsed((collapsed) => !collapsed)} onFocusMode={() => { const restore = leftCollapsed && rightCollapsed; setLeftCollapsed(!restore); setRightCollapsed(!restore); }} onHome={() => setShowHome(true)} />
      {cloudError && <div className="studio-cloud-alert" role="status">Cloud sync issue: {cloudError}</div>}
      {chapterConflict && <ConflictPrompt chapterTitle={chapterConflict.remote.title} onKeepLocal={keepLocalConflictDraft} onLoadCloud={loadCloudConflictVersion} onSaveSnapshot={saveCloudConflictSnapshot} />}
      <div className={`studio-workspace mobile-view-${mobileTab} ${leftCollapsed ? 'left-collapsed' : ''} ${rightCollapsed ? 'right-collapsed' : ''}`}>
        {leftCollapsed && mobileTab !== 'binder' ? <button className="binder-expand" type="button" onClick={() => setLeftCollapsed(false)} aria-label="Expand chapter binder" aria-expanded="false" title="Expand binder (Ctrl/⌘+Alt+B)"><span className="sidebar-restore-icon" aria-hidden="true"><svg viewBox="0 0 20 20"><path d="m8 4.8 5.2 5.2L8 15.2M5 10h8" /></svg></span><span className="sidebar-restore-label">Binder</span></button> : <ChapterBinder
          chapters={chapters}
          activeChapterId={activeChapter.id}
          onCollapse={() => setLeftCollapsed(true)}
          defaultSection={activeChapter.section ?? 'body'}
          onSelect={(chapter) => setActiveChapterId(chapter.id)}
          onReorder={reorderChapter}
          onAddChapter={addChapter}
          onRename={renameChapter}
          onDuplicate={duplicateChapter}
          onSetStatus={updateChapterStatus}
          onBulkStatus={setBulkChapterStatus}
          onSaveSnapshot={(chapterId) => saveSnapshot('Binder snapshot', chapterId)}
          onDelete={deleteChapter}
        />}
        <EditorCanvas key={`${activeChapter.id}-${editorRevision}`} chapter={activeChapter} mode={mode} pageOrientation={publishMetadata.pageOrientation ?? 'portrait'} onPageOrientationChange={(pageOrientation) => updatePublishMetadata({ ...publishMetadata, pageOrientation })} pageBorder={publishMetadata.pageBorder ?? 'none'} pageBorderScope={publishMetadata.pageBorderScope ?? 'all-pages'} onPageBorderChange={(pageBorder) => updatePublishMetadata({ ...publishMetadata, pageBorder })} onPageBorderScopeChange={(pageBorderScope) => updatePublishMetadata({ ...publishMetadata, pageBorderScope })} ownerId={cloudContext?.ownerId} focusOnMount={focusChapterId === activeChapter.id} onEditorFocused={(chapterId) => setFocusChapterId((current) => current === chapterId ? null : current)} mediaAssets={mediaAssets} mediaLoading={mediaLoading} mediaError={mediaError} onRefreshMediaAssets={refreshMediaAssets} onDeleteMediaAsset={deleteMediaAsset} onDocumentChange={updateChapterDocument} onStatusChange={updateChapterStatus} />
        {rightCollapsed && mobileTab !== 'inspector' ? (
          <button className="review-expand" type="button" onClick={() => setRightCollapsed(false)} aria-label="Expand review sidebar" aria-expanded="false" title="Expand inspector (Ctrl/⌘+Alt+I)"><span className="sidebar-restore-icon" aria-hidden="true"><svg viewBox="0 0 20 20"><path d="m12 4.8-5.2 5.2 5.2 5.2M15 10H7" /></svg></span><span className="sidebar-restore-label">Inspector</span></button>
        ) : (
          <ReviewSidebar chapter={activeChapter} chapters={chapters} bookTitle={bookTitle} bookAuthor={bookAuthor} language={publishMetadata.language} publishMetadata={publishMetadata} onPublishMetadataChange={updatePublishMetadata} betaLinks={betaLinks} betaFeedback={betaFeedback} onCreateBetaLink={createBetaLink} onDeactivateBetaLink={deactivateBetaLink} onDeleteBetaLink={deleteBetaLink} panel={reviewPanel} comments={comments} snapshots={snapshots} notes={storyNotes} onPanelChange={setReviewPanel} onCollapse={() => { setRightCollapsed(true); setMobileTab('editor'); }} onAddComment={addComment} onResolveComment={resolveComment} onDeleteComment={deleteComment} onReportComment={reportComment} onSaveSnapshot={saveSnapshot} onRestoreSnapshot={restoreSnapshot} onDeleteSnapshot={deleteSnapshot} onCreateNote={createStoryNote} onUpdateNote={updateStoryNote} onDeleteNote={deleteStoryNote} onSelectChapter={setActiveChapterId} />
        )}
      </div>
      {mobileTab === 'preview' && <section className={`mobile-export-sheet${mobileExportSheetOpen ? ' is-open' : ''}`} aria-label="Export and publish">
        <div className="mobile-export-sheet-heading">
          <button className="mobile-export-sheet-toggle" type="button" aria-expanded={mobileExportSheetOpen} onClick={() => setMobileExportSheetOpen((open) => !open)}>
            <span className="mobile-sheet-grabber" aria-hidden="true" />
            <strong>Export &amp; Publish</strong>
            <span className="mobile-chapter-count">{chapters.length} {chapters.length === 1 ? 'chapter' : 'chapters'}</span>
          </button>
          <button className="mobile-export-close" type="button" aria-label="Close export sheet" onClick={() => setMobileExportSheetOpen(false)}>×</button>
        </div>
        {mobileExportSheetOpen && <div className="mobile-export-sheet-content">
          <p>Prepare your manuscript for readers or print.</p>
          <button className="mobile-export-row" type="button" disabled={isExporting} onClick={exportBook}><span><strong>EPUB 3 (E-Book)</strong><small>Reflowable e-book</small></span><b>{exportLabel?.includes('EPUB') ? 'Preparing…' : 'Export'}</b></button>
          <button className="mobile-export-row" type="button" disabled={isExporting} onClick={printPdfBook}><span><strong>Print PDF</strong><small>Open print layout</small></span><b>{exportLabel?.includes('PDF') ? 'Preparing…' : 'Save PDF'}</b></button>
          <button className="mobile-export-row" type="button" disabled={isExporting} onClick={exportDocxBook}><span><strong>Microsoft Word (DOCX)</strong><small>Editable manuscript</small></span><b>{exportLabel?.includes('DOCX') ? 'Preparing…' : 'Export'}</b></button>
          <button className="mobile-publish-cta" type="button" onClick={() => { setReviewPanel('publish'); setRightCollapsed(false); setMobileTab('inspector'); }}>Open publish settings</button>
        </div>}
      </section>}
      <nav className="mobile-bottom-nav" aria-label="Studio navigation">
        <button className={mobileTab === 'binder' ? 'active' : ''} aria-current={mobileTab === 'binder' ? 'page' : undefined} type="button" onClick={() => { setMobileTab('binder'); setLeftCollapsed(false); }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4.5h14v15H5zM8 4.5v15M10.5 8h5M10.5 12h5" /></svg><span>Binder</span>
        </button>
        <button className={mobileTab === 'editor' ? 'active' : ''} aria-current={mobileTab === 'editor' ? 'page' : undefined} type="button" onClick={() => { setMobileTab('editor'); setMode('editor'); }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19.5 5.7 14 16.5 3.2a2 2 0 0 1 2.8 2.8L8.5 16.8 4 19.5Z"/><path d="m14.8 4.9 2.8 2.8"/></svg><span>Editor</span>
        </button>
        <button className={mobileTab === 'preview' ? 'active' : ''} aria-current={mobileTab === 'preview' ? 'page' : undefined} type="button" onClick={() => { setMobileTab('preview'); setMode('preview'); setMobileExportSheetOpen(true); }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.1-5.5 9.5-5.5 9.5 5.5 9.5 5.5-3.1 5.5-9.5 5.5S2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.7"/></svg><span>Preview</span>
        </button>
        <button className={mobileTab === 'inspector' ? 'active' : ''} aria-current={mobileTab === 'inspector' ? 'page' : undefined} type="button" onClick={() => { setMobileTab('inspector'); setRightCollapsed(false); }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.2"/><path d="M5.5 20c.5-3.3 2.7-5 6.5-5s6 1.7 6.5 5"/></svg><span>Inspector</span>
        </button>
      </nav>
    </div>
  );
}
