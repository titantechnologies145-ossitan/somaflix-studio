import type { StudioMode } from '../types/studio';
import type { SaveStatus } from '../lib/studioPersistence';

interface TopBarProps {
  bookTitle: string;
  chapterTitle: string;
  wordCount: number;
  mode: StudioMode;
  onModeChange: (mode: StudioMode) => void;
  saveStatus: SaveStatus;
  isExporting: boolean;
  exportError: string | null;
  onExport: () => void;
  storageMode: 'local' | 'cloud';
}

export function TopBar({ bookTitle, chapterTitle, wordCount, mode, onModeChange, saveStatus, isExporting, exportError, onExport, storageMode }: TopBarProps) {
  const statusLabel = storageMode === 'cloud'
    ? saveStatus === 'saving' ? 'Saving...' : saveStatus === 'error' ? 'Could not save to cloud' : 'Saved to cloud'
    : saveStatus === 'saving' ? 'Saving...' : saveStatus === 'error' ? 'Could not save locally' : 'Saved locally';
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
        <span className={`studio-save-status ${saveStatus}`} aria-live="polite"><i /> {statusLabel}</span>
      </div>
      <div className="studio-mode-toggle" role="group" aria-label="Workspace mode">
        <button className={mode === 'editor' ? 'active' : ''} onClick={() => onModeChange('editor')} type="button">Editor</button>
        <button className={mode === 'preview' ? 'active' : ''} onClick={() => onModeChange('preview')} type="button">Preview</button>
      </div>
      <button className="studio-export-button" disabled={isExporting} onClick={onExport} type="button">{isExporting ? 'Building EPUB…' : 'Export EPUB 3'}</button>
      {exportError && <span className="studio-export-error" role="alert">{exportError}</span>}
      <button className="studio-avatar" type="button" aria-label="Open account menu">A</button>
    </header>
  );
}
