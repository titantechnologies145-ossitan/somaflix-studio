import { useMemo, useState } from 'react';
import { ChapterBinder } from './components/ChapterBinder';
import { EditorCanvas } from './components/EditorCanvas';
import { ReviewSidebar } from './components/ReviewSidebar';
import { TopBar } from './components/TopBar';
import { mockChapters, mockComments } from './mock/studioData';
import type { ReviewPanel, StudioMode } from './types/studio';

export default function App() {
  const [activeChapterId, setActiveChapterId] = useState('chapter-1');
  const [mode, setMode] = useState<StudioMode>('editor');
  const [reviewPanel, setReviewPanel] = useState<ReviewPanel>('comments');
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [wordCount, setWordCount] = useState(1248);
  const activeChapter = useMemo(() => mockChapters.find((chapter) => chapter.id === activeChapterId) ?? mockChapters[0], [activeChapterId]);

  return (
    <div className="studio-app">
      <TopBar bookTitle="The Art of Beginning" chapterTitle={activeChapter.title} wordCount={wordCount} mode={mode} onModeChange={setMode} />
      <div className={`studio-workspace ${rightCollapsed ? 'right-collapsed' : ''}`}>
        <ChapterBinder chapters={mockChapters} activeChapterId={activeChapter.id} onSelect={(chapter) => { setActiveChapterId(chapter.id); setWordCount(chapter.wordCount); }} />
        <EditorCanvas chapter={activeChapter} mode={mode} onWordCountChange={setWordCount} />
        {rightCollapsed ? (
          <button className="review-expand" type="button" onClick={() => setRightCollapsed(false)} aria-label="Expand review sidebar">←<span>Review</span></button>
        ) : (
          <ReviewSidebar panel={reviewPanel} comments={mockComments} onPanelChange={setReviewPanel} onCollapse={() => setRightCollapsed(true)} />
        )}
      </div>
    </div>
  );
}
