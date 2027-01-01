import { useEffect, useMemo, useState } from 'react';
import type { Chapter } from '../types/studio';
import { runAccessibilityChecks, type AccessibilityCheckResult } from '../lib/accessibilityChecks';
import { runStyleChecks, type StyleCheckResult } from '../lib/styleChecks';

interface StyleChecksPanelProps {
  chapter: Chapter;
  chapters: Chapter[];
  bookTitle: string;
  bookAuthor: string;
  language: string;
  onSelectChapter: (chapterId: string) => void;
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

function emptyAccessibilityResult(): AccessibilityCheckResult {
  return { issueCount: 0, imagesChecked: 0, headingsChecked: 0, issues: [] };
}

function accessibilityIcon(kind: string) {
  if (kind === 'image-alt') return '▧';
  if (kind === 'heading-hierarchy' || kind === 'heading-count') return 'H';
  if (kind === 'metadata') return 'M';
  if (kind === 'table') return '▦';
  return '•';
}

export function StyleChecksPanel({ chapter, chapters, bookTitle, bookAuthor, language, onSelectChapter }: StyleChecksPanelProps) {
  const [checkMode, setCheckMode] = useState<'style' | 'accessibility'>('style');
  const [scope, setScope] = useState<'chapter' | 'book'>('chapter');
  const [result, setResult] = useState<StyleCheckResult>(() => runStyleChecks([chapter]));
  const [accessibilityResult, setAccessibilityResult] = useState<AccessibilityCheckResult>(() => runAccessibilityChecks([chapter], { title: bookTitle, author: bookAuthor, language }));
  const [isChecking, setIsChecking] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [styleFlagsCleared, setStyleFlagsCleared] = useState(false);
  const [accessibilityFlagsCleared, setAccessibilityFlagsCleared] = useState(false);
  const documents = useMemo(() => scope === 'chapter' ? [chapter] : chapters, [chapter, chapters, scope]);
  const metadata = useMemo(() => ({ title: bookTitle, author: bookAuthor, language }), [bookAuthor, bookTitle, language]);

  useEffect(() => {
    setIsChecking(true);
    const timer = window.setTimeout(() => {
      setResult(documents.length ? runStyleChecks(documents) : emptyResult());
      setAccessibilityResult(runAccessibilityChecks(documents, metadata));
      setStyleFlagsCleared(false);
      setAccessibilityFlagsCleared(false);
      setIsChecking(false);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [documents, metadata, refreshKey]);

  const clearFlags = () => {
    setStyleFlagsCleared(true);
    setAccessibilityFlagsCleared(true);
  };
  const hasVisibleFlags = (result.flags.length > 0 && !styleFlagsCleared)
    || (accessibilityResult.issueCount > 0 && !accessibilityFlagsCleared);

  return (
    <section className="style-checks-panel" aria-label="Style and accessibility checks">
      <div className="style-checks-heading">
        <div><span className="studio-overline">Manuscript analysis</span><strong>Checks</strong></div>
        <div className="style-checks-heading-actions"><button className="style-checks-clear" disabled={!hasVisibleFlags} onClick={clearFlags} type="button" title="Hide all current check flags until checks refresh">Clear flags</button><button className="style-checks-refresh" disabled={isChecking} onClick={() => setRefreshKey((key) => key + 1)} type="button">{isChecking ? 'Checking…' : 'Refresh'}</button></div>
      </div>
      <div className="style-checks-mode" role="tablist" aria-label="Check type">
        <button className={checkMode === 'style' ? 'active' : ''} onClick={() => setCheckMode('style')} type="button">Style</button>
        <button className={checkMode === 'accessibility' ? 'active' : ''} onClick={() => setCheckMode('accessibility')} type="button">Accessibility <span>{accessibilityFlagsCleared ? '✓' : accessibilityResult.issueCount || '✓'}</span></button>
      </div>
      <div className="style-checks-scope" role="group" aria-label="Checks scope">
        <button className={scope === 'chapter' ? 'active' : ''} onClick={() => setScope('chapter')} type="button">This chapter</button>
        <button className={scope === 'book' ? 'active' : ''} onClick={() => setScope('book')} type="button">Whole book</button>
      </div>
      {checkMode === 'style' ? (
        <>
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
            <div className="style-checks-section-heading"><strong>Review flags</strong><span>{styleFlagsCleared ? 0 : result.flags.length}</span></div>
            {styleFlagsCleared ? <p className="style-checks-empty">Flags cleared from this view. Refresh checks to show current findings.</p> : result.flags.length ? (
              <ul className="style-checks-flags">{result.flags.map((flag, index) => <li className={`style-flag ${flag.kind}`} key={`${flag.kind}-${index}`}><span>{flag.kind === 'repetition' ? '↻' : flag.kind === 'sentence' ? '¶' : flag.kind === 'passive' ? '◇' : '·'}</span><div><strong>{flag.message}</strong>{flag.detail && <small>{flag.detail}</small>}</div></li>)}</ul>
            ) : <p className="style-checks-empty">No style flags for this scope.</p>}
          </div>
          <p className="style-checks-disclaimer">These are lightweight writing hints, not strict rules. Review each suggestion in context.</p>
        </>
      ) : (
        <>
          <div className={`accessibility-status ${accessibilityFlagsCleared ? 'cleared' : accessibilityResult.issueCount ? 'has-issues' : 'all-clear'}`} role="status">
            <strong>{accessibilityFlagsCleared ? 'Flags cleared' : accessibilityResult.issueCount ? `${accessibilityResult.issueCount} issue${accessibilityResult.issueCount === 1 ? '' : 's'}` : 'All clear'}</strong>
            <small>{accessibilityResult.imagesChecked} images · {accessibilityResult.headingsChecked} headings · EPUB metadata checked</small>
          </div>
          {accessibilityFlagsCleared ? <p className="style-checks-empty">Flags cleared from this view. Refresh checks to show current findings.</p> : accessibilityResult.issues.length ? (
            <ul className="style-checks-flags accessibility-issues">
              {accessibilityResult.issues.map((issue, index) => (
                <li className={`style-flag accessibility-flag ${issue.kind}`} key={`${issue.kind}-${issue.chapterId ?? 'book'}-${issue.imageIndex ?? index}`}>
                  <span>{accessibilityIcon(issue.kind)}</span>
                  <div>
                    <strong>{issue.message}</strong>
                    {scope === 'book' && issue.chapterTitle && <small>{issue.chapterTitle}</small>}
                    {issue.detail && <small>{issue.detail}</small>}
                    {issue.chapterId && issue.chapterId !== chapter.id
                      ? <button className="accessibility-jump" onClick={() => onSelectChapter(issue.chapterId as string)} type="button">Jump to chapter</button>
                      : issue.kind === 'image-alt' || issue.kind === 'figure-caption'
                        ? <small className="accessibility-edit-cue">Edit figure details in the editor.</small>
                        : null}
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="style-checks-empty">No accessibility issues found for this scope.</p>}
          <p className="style-checks-disclaimer">Accessibility hints are non-blocking. Confirm the final reading order and export in your target reader.</p>
        </>
      )}
    </section>
  );
}
