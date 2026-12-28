import type { StudioMode } from '../types/studio';

interface TopBarProps {
  bookTitle: string;
  chapterTitle: string;
  wordCount: number;
  mode: StudioMode;
  onModeChange: (mode: StudioMode) => void;
}

export function TopBar({ bookTitle, chapterTitle, wordCount, mode, onModeChange }: TopBarProps) {
  return (
    <header className="studio-topbar">
      <div className="studio-brand-lockup">
        <span className="studio-logo-mark">S</span>
        <span className="studio-brand-name">Soma<span>Flix</span> <small>STUDIO</small></span>
      </div>
      <div className="studio-book-context">
        <strong>{bookTitle}</strong>
        <span>›</span>
        <span>{chapterTitle}</span>
      </div>
      <div className="studio-topbar-spacer" />
      <div className="studio-topbar-meta">
        <span className="studio-word-count"><b>{wordCount.toLocaleString()}</b> words</span>
        <span className="studio-save-status"><i /> Saved locally</span>
      </div>
      <div className="studio-mode-toggle" role="group" aria-label="Workspace mode">
        <button className={mode === 'editor' ? 'active' : ''} onClick={() => onModeChange('editor')} type="button">Editor</button>
        <button className={mode === 'preview' ? 'active' : ''} onClick={() => onModeChange('preview')} type="button">Preview</button>
      </div>
      <button className="studio-avatar" type="button" aria-label="Open account menu">A</button>
    </header>
  );
}
