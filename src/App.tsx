import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChapterBinder } from './components/ChapterBinder';
import { EditorCanvas } from './components/EditorCanvas';
import { ReviewSidebar } from './components/ReviewSidebar';
import { TopBar } from './components/TopBar';
import { mockChapters, mockComments } from './mock/studioData';
import type { JSONContent } from '@tiptap/core';
import type { BinderSection, ChapterSnapshot, ChapterStatus, ReviewComment, ReviewPanel, StoryNote, StudioMediaAsset, StudioMode } from './types/studio';
import { ObjectUrlRegistry } from './editor/objectUrlRegistry';
import {
  createCloudComment,
  createCloudChapterSnapshot,
  createCloudStoryNote,
  createLocalChapterSnapshot,
  createLocalStoryNote,
  deleteCloudStoryNote,
  deleteLocalStoryNote,
  loadCloudChapterSnapshots,
  loadCloudStoryNotes,
  loadCloudStudioState,
  loadLocalChapterSnapshots,
  loadLocalStoryNotes,
  loadStudioState,
  saveCloudStudioState,
  saveStudioState,
  updateCloudStoryNote,
  updateLocalStoryNote,
  updateCloudComment,
  type CloudStudioContext,
  type SaveStatus,
} from './lib/studioPersistence';
import { supabase } from './lib/supabase';
import { createEpub, downloadEpub } from './export/epub';
import { createDocx, downloadDocx } from './export/docx';
import { printBook } from './export/pdf';
import { deleteStudioImage, listStudioImages, mergeStudioMediaAssets } from './lib/storage';

const BOOK_TITLE = 'The Art of Beginning';
const BOOK_AUTHOR = 'SomaFlix author';

