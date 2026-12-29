import { useMemo, useState } from 'react';
import type { BetaChapterScope, BetaFeedback, BetaLink, Chapter } from '../types/studio';
import type { BetaLinkInput } from '../lib/studioPersistence';

interface BetaLinksPanelProps {
  chapters: Chapter[];
  links: BetaLink[];
  feedback: BetaFeedback[];
  onCreate: (input: BetaLinkInput) => Promise<void>;
  onDeactivate: (link: BetaLink) => Promise<void>;
  onDelete: (link: BetaLink) => Promise<void>;
}

function linkUrl(link: BetaLink) {
  return `${window.location.origin}${window.location.pathname}?beta=${encodeURIComponent(link.token)}`;
}

function stars(rating: number) {
  return `${'★'.repeat(Math.max(0, Math.min(5, Math.round(rating))))}${'☆'.repeat(Math.max(0, 5 - Math.round(rating)))}`;
}

export function BetaLinksPanel({ chapters, links, feedback, onCreate, onDeactivate, onDelete }: BetaLinksPanelProps) {
  const [label, setLabel] = useState('Early reader round');
  const [expiresOn, setExpiresOn] = useState('');
  const [scope, setScope] = useState<BetaChapterScope>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const feedbackByChapter = useMemo(() => {
    const groups = new Map<string, BetaFeedback[]>();
    feedback.forEach((item) => groups.set(item.chapterId, [...(groups.get(item.chapterId) ?? []), item]));
    return groups;
  }, [feedback]);

  const toggleChapter = (chapterId: string) => {
    setSelectedIds((current) => current.includes(chapterId) ? current.filter((id) => id !== chapterId) : [...current, chapterId]);
  };

  const createLink = async () => {
    if (scope === 'selected' && !selectedIds.length) {
      setError('Select at least one chapter for a selected link.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onCreate({ label, chapterScope: scope, chapterIds: selectedIds, expiresAt: expiresOn ? new Date(`${expiresOn}T23:59:59`).toISOString() : null });
      setLabel('Early reader round');
      setExpiresOn('');
      setSelectedIds([]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create this beta link.');
    } finally {
      setBusy(false);
    }
  };

  const copy = async (link: BetaLink) => {
    try {
      const value = linkUrl(link);
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(value);
      else {
        const input = document.createElement('input');
        input.value = value;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        input.remove();
      }
      setCopiedId(link.id);
      window.setTimeout(() => setCopiedId((current) => current === link.id ? null : current), 1500);
    } catch {
      setError('Could not copy the beta link.');
    }
  };

  const deactivate = async (link: BetaLink) => {
    setError(null);
    try { await onDeactivate(link); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not deactivate this link.'); }
  };

  const remove = async (link: BetaLink) => {
    setError(null);
    try { await onDelete(link); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not delete this link.'); }
  };

  return (
    <section className="beta-panel" aria-label="Beta reader feedback">
      <div className="publish-heading"><div><span className="studio-overline">Reader feedback</span><strong>Beta links</strong></div><span className="publish-readiness-badge ready">{feedback.length}</span></div>
      <p className="publish-help">Share a read-only preview and collect focused reactions before publishing.</p>
      <div className="beta-create-card">
        <label className="publish-field">Link label<input value={label} onChange={(event) => setLabel(event.currentTarget.value)} placeholder="Early reader round" /></label>
        <div className="publish-field-grid"><label className="publish-field">Expires on<input type="date" min={new Date().toISOString().slice(0, 10)} value={expiresOn} onChange={(event) => setExpiresOn(event.currentTarget.value)} /></label><label className="publish-field">Chapter scope<select value={scope} onChange={(event) => setScope(event.currentTarget.value as BetaChapterScope)}><option value="all">All chapters</option><option value="selected">Selected chapters</option></select></label></div>
        {scope === 'selected' && <div className="beta-chapter-picker">{chapters.map((chapter) => <label key={chapter.id}><input type="checkbox" checked={selectedIds.includes(chapter.id)} onChange={() => toggleChapter(chapter.id)} />{chapter.title}</label>)}</div>}
        <button className="beta-primary-button" disabled={busy} onClick={() => void createLink()} type="button">{busy ? 'Creating...' : 'Create beta link'}</button>
        {error && <p className="comment-error" role="alert">{error}</p>}
      </div>
      <div className="beta-section-heading"><strong>Shared links</strong><span>{links.length}</span></div>
      {links.length ? links.map((link) => {
        const expired = Boolean(link.expiresAt && new Date(link.expiresAt).getTime() <= Date.now());
        return <article className={`beta-link-row ${!link.active || expired ? 'inactive' : ''}`} key={link.id}>
          <div><strong>{link.label}</strong><small>{link.chapterScope === 'all' ? 'All chapters' : `${link.chapterIds.length} selected`} · {link.expiresAt ? `Ends ${new Date(link.expiresAt).toLocaleDateString()}` : 'No expiry'}</small><code>{linkUrl(link)}</code></div>
          <div className="beta-link-actions"><span>{!link.active ? 'Inactive' : expired ? 'Expired' : 'Active'}</span><button type="button" onClick={() => void copy(link)}>{copiedId === link.id ? 'Copied' : 'Copy'}</button>{link.active && !expired && <button type="button" onClick={() => void deactivate(link)}>Deactivate</button>}<button type="button" onClick={() => void remove(link)}>Delete</button></div>
        </article>;
      }) : <p className="empty-comments">No beta links yet.</p>}
      <div className="beta-section-heading"><strong>Incoming feedback</strong><span>{feedback.length}</span></div>
      {chapters.map((chapter) => {
        const items = feedbackByChapter.get(chapter.id) ?? [];
        if (!items.length) return null;
        const average = items.reduce((sum, item) => sum + item.rating, 0) / items.length;
        return <article className="beta-feedback-group" key={chapter.id}><div className="beta-feedback-heading"><strong>{chapter.title}</strong><span>{stars(average)} {average.toFixed(1)}</span></div>{items.slice(0, 5).map((item) => <div className="beta-feedback-item" key={item.id}><div><strong>{item.readerName}</strong><small>{stars(item.rating)} {item.reaction && `· ${item.reaction}`} · {new Date(item.createdAt).toLocaleDateString()}</small></div>{item.note && <p>{item.note}</p>}{item.paragraphRef && <small>Paragraph {item.paragraphRef}</small>}</div>)}</article>;
      })}
      {!feedback.length && <p className="empty-comments">Feedback will appear here as readers respond.</p>}
    </section>
  );
}
