import { useState } from 'react';
import type { BinderSection, Chapter } from '../types/studio';

interface ChapterBinderProps {
  chapters: Chapter[];
  activeChapterId: string;
  onSelect: (chapter: Chapter) => void;
  onReorder: (chapterId: string, section: BinderSection, index: number) => void;
}

const sections: Array<{ id: BinderSection; label: string; icon: string }> = [
  { id: 'front-matter', label: 'Front Matter', icon: '✦' },
  { id: 'body', label: 'Body', icon: '▤' },
  { id: 'back-matter', label: 'Back Matter', icon: '◫' },
];

export function ChapterBinder({ chapters, activeChapterId, onSelect, onReorder }: ChapterBinderProps) {
  const [draggedChapterId, setDraggedChapterId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ section: BinderSection; index: number } | null>(null);

  const clearDragState = () => {
    setDraggedChapterId(null);
    setDropTarget(null);
  };

  const handleDragStart = (event: React.DragEvent<HTMLButtonElement>, chapter: Chapter) => {
    setDraggedChapterId(chapter.id);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('application/x-somaflix-chapter', chapter.id);
    event.dataTransfer.setData('text/plain', chapter.id);
  };

  const handleDragOver = (event: React.DragEvent<HTMLElement>, section: BinderSection, index: number) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setDropTarget({ section, index });
  };

  const handleDrop = (event: React.DragEvent<HTMLElement>, section: BinderSection, index: number) => {
    event.preventDefault();
    event.stopPropagation();
    const chapterId = event.dataTransfer.getData('application/x-somaflix-chapter') || event.dataTransfer.getData('text/plain');
    if (chapterId) onReorder(chapterId, section, index);
    clearDragState();
  };

  return (
    <aside className="studio-binder" aria-label="Chapter and scene binder">
      <div className="studio-pane-heading">
        <div>
          <span className="studio-overline">Structure</span>
          <h2>Chapter &amp; Scene Binder</h2>
        </div>
        <button className="studio-icon-button" type="button" aria-label="Binder options">⋯</button>
      </div>
      <div className="studio-binder-actions">
        <button type="button"><span>＋</span> Add chapter</button>
        <button type="button" aria-label="Binder view options">☷</button>
      </div>
      <div className="studio-binder-scroll">
        {sections.map((section) => {
          const sectionChapters = chapters.filter((chapter) => chapter.section === section.id);
          return (
            <section className="binder-section" key={section.id}>
              <div className="binder-section-heading">
                <span className="binder-chevron">⌄</span>
                <span className="binder-section-icon">{section.icon}</span>
                <strong>{section.label}</strong>
                <span className="binder-section-count">{sectionChapters.length}</span>
              </div>
              <div
                className={`binder-chapters ${dropTarget?.section === section.id && dropTarget.index === sectionChapters.length ? 'drop-active' : ''}`}
                onDragOver={(event) => handleDragOver(event, section.id, sectionChapters.length)}
                onDrop={(event) => handleDrop(event, section.id, sectionChapters.length)}
              >
                {sectionChapters.map((chapter) => (
                  <button
                    className={`binder-chapter ${chapter.id === activeChapterId ? 'active' : ''} ${chapter.id === draggedChapterId ? 'is-dragging' : ''} ${dropTarget?.section === section.id && dropTarget.index === sectionChapters.indexOf(chapter) ? 'drop-target' : ''}`}
                    draggable={chapter.status !== 'locked'}
                    key={chapter.id}
                    onClick={() => onSelect(chapter)}
                    onDragEnd={clearDragState}
                    onDragOver={(event) => {
                      event.stopPropagation();
                      handleDragOver(event, section.id, sectionChapters.indexOf(chapter));
                    }}
                    onDragStart={(event) => handleDragStart(event, chapter)}
                    onDrop={(event) => handleDrop(event, section.id, sectionChapters.indexOf(chapter))}
                    type="button"
                    aria-grabbed={chapter.id === draggedChapterId}
                    title={chapter.status === 'locked' ? 'Locked chapter — unlock to reorder' : 'Drag to reorder chapter'}
                  >
                    <span className="binder-chapter-status" data-status={chapter.status} />
                    <span className="binder-chapter-copy">
                      <b>{chapter.title}</b>
                      <small>{chapter.wordCount.toLocaleString()} words · {chapter.status === 'under_review' ? 'Under review' : chapter.status === 'locked' ? 'Locked' : 'Draft'}</small>
                    </span>
                    <span className="binder-chapter-menu">⋮</span>
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </div>
      <div className="binder-footer">
        <span>Total manuscript</span>
        <strong>{chapters.reduce((total, chapter) => total + chapter.wordCount, 0).toLocaleString()} words</strong>
      </div>
    </aside>
  );
}