export default function App() {
  const initialState = useMemo(() => loadStudioState({
    bookTitle: BOOK_TITLE,
    chapters: mockChapters,
    activeChapterId: 'chapter-1',
  }), []);
  const cloudMode = Boolean(supabase);
  const [bookTitle, setBookTitle] = useState(initialState.bookTitle);
  const [chapters, setChapters] = useState(initialState.chapters);
  const [comments, setComments] = useState<ReviewComment[]>(cloudMode ? [] : mockComments);
  const [snapshots, setSnapshots] = useState<ChapterSnapshot[]>([]);
  const [storyNotes, setStoryNotes] = useState<StoryNote[]>([]);
  const [listedMediaAssets, setListedMediaAssets] = useState<StudioMediaAsset[]>([]);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [cloudContext, setCloudContext] = useState<CloudStudioContext | null>(null);
  const [ownerName, setOwnerName] = useState('You');
  const [cloudReady, setCloudReady] = useState(!cloudMode);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const objectUrls = useRef(new ObjectUrlRegistry());
  const [activeChapterId, setActiveChapterId] = useState(initialState.activeChapterId);
  const [editorRevision, setEditorRevision] = useState(0);
  const [mode, setMode] = useState<StudioMode>('editor');
  const [reviewPanel, setReviewPanel] = useState<ReviewPanel>('comments');
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>(cloudMode ? 'saving' : 'saved');
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const cloudLoadStartedFor = useRef<string | null>(null);
  const skipNextCloudSave = useRef(false);
  const activeChapter = useMemo(() => chapters.find((chapter) => chapter.id === activeChapterId) ?? chapters[0], [activeChapterId, chapters]);
  const mediaAssets = useMemo(() => mergeStudioMediaAssets(chapters, listedMediaAssets), [chapters, listedMediaAssets]);

  useEffect(() => {
    objectUrls.current.sync(chapters.map((chapter) => chapter.content));
  }, [chapters]);

  useEffect(() => () => objectUrls.current.dispose(), []);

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
        return;
      }
      if (cloudLoadStartedFor.current === user.id) return;
      cloudLoadStartedFor.current = user.id;
      setOwnerName(String(user.user_metadata?.full_name ?? user.user_metadata?.name ?? user.email ?? 'You'));
      setSaveStatus('saving');
      try {
        const snapshot = await loadCloudStudioState(user.id, {
          bookTitle: BOOK_TITLE,
          author: BOOK_AUTHOR,
          language: 'en',
          chapters: mockChapters,
        });
        if (cancelled) return;
        skipNextCloudSave.current = true;
        setBookTitle(snapshot.bookTitle);
        setChapters(snapshot.chapters);
        setEditorRevision((revision) => revision + 1);
        setComments(snapshot.comments);
        setCloudContext(snapshot.context);
        setActiveChapterId((currentId) => snapshot.chapters.some((chapter) => chapter.id === currentId) ? currentId : snapshot.chapters[0]?.id ?? currentId);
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
    if (cloudMode) return undefined;
    if (!cloudReady) return undefined;
    setSaveStatus('saving');
    const timer = window.setTimeout(() => {
      try {
        saveStudioState({ bookTitle, chapters, activeChapterId });
        setSaveStatus('saved');
      } catch {
        setSaveStatus('error');
      }
    }, 450);
    return () => window.clearTimeout(timer);
  }, [activeChapterId, bookTitle, chapters, cloudMode, cloudReady]);

  useEffect(() => {
    if (!cloudMode || !cloudReady || !cloudContext) return undefined;
    if (skipNextCloudSave.current) {
      skipNextCloudSave.current = false;
      return undefined;
    }
    setSaveStatus('saving');
    const timer = window.setTimeout(() => {
      void saveCloudStudioState(cloudContext, bookTitle, chapters)
        .then(() => {
          setCloudError(null);
          setSaveStatus('saved');
        })
        .catch((error: unknown) => {
          setCloudError(error instanceof Error ? error.message : 'Could not save your Studio workspace.');
          setSaveStatus('error');
        });
    }, 650);
    return () => window.clearTimeout(timer);
  }, [bookTitle, chapters, cloudContext, cloudMode, cloudReady]);

  useEffect(() => {
    if (cloudMode) return undefined;
    const flushLocalState = () => {
      try {
        saveStudioState({ bookTitle, chapters, activeChapterId });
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
  }, [activeChapterId, bookTitle, chapters, cloudMode]);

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
            setStoryNotes(loadLocalStoryNotes());
          }
        }
        return;
      }
      setStoryNotes(loadLocalStoryNotes());
    };
    void loadStoryNotes();
    return () => { cancelled = true; };
  }, [cloudContext, cloudMode, cloudReady]);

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

  const updateChapterDocument = (chapterId: string, content: JSONContent, wordCount: number) => {
    setChapters((currentChapters) => currentChapters.map((chapter) => (
      chapter.id === chapterId ? { ...chapter, content, wordCount } : chapter
    )));
  };

  const updateChapterStatus = (chapterId: string, status: ChapterStatus) => {
    setChapters((currentChapters) => currentChapters.map((chapter) => (
      chapter.id === chapterId ? { ...chapter, status } : chapter
    )));
  };

  const reorderChapter = (chapterId: string, targetSection: BinderSection, targetIndex: number) => {
    setChapters((currentChapters) => {
      const movingChapter = currentChapters.find((chapter) => chapter.id === chapterId);
      if (!movingChapter) return currentChapters;

      const remaining = currentChapters.filter((chapter) => chapter.id !== chapterId);
      const grouped: Record<BinderSection, typeof currentChapters> = {
        'front-matter': remaining.filter((chapter) => chapter.section === 'front-matter'),
        body: remaining.filter((chapter) => chapter.section === 'body'),
        'back-matter': remaining.filter((chapter) => chapter.section === 'back-matter'),
      };
      const nextChapter = { ...movingChapter, section: targetSection };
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
    if (cloudMode && cloudContext) {
      setSaveStatus('saving');
      const comment = await createCloudComment(cloudContext, chapterId, ownerName, body, chapter.title);
      setComments((current) => [...current, comment]);
      setSaveStatus('saved');
      return;
    }
    setComments((current) => [...current, {
      id: globalThis.crypto?.randomUUID?.() ?? `local-comment-${Date.now()}`,
      chapterId,
      author: ownerName,
      initials: ownerName.split(/\s+/).map((part) => part[0] ?? '').join('').slice(0, 2).toUpperCase() || 'YO',
      location: `${chapter.title} · chapter`,
      body,
      timestamp: 'Just now',
      resolved: false,
    }]);
  };

  const resolveComment = async (commentId: string, resolved: boolean) => {
    const comment = comments.find((item) => item.id === commentId);
    if (!comment) return;
    if (cloudMode && cloudContext) {
      setSaveStatus('saving');
      await updateCloudComment(cloudContext, commentId, resolved);
      setSaveStatus('saved');
    }
    setComments((current) => current.map((item) => item.id === commentId ? { ...item, resolved } : item));
  };

  const saveSnapshot = async (label: string) => {
    const chapter = chapters.find((item) => item.id === activeChapter.id);
    if (!chapter) throw new Error('Chapter not found.');
    setSaveStatus('saving');
    const snapshot = cloudMode && cloudContext
      ? await createCloudChapterSnapshot(cloudContext, chapter, label)
      : createLocalChapterSnapshot(chapter, label);
    setSnapshots((current) => [snapshot, ...current]);
    setSaveStatus('saved');
  };

  const restoreSnapshot = async (snapshot: ChapterSnapshot) => {
    const currentChapter = chapters.find((item) => item.id === snapshot.chapterId);
    if (!currentChapter) throw new Error('Chapter not found.');
    // Keep a safety point before every restore. This protects edits made after
    // the last debounce or edits that were not yet synced when restore starts.
    const safetyLabel = `Auto-safety before restoring ${snapshot.label}`;
    const safetySnapshot = cloudMode && cloudContext
      ? await createCloudChapterSnapshot(cloudContext, currentChapter, safetyLabel)
      : createLocalChapterSnapshot(currentChapter, safetyLabel);
    setSnapshots((current) => [safetySnapshot, ...current]);
    setChapters((current) => current.map((chapter) => chapter.id === snapshot.chapterId
      ? { ...chapter, content: snapshot.content, wordCount: snapshot.wordCount }
      : chapter));
    setEditorRevision((revision) => revision + 1);
  };

  const createStoryNote = async (input: Pick<StoryNote, 'category' | 'title' | 'body'>) => {
    if (!input.title.trim()) throw new Error('Add a title before saving this note.');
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
      }
    }
    const note = createLocalStoryNote(cloudContext?.ownerId ?? 'local-owner', cloudContext?.bookId ?? 'local-book', input);
    setStoryNotes((current) => [note, ...current]);
  };

  const updateStoryNote = async (note: StoryNote) => {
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
      }
    }
    const updated = updateLocalStoryNote(note);
    setStoryNotes((current) => current.map((item) => item.id === updated.id ? updated : item));
  };

  const deleteStoryNote = async (noteId: string) => {
    const note = storyNotes.find((item) => item.id === noteId);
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
      }
    }
    deleteLocalStoryNote(noteId);
    setStoryNotes((current) => current.filter((item) => item.id !== noteId));
  };

  const exportBook = async () => {
    setExportError(null);
    setIsExporting(true);
    try {
      const epub = await createEpub({ title: bookTitle, author: BOOK_AUTHOR, language: 'en', chapters });
      downloadEpub(epub, bookTitle);
    } catch {
      setExportError('Could not create the EPUB. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  const exportDocxBook = async () => {
    setExportError(null);
    setIsExporting(true);
    try {
      const docx = await createDocx({ title: bookTitle, author: BOOK_AUTHOR, chapters });
      downloadDocx(docx, bookTitle);
    } catch {
      setExportError('Could not create the DOCX. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  const printPdfBook = async () => {
    setExportError(null);
    setIsExporting(true);
    try {
      printBook({ title: bookTitle, author: BOOK_AUTHOR, language: 'en', chapters });
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'Could not open print preview.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="studio-app">
      <TopBar bookTitle={bookTitle} chapterTitle={activeChapter.title} wordCount={activeChapter.wordCount} mode={mode} onModeChange={setMode} saveStatus={saveStatus} isExporting={isExporting} exportError={exportError} onExportEpub={exportBook} onExportDocx={exportDocxBook} onPrintPdf={printPdfBook} storageMode={cloudMode ? 'cloud' : 'local'} />
      {cloudError && <div className="studio-cloud-alert" role="status">Cloud sync issue: {cloudError}</div>}
      <div className={`studio-workspace ${rightCollapsed ? 'right-collapsed' : ''}`}>
        <ChapterBinder chapters={chapters} activeChapterId={activeChapter.id} onSelect={(chapter) => setActiveChapterId(chapter.id)} onReorder={reorderChapter} />
        <EditorCanvas key={`${activeChapter.id}-${editorRevision}`} chapter={activeChapter} mode={mode} ownerId={cloudContext?.ownerId} mediaAssets={mediaAssets} mediaLoading={mediaLoading} mediaError={mediaError} onRefreshMediaAssets={refreshMediaAssets} onDeleteMediaAsset={deleteMediaAsset} onDocumentChange={updateChapterDocument} onStatusChange={updateChapterStatus} />
        {rightCollapsed ? (
          <button className="review-expand" type="button" onClick={() => setRightCollapsed(false)} aria-label="Expand review sidebar">←<span>Review</span></button>
        ) : (
          <ReviewSidebar chapter={activeChapter} panel={reviewPanel} comments={comments} snapshots={snapshots} notes={storyNotes} onPanelChange={setReviewPanel} onCollapse={() => setRightCollapsed(true)} onAddComment={addComment} onResolveComment={resolveComment} onSaveSnapshot={saveSnapshot} onRestoreSnapshot={restoreSnapshot} onCreateNote={createStoryNote} onUpdateNote={updateStoryNote} onDeleteNote={deleteStoryNote} />
        )}
      </div>
    </div>
  );
}
