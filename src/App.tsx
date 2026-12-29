import { useEffect, useMemo, useRef, useState } from 'react';
import { ChapterBinder } from './components/ChapterBinder';
import { EditorCanvas } from './components/EditorCanvas';
import { ReviewSidebar } from './components/ReviewSidebar';
import { TopBar } from './components/TopBar';
import { mockChapters, mockComments } from './mock/studioData';
import type { JSONContent } from '@tiptap/core';
import type { ReviewPanel, StudioMode } from './types/studio';
import { ObjectUrlRegistry } from './editor/objectUrlRegistry';

export default function App() {
  const [chapters, setChapters] = useState(mockChapters);
  const objectUrls = useRef(new ObjectUrlRegistry());
  const [activeChapterId, setActiveChapterId] = useState('chapter-1');
  const [mode, setMode] = useState<StudioMode>('editor');
  const [reviewPanel, setReviewPanel] = useState<ReviewPanel>('comments');
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const activeChapter = useMemo(() => chapters.find((chapter) => chapter.id === activeChapterId) ?? chapters[0], [activeChapterId, chapters]);

  useEffect(() => () => objectUrls.current.dispose(), []);

  const updateChapterDocument = (chapterId: string, content: JSONContent, wordCount: number) => {
    setChapters((currentChapters) => {
      const nextChapters = currentChapters.map((chapter) => (
        chapter.id === chapterId ? { ...chapter, content, wordCount } : chapter
      ));
      objectUrls.current.sync(nextChapters.map((chapter) => chapter.content));
      return nextChapters;
    });
  };

  return (
    <div className="studio-app">
      <TopBar bookTitle="The Art of Beginning" chapterTitle={activeChapter.title} wordCount={activeChapter.wordCount} mode={mode} onModeChange={setMode} />
      <div className={`studio-workspace ${rightCollapsed ? 'right-collapsed' : ''}`}>
        <ChapterBinder chapters={chapters} activeChapterId={activeChapter.id} onSelect={(chapter) => setActiveChapterId(chapter.id)} />
        <EditorCanvas key={activeChapter.id} chapter={activeChapter} mode={mode} onDocumentChange={updateChapterDocument} />
        {rightCollapsed ? (
          <button className="review-expand" type="button" onClick={() => setRightCollapsed(false)} aria-label="Expand review sidebar">←<span>Review</span></button>
        ) : (
          <ReviewSidebar panel={reviewPanel} comments={mockComments} onPanelChange={setReviewPanel} onCollapse={() => setRightCollapsed(true)} />
        )}
      </div>
    </div>
  );
}
