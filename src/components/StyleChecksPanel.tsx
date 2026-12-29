import { useEffect, useMemo, useState } from 'react';
import type { Chapter } from '../types/studio';
import { runStyleChecks, type StyleCheckResult } from '../lib/styleChecks';

interface StyleChecksPanelProps {
  chapter: Chapter;
  chapters: Chapter[];
}

function emptyResult(): StyleCheckResult {
  return {
    wordCount: 0,
    readingTimeMinutes: 1,
    sentenceCount: 0,
    averageSentenceLength: 0,
    dialogueRatio: 0,
    longSentenceCount: 0,
    passiveVoiceCount: 0,
    adverbCount: 0,
    topWords: [],
    flags: [],
  };
}

export function StyleChecksPanel({ chapter, chapters }: StyleChecksPanelProps) {
  const [scope, setScope] = useState<'chapter' | 'book'>('chapter');
  const [result, setResult] = useState<StyleCheckResult>(() => runStyleChecks([chapter]));
  const [isChecking, setIsChecking] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const documents = useMemo(() => scope === 'chapter' ? [chapter] : chapters, [chapter, chapters, scope]);

  useEffect(() => {
    setIsChecking(true);
    const timer = window.setTimeout(() => {
      setResult(documents.length ? runStyleChecks(documents) : emptyResult());
      setIsChecking(false);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [documents, refreshKey]);

  return (
    <section className="style-checks-panel" aria-label="Style and continuity checks">
      <div className="style-checks-heading">
        <div><span className="studio-overline">Manuscript analysis</span><strong>Style &amp; continuity</strong></div>
        <button className="style-checks-refresh" disabled={isChecking} onClick={() => setRefreshKey((key) => key + 1)} type="button">{isChecking ? 'Checking…' : 'Refresh'}</button>
      </div>
      <div className="style-checks-scope" role="group" aria-label="Checks scope">
        <button className={scope === 'chapter' ? 'active' : ''} onClick={() => setScope('chapter')} type="button">This chapter</button>
        <button className={scope === 'book' ? 'active' : ''} onClick={() => setScope('book')} type="button">Whole book</button>
      </div>
      <div className="style-checks-summary">
        <article><strong>{result.wordCount.toLocaleString()}</strong><span>Words</span></article>
        <article><strong>{result.readingTimeMinutes} min</strong><span>Reading time</span></article>
        <article><strong>{result.averageSentenceLength}</strong><span>Avg words / sentence</span></article>
        <article><strong>{result.dialogueRatio}%</strong><span>Dialogue</span></article>
      </div>
      <div className="style-checks-section">
        <div className="style-checks-section-heading"><strong>Repeated meaningful words</strong><span>Top {result.topWords.length}</span></div>
        {result.topWords.length ? (
          <div className="style-word-frequency">{result.topWords.map((entry) => <span key={entry.word}><b>{entry.word}</b><small>{entry.count}×</small></span>)}</div>
        ) : <p className="style-checks-empty">No repeated meaningful words detected.</p>}
      </div>
      <div className="style-checks-section">
        <div className="style-checks-section-heading"><strong>Review flags</strong><span>{result.flags.length}</span></div>
        {result.flags.length ? (
          <ul className="style-checks-flags">{result.flags.map((flag, index) => <li className={`style-flag ${flag.kind}`} key={`${flag.kind}-${index}`}><span>{flag.kind === 'repetition' ? '↻' : flag.kind === 'sentence' ? '¶' : flag.kind === 'passive' ? '◇' : '·'}</span><div><strong>{flag.message}</strong>{flag.detail && <small>{flag.detail}</small>}</div></li>)}</ul>
        ) : <p className="style-checks-empty">No style flags for this scope.</p>}
      </div>
      <p className="style-checks-disclaimer">These are lightweight writing hints, not strict rules. Review each suggestion in context.</p>
    </section>
  );
}
