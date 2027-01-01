import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

export type StudioBookTemplate = 'blank' | 'starter';

export interface StudioBookSummary {
  id: string;
  title: string;
  author: string;
  updatedAt: string;
  storage: 'cloud' | 'local';
}

export interface CreateStudioBookInput {
  title: string;
  subtitle: string;
  author: string;
  template: StudioBookTemplate;
}

interface StudioHomeProps {
  authorName: string;
  projects: StudioBookSummary[];
  isLoading: boolean;
  isWorkspaceReady: boolean;
  onOpenBook: (book: StudioBookSummary) => Promise<void> | void;
  onCreateBook: (input: CreateStudioBookInput) => Promise<void>;
}

function formatUpdatedAt(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Recently';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function CreateBookDialog({ authorName, onClose, onCreate }: { authorName: string; onClose: () => void; onCreate: StudioHomeProps['onCreateBook'] }) {
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [author, setAuthor] = useState(authorName);
  const [template, setTemplate] = useState<StudioBookTemplate>('starter');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [busy, onClose]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const cleanTitle = title.trim();
    if (!cleanTitle) { setError('Enter a title to create your book.'); return; }
    setBusy(true);
    setError('');
    try {
      await onCreate({ title: cleanTitle, subtitle: subtitle.trim(), author: author.trim() || authorName, template });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not create the book. Please try again.');
      setBusy(false);
    }
  };

  return (
    <div className="studio-create-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section className="studio-create-dialog" role="dialog" aria-modal="true" aria-labelledby="studio-create-title">
        <button className="studio-create-close" type="button" onClick={onClose} disabled={busy} aria-label="Close create book dialog">×</button>
        <span className="studio-home-eyebrow">NEW MANUSCRIPT</span>
        <h2 id="studio-create-title">Start a new book</h2>
        <p>Give your manuscript a name. You can refine the details and structure as you write.</p>
        <form onSubmit={(event) => void submit(event)}>
          <label>Book title <span aria-hidden="true">*</span><input autoFocus required maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Your book title" /></label>
          <label>Subtitle <small>Optional</small><input maxLength={220} value={subtitle} onChange={(event) => setSubtitle(event.target.value)} placeholder="A short subtitle" /></label>
          <label>Author name <small>Optional</small><input maxLength={120} value={author} onChange={(event) => setAuthor(event.target.value)} placeholder={authorName} /></label>
          <fieldset className="studio-template-picker">
            <legend>Starting template</legend>
            <label className={template === 'starter' ? 'selected' : ''}><input type="radio" name="book-template" checked={template === 'starter'} onChange={() => setTemplate('starter')} /><span><strong>Starter sections</strong><small>Front matter, a first chapter, and author note</small></span></label>
            <label className={template === 'blank' ? 'selected' : ''}><input type="radio" name="book-template" checked={template === 'blank'} onChange={() => setTemplate('blank')} /><span><strong>Blank manuscript</strong><small>A single empty chapter, ready to write</small></span></label>
          </fieldset>
          {error && <p className="studio-create-error" role="alert">{error}</p>}
          <div className="studio-create-actions">
            <button className="studio-create-cancel" type="button" onClick={onClose} disabled={busy}>Cancel</button>
            <button className="studio-create-submit" type="submit" disabled={busy || !title.trim()} aria-busy={busy}><span aria-hidden="true">＋</span> {busy ? 'Creating…' : 'Create new book'}</button>
          </div>
        </form>
      </section>
    </div>
  );
}

export function StudioHome({ authorName, projects, isLoading, isWorkspaceReady, onOpenBook, onCreateBook }: StudioHomeProps) {
  const [creating, setCreating] = useState(false);
  const [openingBookId, setOpeningBookId] = useState<string | null>(null);
  const [openError, setOpenError] = useState('');
  const currentProject = projects[0];
  const openBook = async (book: StudioBookSummary) => {
    if (openingBookId) return;
    setOpeningBookId(book.id);
    setOpenError('');
    try { await onOpenBook(book); }
    catch (reason) { setOpenError(reason instanceof Error ? reason.message : 'Could not open this manuscript. Please try again.'); }
    finally { setOpeningBookId(null); }
  };

  return (
    <main className="studio-home">
      <header className="studio-home-topbar">
        <div className="studio-brand-lockup"><span className="studio-logo-mark">S</span><span className="studio-brand-name">Soma<span>Flix</span> <small>STUDIO</small></span></div>
        <span className="studio-home-author"><i aria-hidden="true" /> {authorName}</span>
      </header>
      <section className="studio-home-hero">
        <div className="studio-home-copy">
          <span className="studio-home-eyebrow">YOUR AUTHOR WORKSPACE</span>
          <h1>Every book begins<br /><em>with a first page.</em></h1>
          <p>Shape your ideas into a manuscript. Start fresh or pick up where you left off.</p>
          <div className="studio-home-actions">
            <button className="studio-home-primary" type="button" onClick={() => setCreating(true)} disabled={!isWorkspaceReady}>
              <span className="studio-home-plus" aria-hidden="true">＋</span><span>Create new book</span><span className="studio-home-arrow" aria-hidden="true">↗</span>
            </button>
            {currentProject && <button className="studio-home-secondary" type="button" onClick={() => void openBook(currentProject)} disabled={Boolean(openingBookId)}>Continue writing <span aria-hidden="true">→</span></button>}
          </div>
          {!isWorkspaceReady && <small className="studio-home-loading">Preparing your secure workspace…</small>}
        </div>
        <div className="studio-home-art" aria-hidden="true"><div className="studio-home-orbit orbit-one" /><div className="studio-home-orbit orbit-two" /><div className="studio-home-book"><span /><span /><span /></div><div className="studio-home-spark">✦</div></div>
      </section>
      <section className="studio-home-projects" aria-labelledby="studio-projects-heading">
        <div className="studio-home-section-heading"><div><span className="studio-home-eyebrow">YOUR WORKSPACE</span><h2 id="studio-projects-heading">Recent books</h2></div><span>{projects.length} {projects.length === 1 ? 'project' : 'projects'}</span></div>
        {openError && <p className="studio-create-error studio-home-open-error" role="alert">{openError}</p>}
        {isLoading ? <div className="studio-home-project-empty">Loading your manuscripts…</div> : projects.length ? <div className="studio-home-project-grid">{projects.map((project) => (
          <button className="studio-home-project" key={`${project.storage}-${project.id}`} type="button" onClick={() => void openBook(project)} disabled={Boolean(openingBookId)}>
            <span className="studio-project-icon" aria-hidden="true">▤</span><span className="studio-project-info"><strong>{project.title}</strong><small>{project.author || authorName}</small><small>Updated {formatUpdatedAt(project.updatedAt)}</small></span><span className="studio-project-open" aria-hidden="true">→</span>
          </button>
        ))}</div> : <div className="studio-home-project-empty">Your next book starts with a blank page.</div>}
      </section>
      {creating && <CreateBookDialog authorName={authorName} onClose={() => setCreating(false)} onCreate={onCreateBook} />}
    </main>
  );
}
