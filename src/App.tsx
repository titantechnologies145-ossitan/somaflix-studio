import { useEffect, useMemo, useRef, useState } from 'react';
import { ChapterBinder } from './components/ChapterBinder';
import { EditorCanvas } from './components/EditorCanvas';
import { ReviewSidebar } from './components/ReviewSidebar';
import { TopBar } from './components/TopBar';
import { mockChapters, mockComments } from './mock/studioData';
import type { JSONContent } from '@tiptap/core';
import type { BinderSection, ReviewPanel, StudioMode } from './types/studio';
import { ObjectUrlRegistry } from './editor/objectUrlRegistry';
import { loadStudioState, saveStudioState, type SaveStatus } from './lib/studioPersistence';
import { createEpub, downloadEpub } from './export/epub';

const BOOK_TITLE = 'The Art of Beginning';
const BOOK_AUTHOR = 'SomaFlix author';

export default function App() {
  const initialState = useMemo(() => loadStudioState({
    bookTitle: BOOK_TITLE,
    chapters: mockChapters,
    activeChapterId: 'chapter-1',
  }), []);
  const [chapters, setChapters] = useState(initialState.chapters);
  const objectUrls = useRef(new ObjectUrlRegistry());
  const [activeChapterId, setActiveChapterId] = useState(initialState.activeChapterId);
  const [mode, setMode] = useState<StudioMode>('editor');
  const [reviewPanel, setReviewPanel] = useState<ReviewPanel>('comments');
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const hasMounted = useRef(false);
  const activeChapter = useMemo(() => chapters.find((chapter) => chapter.id === activeChapterId) ?? chapters[0], [activeChapterId, chapters]);

  useEffect(() => {
    objectUrls.current.sync(chapters.map((chapter) => chapter.content));
  }, [chapters]);

  useEffect(() => () => objectUrls.current.dispose(), []);

  useEffect(() => {
    if (!hasMounted.current) {
      hasMounted.current = true;
      return undefined;
    }

    setSaveStatus('saving');
    const timer = window.setTimeout(() => {
      try {
        saveStudioState({ bookTitle: BOOK_TITLE, chapters, activeChapterId });
        setSaveStatus('saved');
      } catch {
        setSaveStatus('error');
      }
    }, 450);
    return () => window.clearTimeout(timer);
  }, [chapters, activeChapterId]);

  useEffect(() => {
    const flushLocalState = () => {
      try {
        saveStudioState({ bookTitle: BOOK_TITLE, chapters, activeChapterId });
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
  }, [chapters, activeChapterId]);

  const updateChapterDocument = (chapterId: string, content: JSONContent, wordCount: number) => {
    setChapters((currentChapters) => {
      return currentChapters.map((chapter) => (
        chapter.id === chapterId ? { ...chapter, content, wordCount } : chapter
      ));
    });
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

  const exportBook = async () => {
    setExportError(null);
    setIsExporting(true);
    try {
      const epub = await createEpub({ title: BOOK_TITLE, author: BOOK_AUTHOR, language: 'en', chapters });
      downloadEpub(epub, BOOK_TITLE);
    } catch {
      setExportError('Could not create the EPUB. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="studio-app">
      <TopBar bookTitle={BOOK_TITLE} chapterTitle={activeChapter.title} wordCount={activeChapter.wordCount} mode={mode} onModeChange={setMode} saveStatus={saveStatus} isExporting={isExporting} exportError={exportError} onExport={exportBook} />
      <div className={`studio-workspace ${rightCollapsed ? 'right-collapsed' : ''}`}>
        <ChapterBinder chapters={chapters} activeChapterId={activeChapter.id} onSelect={(chapter) => setActiveChapterId(chapter.id)} onReorder={reorderChapter} />
        <EditorCanvas key={activeChapter.id} chapter={activeChapter} mode={mode} onDocumentChange={updateChapterDocument} />
        {rightCollapsed ? (
          <button className="review-expand" type="button" onClick={() => setRightCollapsed(false)} aria-label="Expand review sidebar">←<span>Review</span></button>
        ) : (
          <ReviewSidebar chapter={activeChapter} panel={reviewPanel} comments={mockComments} onPanelChange={setReviewPanel} onCollapse={() => setRightCollapsed(true)} />
        )}
      </div>
    </div>
  );
}
