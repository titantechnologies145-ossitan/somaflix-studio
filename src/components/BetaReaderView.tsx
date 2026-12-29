import { useEffect, useMemo, useState } from 'react';
import type { Chapter } from '../types/studio';
import { mockChapters } from '../mock/studioData';
import { loadCloudBetaReaderContent, createCloudBetaFeedback, createLocalBetaFeedback, loadLocalBetaLinkByToken, loadStudioState } from '../lib/studioPersistence';
import { supabase } from '../lib/supabase';
import { renderNode } from '../export/manuscript';

interface ReaderBook {
  link: { id: string; bookId: string; token: string; label: string; chapterScope: 'all' | 'selected'; chapterIds: string[] };
  title: string;
  author: string;
  language: string;
  chapters: Chapter[];
}

function localReaderBook(token: string): ReaderBook | null {
  const link = loadLocalBetaLinkByToken(token);
  if (!link) return null;
  const state = loadStudioState({ bookTitle: 'The Art of Beginning', chapters: mockChapters, activeChapterId: mockChapters[0]?.id ?? '', publishMetadata: { subtitle: '', blurb: '', isbnEbook: '', isbnPrint: '', publisher: 'SomaFlix', publicationDate: '', language: 'en', bisacCategories: [], keywords: [], coverVariation: 'default', readerSlug: 'the-art-of-beginning' } });
  const selected = new Set(link.chapterIds);
  return {
    link,
    title: state.bookTitle,
    author: 'SomaFlix author',
    language: state.publishMetadata?.language ?? 'en',
    chapters: state.chapters.filter((chapter) => link.chapterScope === 'all' || selected.has(chapter.id)),
  };
}

const REACTIONS = ['❤️', '👏', '💡', '😮', '🤔'];

export function BetaReaderView({ token }: { token: string }) {
  const [book, setBook] = useState<ReaderBook | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [light, setLight] = useState(false);
  const [readerName, setReaderName] = useState('');
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [reactions, setReactions] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState<Record<string, boolean>>({});
  const [busyChapter, setBusyChapter] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const cloud = supabase ? await loadCloudBetaReaderContent(token) : null;
        const local = cloud ?? localReaderBook(token);
        if (!local) throw new Error('This beta link is invalid, inactive, or expired.');
        if (!cancelled) setBook(local);
      } catch (cause) {
        const local = localReaderBook(token);
        if (!cancelled) {
          if (local) setBook(local);
          else setError(cause instanceof Error ? cause.message : 'This beta link is unavailable.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [token]);

  const submit = async (chapter: Chapter) => {
    const rating = ratings[chapter.id] ?? 0;
    if (!rating || !book) return;
    setBusyChapter(chapter.id);
    try {
      const input = { betaLinkId: book.link.id, betaToken: book.link.token, bookId: book.link.bookId, chapterId: chapter.id, readerName, rating, reaction: reactions[chapter.id] ?? '', note: notes[chapter.id] ?? '' };
      if (supabase) await createCloudBetaFeedback(input);
      else createLocalBetaFeedback(input);
      setSubmitted((current) => ({ ...current, [chapter.id]: true }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not send feedback.');
    } finally {
      setBusyChapter(null);
    }
  };

  const chapterCount = useMemo(() => book?.chapters.length ?? 0, [book]);

  if (loading) return <main className="beta-reader-shell"><p className="beta-reader-loading">Opening beta preview…</p></main>;
  if (!book) return <main className="beta-reader-shell"><section className="beta-reader-error"><strong>Beta preview unavailable</strong><p>{error ?? 'This link is no longer active.'}</p></section></main>;

  return (
    <main className={`beta-reader-shell ${light ? 'beta-reader-light' : ''}`}>
      <header className="beta-reader-header"><div><span className="studio-overline">SomaFlix beta preview</span><h1>{book.title}</h1><p>{book.author}{book.link.label ? ` · ${book.link.label}` : ''}</p></div><button className="beta-reader-theme" onClick={() => setLight((current) => !current)} type="button">{light ? 'Dark mode' : 'Light mode'}</button></header>
      <div className="beta-reader-progress">{chapterCount} {chapterCount === 1 ? 'chapter' : 'chapters'} shared · Read-only preview</div>
      <div className="beta-reader-content">
        {book.chapters.map((chapter) => <article className="beta-reader-chapter" key={chapter.id}>
          <div className="beta-reader-chapter-heading"><span className="studio-overline">{chapter.section.replace('-', ' ')}</span><h2>{chapter.title}</h2></div>
          <div className="beta-reader-prose" dangerouslySetInnerHTML={{ __html: renderNode(chapter.content, { edition: 'ebook' }) }} />
          <section className="beta-reader-feedback" aria-label={`Feedback for ${chapter.title}`}>
            <div className="beta-reader-feedback-heading"><strong>How did this chapter feel?</strong>{submitted[chapter.id] && <span>Thanks for your feedback</span>}</div>
            <div className="beta-reader-stars" role="group" aria-label="Rate this chapter">{[1, 2, 3, 4, 5].map((value) => <button className={value <= (ratings[chapter.id] ?? 0) ? 'active' : ''} key={value} onClick={() => setRatings((current) => ({ ...current, [chapter.id]: value }))} type="button" aria-label={`${value} star${value === 1 ? '' : 's'}`}>★</button>)}</div>
            <div className="beta-reader-reactions" role="group" aria-label="Choose a reaction">{REACTIONS.map((reaction) => <button className={reactions[chapter.id] === reaction ? 'active' : ''} key={reaction} onClick={() => setReactions((current) => ({ ...current, [chapter.id]: reaction }))} type="button">{reaction}</button>)}</div>
            <input className="beta-reader-name" value={readerName} onChange={(event) => setReaderName(event.currentTarget.value)} placeholder="Your name (optional)" aria-label="Your name" />
            <textarea value={notes[chapter.id] ?? ''} onChange={(event) => {
              const note = event.currentTarget.value;
              setNotes((current) => ({ ...current, [chapter.id]: note }));
            }} placeholder="A short note for the author (optional)" rows={3} aria-label="Feedback note" />
            <button className="beta-reader-submit" disabled={!ratings[chapter.id] || busyChapter === chapter.id || submitted[chapter.id]} onClick={() => void submit(chapter)} type="button">{busyChapter === chapter.id ? 'Sending…' : submitted[chapter.id] ? 'Feedback sent' : 'Send feedback'}</button>
          </section>
        </article>)}
      </div>
      <footer className="beta-reader-footer">Powered by SomaFlix · Your feedback helps authors improve their work.</footer>
    </main>
  );
}
