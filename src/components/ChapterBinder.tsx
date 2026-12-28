import type { BinderSection, Chapter } from '../types/studio';

interface ChapterBinderProps {
  chapters: Chapter[];
  activeChapterId: string;
  onSelect: (chapter: Chapter) => void;
}

const sections: Array<{ id: BinderSection; label: string; icon: string }> = [
  { id: 'front-matter', label: 'Front Matter', icon: '✦' },
  { id: 'body', label: 'Body', icon: '▤' },
  { id: 'back-matter', label: 'Back Matter', icon: '◫' },
];

export function ChapterBinder({ chapters, activeChapterId, onSelect }: ChapterBinderProps) {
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
              <div className="binder-chapters">
                {sectionChapters.map((chapter) => (
                  <button
                    className={`binder-chapter ${chapter.id === activeChapterId ? 'active' : ''}`}
                    key={chapter.id}
                    onClick={() => onSelect(chapter)}
                    type="button"
                  >
                    <span className="binder-chapter-status" data-status={chapter.status} />
                    <span className="binder-chapter-copy">
                      <b>{chapter.title}</b>
                      <small>{chapter.wordCount.toLocaleString()} words</small>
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
