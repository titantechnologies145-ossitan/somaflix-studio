import { useEffect, useMemo, useRef, useState } from 'react';
import type { BetaFeedback, BetaLink, Chapter, PublishMetadata } from '../types/studio';
import type { BetaLinkInput } from '../lib/studioPersistence';
import { BetaLinksPanel } from './BetaLinksPanel';

interface PublishMetadataPanelProps {
  bookTitle: string;
  author: string;
  metadata: PublishMetadata;
  onChange: (metadata: PublishMetadata) => void;
  chapters: Chapter[];
  betaLinks: BetaLink[];
  betaFeedback: BetaFeedback[];
  onCreateBetaLink: (input: BetaLinkInput) => Promise<void>;
  onDeactivateBetaLink: (link: BetaLink) => Promise<void>;
  onDeleteBetaLink: (link: BetaLink) => Promise<void>;
}

function toSlug(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'untitled-book';
}

function slugInput(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function splitTags(value: string) {
  return value.split(',').map((tag) => tag.trim()).filter(Boolean);
}

export function PublishMetadataPanel({ bookTitle, author, metadata, onChange, chapters, betaLinks, betaFeedback, onCreateBetaLink, onDeactivateBetaLink, onDeleteBetaLink }: PublishMetadataPanelProps) {
  const [draft, setDraft] = useState(metadata);
  const [copied, setCopied] = useState(false);
  const lastExternal = useRef(JSON.stringify(metadata));

  useEffect(() => {
    const serialized = JSON.stringify(metadata);
    if (serialized !== JSON.stringify(draft)) {
      setDraft(metadata);
    }
    lastExternal.current = serialized;
  // The parent is the source of truth when a cloud/local hydrate completes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metadata]);

  useEffect(() => {
    const serialized = JSON.stringify(draft);
    if (serialized === lastExternal.current) return undefined;
    const timer = window.setTimeout(() => {
      lastExternal.current = serialized;
      onChange(draft);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [draft, onChange]);

  const readerLink = useMemo(() => `https://somaflix.co.ke/books/${toSlug(draft.readerSlug || bookTitle)}`, [bookTitle, draft.readerSlug]);
  const readiness = [
    { label: 'Title', complete: Boolean(bookTitle.trim()) },
    { label: 'Author', complete: Boolean(author.trim()) },
    { label: 'Blurb', complete: Boolean(draft.blurb.trim()) },
    { label: 'Language', complete: Boolean(draft.language.trim()) },
    { label: 'Reader slug', complete: Boolean(draft.readerSlug.trim()) },
  ];
  const completeCount = readiness.filter((item) => item.complete).length;

  const update = <K extends keyof PublishMetadata>(key: K, value: PublishMetadata[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const copyLink = async () => {
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(readerLink);
      else {
        const input = document.createElement('input');
        input.value = readerLink;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        input.remove();
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section className="publish-panel" aria-label="Publish and share metadata">
      <div className="publish-heading">
        <div><span className="studio-overline">Publishing</span><strong>Publish &amp; share</strong></div>
        <span className={`publish-readiness-badge ${completeCount === readiness.length ? 'ready' : ''}`}>{completeCount}/{readiness.length}</span>
      </div>
      <p className="publish-help">Prepare the details readers see on your SomaFlix book page.</p>
      <div className="publish-form">
        <label className="publish-field">Subtitle<input value={draft.subtitle} onChange={(event) => update('subtitle', event.currentTarget.value)} placeholder="Optional subtitle" /></label>
        <label className="publish-field">Blurb<textarea value={draft.blurb} onChange={(event) => update('blurb', event.currentTarget.value)} placeholder="A short description for readers" rows={4} /></label>
        <div className="publish-field-grid">
          <label className="publish-field">Publisher<input value={draft.publisher} onChange={(event) => update('publisher', event.currentTarget.value)} /></label>
          <label className="publish-field">Publication date<input type="date" value={draft.publicationDate} onChange={(event) => update('publicationDate', event.currentTarget.value)} /></label>
        </div>
        <div className="publish-field-grid">
          <label className="publish-field">Language<input value={draft.language} onChange={(event) => update('language', event.currentTarget.value)} placeholder="en" /></label>
          <label className="publish-field">Cover style<select value={draft.coverVariation} onChange={(event) => update('coverVariation', event.currentTarget.value as PublishMetadata['coverVariation'])}><option value="default">Default</option><option value="minimal">Minimal</option><option value="serif">Serif</option></select></label>
        </div>
        <div className="publish-field-grid">
          <label className="publish-field">Custom cover label<input value={draft.coverLabel ?? ''} onChange={(event) => update('coverLabel', event.currentTarget.value)} placeholder="Optional" /></label>
          <label className="publish-field">Cover image URL<input value={draft.coverUrl ?? ''} onChange={(event) => update('coverUrl', event.currentTarget.value)} placeholder="Optional" /></label>
        </div>
        <div className="publish-field-grid">
          <label className="publish-field">E-book ISBN<input value={draft.isbnEbook} onChange={(event) => update('isbnEbook', event.currentTarget.value)} placeholder="Optional" /></label>
          <label className="publish-field">Print ISBN<input value={draft.isbnPrint} onChange={(event) => update('isbnPrint', event.currentTarget.value)} placeholder="Optional" /></label>
        </div>
        <label className="publish-field">BISAC categories<input value={draft.bisacCategories.join(', ')} onChange={(event) => update('bisacCategories', splitTags(event.currentTarget.value))} placeholder="Fiction, Education" /></label>
        <label className="publish-field">Keywords<input value={draft.keywords.join(', ')} onChange={(event) => update('keywords', splitTags(event.currentTarget.value))} placeholder="story, learning, ..." /></label>
        <label className="publish-field">Reader slug<input value={draft.readerSlug} onChange={(event) => update('readerSlug', slugInput(event.currentTarget.value))} placeholder="my-book" /></label>
      </div>
      <div className="publish-link-card">
        <span className="studio-overline">Shareable reader link</span>
        <code>{readerLink}</code>
        <button type="button" onClick={() => void copyLink()}>{copied ? 'Copied' : 'Copy link'}</button>
      </div>
      <div className="publish-readiness">
        <div className="publish-readiness-heading"><strong>Readiness</strong><span>{completeCount === readiness.length ? 'Ready to publish' : 'Complete the required details'}</span></div>
        {readiness.map((item) => <div className="publish-check" key={item.label}><span className={item.complete ? 'complete' : ''}>{item.complete ? '✓' : '○'}</span>{item.label}</div>)}
        <div className="publish-check optional"><span>○</span>Cover art and ISBNs are optional metadata</div>
      </div>
      <BetaLinksPanel chapters={chapters} links={betaLinks} feedback={betaFeedback} onCreate={onCreateBetaLink} onDeactivate={onDeactivateBetaLink} onDelete={onDeleteBetaLink} />
    </section>
  );
}
