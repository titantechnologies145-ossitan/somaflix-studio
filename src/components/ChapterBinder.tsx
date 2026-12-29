import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { BinderSection, Chapter, ChapterStatus } from '../types/studio';

interface ChapterBinderProps {
  chapters: Chapter[];
  activeChapterId: string;
  onSelect: (chapter: Chapter) => void;
  onReorder: (chapterId: string, section: BinderSection, index: number) => void;
  onAddChapter: (section: BinderSection) => void;
  defaultSection: BinderSection;
  onRename: (chapter: Chapter) => void;
  onDuplicate: (chapter: Chapter) => void;
  onSetStatus: (chapterId: string, status: ChapterStatus) => void;
  onBulkStatus: (status: ChapterStatus) => void;
  onSaveSnapshot: (chapterId: string) => Promise<void>;
  onDelete: (chapter: Chapter) => void;
}

const sections: Array<{ id: BinderSection; label: string; icon: string }> = [
  { id: 'front-matter', label: 'Front Matter', icon: '✦' },
  { id: 'body', label: 'Body', icon: '▤' },
  { id: 'back-matter', label: 'Back Matter', icon: '◫' },
];

export function ChapterBinder({ chapters, activeChapterId, onSelect, onReorder, onAddChapter, defaultSection, onRename, onDuplicate, onSetStatus, onBulkStatus, onSaveSnapshot, onDelete }: ChapterBinderProps) {
  const [draggedChapterId, setDraggedChapterId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ section: BinderSection; index: number } | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<Set<BinderSection>>(() => new Set());
  const [outlineView, setOutlineView] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterQuery, setFilterQuery] = useState('');
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [openChapterMenu, setOpenChapterMenu] = useState<string | null>(null);
  const [chapterMenuPosition, setChapterMenuPosition] = useState<{ top: number; left: number } | null>(null);
  const [feedback, setFeedback] = useState('');
  const headerTriggerRef = useRef<HTMLButtonElement>(null);
  const headerMenuRef = useRef<HTMLDivElement>(null);
  const chapterTriggerRefs = useRef(new Map<string, HTMLButtonElement>());
  const chapterMenuRefs = useRef(new Map<string, HTMLDivElement>());

  useEffect(() => {
    if (!headerMenuOpen && !openChapterMenu) return undefined;
    const handleOutsidePointer = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (headerMenuOpen && !headerMenuRef.current?.contains(target) && !headerTriggerRef.current?.contains(target)) setHeaderMenuOpen(false);
      if (openChapterMenu && !chapterMenuRefs.current.get(openChapterMenu)?.contains(target) && !chapterTriggerRefs.current.get(openChapterMenu)?.contains(target)) setOpenChapterMenu(null);
    };
    document.addEventListener('pointerdown', handleOutsidePointer);
    return () => document.removeEventListener('pointerdown', handleOutsidePointer);
  }, [headerMenuOpen, openChapterMenu]);

  const clearDragState = () => {
    setDraggedChapterId(null);
    setDropTarget(null);
  };

  const handleDragStart = (event: React.DragEvent<HTMLDivElement>, chapter: Chapter) => {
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
    const draggedChapter = chapters.find((chapter) => chapter.id === chapterId);
    if (draggedChapter?.status === 'locked') setFeedback('Unlock a chapter before moving it.');
    else if (chapterId) onReorder(chapterId, section, index);
    clearDragState();
  };

  const toggleSection = (section: BinderSection) => {
    if (!collapsedSections.has(section) && openChapterMenu && chapters.some((chapter) => chapter.id === openChapterMenu && chapter.section === section)) setOpenChapterMenu(null);
    setCollapsedSections((current) => {
      const next = new Set(current);
      if (next.has(section)) next.delete(section);
      else next.add(section);
      return next;
    });
  };
  const setAllSections = (collapsed: boolean) => {
    setOpenChapterMenu(null);
    setCollapsedSections(collapsed ? new Set(sections.map((section) => section.id)) : new Set());
  };
  const selectBoundaryChapter = (last: boolean) => {
    const ordered = sections.flatMap((section) => chapters.filter((chapter) => chapter.section === section.id));
    const chapter = last ? ordered.at(-1) : ordered[0];
    if (chapter) {
      setOpenChapterMenu(null);
      setCollapsedSections((current) => { const next = new Set(current); next.delete(chapter.section); return next; });
      onSelect(chapter);
    }
  };
  const moveByKeyboard = (event: React.KeyboardEvent<HTMLButtonElement>, section: BinderSection, sectionChapters: Chapter[], index: number, chapter: Chapter) => {
    if (!event.altKey || event.ctrlKey || event.metaKey || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    if (chapter.status === 'locked') { setFeedback('Unlock a chapter before moving it.'); return; }
    const sectionIndex = sections.findIndex((item) => item.id === section);
    if (event.key === 'ArrowUp' && index > 0) onReorder(chapter.id, section, index - 1);
    else if (event.key === 'ArrowDown' && index < sectionChapters.length - 1) onReorder(chapter.id, section, index + 2);
    else {
      const step = event.key === 'ArrowUp' ? -1 : 1;
      const nextSection = sections[sectionIndex + step];
      if (!nextSection) return;
      const nextCount = chapters.filter((item) => item.section === nextSection.id).length;
      onReorder(chapter.id, nextSection.id, event.key === 'ArrowUp' ? nextCount : 0);
    }
  };
  const addToSection = (section: BinderSection) => {
    setOpenChapterMenu(null);
    setCollapsedSections((current) => { const next = new Set(current); next.delete(section); return next; });
    setHeaderMenuOpen(false);
    onAddChapter(section);
  };
  const saveChapterSnapshot = (chapter: Chapter) => {
    setOpenChapterMenu(null);
    void onSaveSnapshot(chapter.id).catch(() => setFeedback('Could not save the chapter snapshot.'));
  };
  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>, onEscape: () => void) => {
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"], [role="menuitemradio"]')).filter((item) => !item.disabled);
    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      onEscape();
      return;
    }
    if (!items.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const nextIndex = event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? items.length - 1
          : (currentIndex + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items[nextIndex]?.focus();
    }
  };
  const focusFirstMenuItem = (getMenu: () => HTMLDivElement | null) => requestAnimationFrame(() => getMenu()?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled), [role="menuitemradio"]:not(:disabled)')?.focus());
  const openCardMenu = (chapterId: string) => {
    if (openChapterMenu === chapterId) {
      setOpenChapterMenu(null);
      return;
    }
    const bounds = chapterTriggerRefs.current.get(chapterId)?.getBoundingClientRect();
    if (bounds) {
      const menuWidth = Math.min(250, window.innerWidth - 38);
      const menuHeight = Math.min(window.innerHeight * 0.7, 540);
      setChapterMenuPosition({
        top: Math.max(8, Math.min(bounds.top, window.innerHeight - menuHeight - 8)),
        left: Math.max(8, Math.min(bounds.right - menuWidth, window.innerWidth - menuWidth - 8)),
      });
    }
    setOpenChapterMenu(chapterId);
    focusFirstMenuItem(() => chapterMenuRefs.current.get(chapterId) ?? null);
  };
  const normalizedFilter = filterQuery.trim().toLocaleLowerCase();
  const chapterMatchesFilter = (chapter: Chapter) => !normalizedFilter || `${chapter.title} ${chapter.status.replace('_', ' ')}`.toLocaleLowerCase().includes(normalizedFilter);

  return (
    <aside className="studio-binder" aria-label="Chapter and scene binder">
      <div className="studio-pane-heading">
        <div>
          <span className="studio-overline">Structure</span>
          <h2>Chapter &amp; Scene Binder</h2>
        </div>
        <div className="binder-overflow-wrap">
          <button ref={headerTriggerRef} className="studio-icon-button" type="button" aria-label="Binder options" aria-haspopup="menu" aria-expanded={headerMenuOpen} title="Binder and manuscript actions" onClick={() => {
            const opening = !headerMenuOpen;
            setHeaderMenuOpen(opening);
            if (opening) focusFirstMenuItem(() => headerMenuRef.current);
          }}>⋯</button>
          {headerMenuOpen && <div ref={headerMenuRef} className="binder-overflow-menu" role="menu" aria-label="Binder actions" onKeyDown={(event) => handleMenuKeyDown(event, () => { setHeaderMenuOpen(false); requestAnimationFrame(() => headerTriggerRef.current?.focus()); })}>
            <button role="menuitem" type="button" disabled={!collapsedSections.size} onClick={() => { setAllSections(false); setHeaderMenuOpen(false); }}>Expand all sections</button>
            <button role="menuitem" type="button" disabled={collapsedSections.size === sections.length} onClick={() => { setAllSections(true); setHeaderMenuOpen(false); }}>Collapse all sections</button>
            <div className="binder-menu-divider" />
            <strong>Add chapter to section</strong>
            {sections.map((section) => <button key={section.id} role="menuitem" type="button" onClick={() => addToSection(section.id)}>＋ {section.label}</button>)}
            <div className="binder-menu-divider" />
            <button role="menuitem" type="button" disabled={!chapters.length} onClick={() => { selectBoundaryChapter(false); setHeaderMenuOpen(false); }}>Select first chapter</button>
            <button role="menuitem" type="button" disabled={!chapters.length} onClick={() => { selectBoundaryChapter(true); setHeaderMenuOpen(false); }}>Select last chapter</button>
            <div className="binder-menu-divider" />
            <strong>Bulk status · unlocked chapters</strong>
            {(['draft', 'under_review', 'locked'] as const).map((status) => <button key={status} role="menuitem" type="button" disabled={!chapters.some((chapter) => chapter.status !== 'locked' && chapter.status !== status)} onClick={() => {
              if (status === 'locked' && !window.confirm('Lock every currently unlocked chapter? You can unlock chapters individually.')) return;
              onBulkStatus(status);
              setHeaderMenuOpen(false);
            }}>Set unlocked to {status === 'under_review' ? 'Under Review' : status === 'locked' ? 'Locked' : 'Draft'}</button>)}
          </div>}
        </div>
      </div>
      <div className="studio-binder-actions">
        <button type="button" title={`Add a chapter to ${sections.find((section) => section.id === defaultSection)?.label ?? 'Body'}`} onClick={() => addToSection(defaultSection)}><span>＋</span> Add chapter</button>
        <button className={`binder-filter-toggle ${filterOpen || filterQuery ? 'active' : ''}`} type="button" aria-label={filterOpen ? 'Close chapter filter' : 'Filter chapters'} aria-expanded={filterOpen} title="Filter chapters by title or status" onClick={() => setFilterOpen((open) => !open)}><svg aria-hidden="true" viewBox="0 0 20 20"><path d="M3 4h14l-5.4 6.1v4.7L8.4 16v-5.9L3 4Z" /></svg></button>
        <button type="button" aria-label={outlineView ? 'Switch to grouped chapter cards' : 'Switch to compact outline'} aria-pressed={outlineView} title={outlineView ? 'Grouped cards' : 'Compact outline'} onClick={() => setOutlineView((view) => !view)}>☷</button>
      </div>
      {filterOpen && <div className="binder-filter-field"><input autoFocus aria-label="Filter chapters" onChange={(event) => setFilterQuery(event.currentTarget.value)} onKeyDown={(event) => { if (event.key === 'Escape') { setFilterQuery(''); setFilterOpen(false); } }} placeholder="Find chapter or status…" type="search" value={filterQuery} /><button type="button" aria-label="Clear chapter filter" title="Clear filter" disabled={!filterQuery} onClick={() => setFilterQuery('')}>×</button></div>}
      {feedback && <p className="binder-feedback" role="status">{feedback}<button type="button" aria-label="Dismiss message" title="Dismiss" onClick={() => setFeedback('')}>×</button></p>}
      <div className="studio-binder-scroll" onScroll={() => { if (openChapterMenu) setOpenChapterMenu(null); }}>
        {sections.map((section) => {
          const sectionChapters = chapters.filter((chapter) => chapter.section === section.id);
          const visibleSectionChapters = sectionChapters.filter(chapterMatchesFilter);
          return (
            <section className={`binder-section ${collapsedSections.has(section.id) ? 'collapsed' : ''}`} key={section.id}>
              <button className={`binder-section-heading ${dropTarget?.section === section.id && dropTarget.index === sectionChapters.length ? 'section-drop-target' : ''}`} type="button" aria-expanded={!collapsedSections.has(section.id)} title={`${collapsedSections.has(section.id) ? 'Expand' : 'Collapse'} ${section.label}; drop a chapter here to move it to the end of this section`} onClick={() => toggleSection(section.id)} onDragOver={(event) => handleDragOver(event, section.id, sectionChapters.length)} onDrop={(event) => handleDrop(event, section.id, sectionChapters.length)}>
                <span className="binder-chevron" aria-hidden="true">{collapsedSections.has(section.id) ? '›' : '⌄'}</span>
                <span className="binder-section-icon">{section.icon}</span>
                <strong>{section.label}</strong>
                <span className="binder-section-count" aria-label={`${sectionChapters.length} chapters`}>{sectionChapters.length}</span>
              </button>
              {!collapsedSections.has(section.id) && <div
                className={`binder-chapters ${outlineView ? 'outline' : ''} ${dropTarget?.section === section.id && dropTarget.index === sectionChapters.length ? 'drop-active' : ''}`}
                onDragOver={(event) => handleDragOver(event, section.id, sectionChapters.length)}
                onDrop={(event) => handleDrop(event, section.id, sectionChapters.length)}
              >
                {visibleSectionChapters.map((chapter) => {
                  const index = sectionChapters.indexOf(chapter);
                  return (
                  <div className={`binder-chapter-row ${outlineView ? 'outline' : ''} ${chapter.id === draggedChapterId ? 'is-dragging' : ''} ${dropTarget?.section === section.id && dropTarget.index === index ? 'drop-target' : ''}`} draggable={chapter.status !== 'locked'} key={chapter.id} onDragEnd={clearDragState} onDragOver={(event) => { event.stopPropagation(); handleDragOver(event, section.id, index); }} onDragStart={(event) => handleDragStart(event, chapter)} onDrop={(event) => handleDrop(event, section.id, index)} title={chapter.status === 'locked' ? 'Locked chapter — unlock to reorder' : 'Drag to reorder chapter'}>
                    <button className={`binder-chapter ${chapter.id === activeChapterId ? 'active' : ''}`} type="button" aria-current={chapter.id === activeChapterId ? 'page' : undefined} aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown" title="Select chapter · Alt+↑/↓ to reorder" onClick={() => { setOpenChapterMenu(null); onSelect(chapter); }} onKeyDown={(event) => moveByKeyboard(event, section.id, sectionChapters, index, chapter)}>
                      <span className="binder-drag-grip" aria-hidden="true">⠿</span>
                      <span className="binder-chapter-status" data-status={chapter.status} aria-hidden="true" />
                      <span className="binder-chapter-copy"><b>{chapter.title}</b><small>{chapter.wordCount.toLocaleString()} words · {chapter.status === 'under_review' ? 'Under review' : chapter.status === 'locked' ? 'Locked' : 'Draft'}</small></span>
                    </button>
                    <button ref={(element) => { if (element) chapterTriggerRefs.current.set(chapter.id, element); else chapterTriggerRefs.current.delete(chapter.id); }} className={`binder-chapter-menu-trigger ${openChapterMenu === chapter.id ? 'open' : ''}`} type="button" aria-label={`Actions for ${chapter.title}`} aria-haspopup="menu" aria-expanded={openChapterMenu === chapter.id} title={`Actions for ${chapter.title}`} onClick={() => openCardMenu(chapter.id)}>⋮</button>
                    {openChapterMenu === chapter.id && chapterMenuPosition && createPortal(<div ref={(element) => { if (element) chapterMenuRefs.current.set(chapter.id, element); else chapterMenuRefs.current.delete(chapter.id); }} className="binder-chapter-menu-popover" style={{ position: 'fixed', top: chapterMenuPosition.top, left: chapterMenuPosition.left, right: 'auto' }} role="menu" aria-label={`${chapter.title} actions`} onKeyDown={(event) => handleMenuKeyDown(event, () => { setOpenChapterMenu(null); requestAnimationFrame(() => chapterTriggerRefs.current.get(chapter.id)?.focus()); })}>
                      <strong className="binder-card-menu-title">{chapter.title}</strong>
                      <button role="menuitem" type="button" disabled={chapter.status === 'locked'} title={chapter.status === 'locked' ? 'Unlock this chapter before renaming it' : 'Rename this chapter'} onClick={() => { setOpenChapterMenu(null); onRename(chapter); }}>Rename</button>
                      <button role="menuitem" type="button" onClick={() => { setOpenChapterMenu(null); onDuplicate(chapter); }}>Duplicate as draft</button>
                      <div className="binder-menu-divider" />
                      <strong>Status</strong>
                      {(['draft', 'under_review', 'locked'] as const).map((status) => <button className={chapter.status === status ? 'selected' : ''} key={status} role="menuitemradio" type="button" disabled={chapter.status === status} aria-checked={chapter.status === status} onClick={() => { onSetStatus(chapter.id, status); setOpenChapterMenu(null); }}>{chapter.status === status ? '✓ ' : ''}{status === 'under_review' ? 'Under Review' : status === 'locked' ? 'Locked' : 'Draft'}</button>)}
                      <div className="binder-menu-divider" />
                      <strong>Move to section</strong>
                      {sections.map((targetSection) => <button key={targetSection.id} role="menuitem" type="button" disabled={chapter.status === 'locked' || targetSection.id === section.id} title={chapter.status === 'locked' ? 'Unlock this chapter before moving it' : undefined} onClick={() => { onReorder(chapter.id, targetSection.id, chapters.filter((item) => item.section === targetSection.id).length); setOpenChapterMenu(null); }}>{targetSection.label}</button>)}
                      <div className="binder-menu-divider" />
                      <button role="menuitem" type="button" onClick={() => saveChapterSnapshot(chapter)}>Save snapshot</button>
                      <button className="danger" role="menuitem" type="button" disabled={chapter.status === 'locked'} title={chapter.status === 'locked' ? 'Unlock this chapter before deleting it' : 'Delete chapter'} onClick={() => { setOpenChapterMenu(null); onDelete(chapter); }}>Delete chapter</button>
                    </div>, document.body)}
                  </div>
                );
                })}
                {!visibleSectionChapters.length && <p className="binder-empty-section">{normalizedFilter ? 'No matching chapters in this section.' : 'No chapters yet. Drop a chapter here or use Add chapter.'}</p>}
              </div>}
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
