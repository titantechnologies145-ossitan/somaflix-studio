import { useState } from 'react';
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
  exportLabel: string | null;
  exportError: string | null;
  syncState: 'local' | 'offline' | 'syncing' | 'synced' | 'conflict';
  onExportEpub: () => void;
  onExportDocx: () => void;
  onPrintPdf: () => void;
  storageMode: 'local' | 'cloud';
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  onToggleBinder: () => void;
  onToggleInspector: () => void;
  onFocusMode: () => void;
}

export function TopBar({ bookTitle, chapterTitle, wordCount, mode, onModeChange, saveStatus, isExporting, exportLabel, exportError, onExportEpub, onExportDocx, onPrintPdf, storageMode, syncState, leftCollapsed, rightCollapsed, onToggleBinder, onToggleInspector, onFocusMode }: TopBarProps) {
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const statusLabel = storageMode === 'cloud'
    ? syncState === 'offline' ? 'Offline — cached locally' : syncState === 'syncing' ? 'Syncing queued changes...' : syncState === 'conflict' ? 'Conflict — review needed' : 'Synced to cloud'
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
        <span className={`studio-save-status ${saveStatus} ${syncState}`} aria-live="polite"><i /> {statusLabel}</span>
      </div>
      <div className="studio-layout-controls" role="group" aria-label="Workspace layout">
        <button className={!leftCollapsed ? 'active' : ''} type="button" aria-label="Toggle chapter binder" aria-pressed={!leftCollapsed} aria-keyshortcuts="Control+Alt+B Meta+Alt+B" title="Toggle binder · Ctrl/⌘+Alt+B" onClick={onToggleBinder}><span aria-hidden="true">▤</span><small>Binder</small></button>
        <button className={!rightCollapsed ? 'active' : ''} type="button" aria-label="Toggle inspector" aria-pressed={!rightCollapsed} aria-keyshortcuts="Control+Alt+I Meta+Alt+I" title="Toggle inspector · Ctrl/⌘+Alt+I" onClick={onToggleInspector}><span aria-hidden="true">▣</span><small>Inspector</small></button>
        <button className={leftCollapsed && rightCollapsed ? 'active' : ''} type="button" aria-label="Focus mode: collapse both sidebars" aria-pressed={leftCollapsed && rightCollapsed} aria-keyshortcuts="Control+Alt+F Meta+Alt+F" title="Focus mode · Ctrl/⌘+Alt+F" onClick={onFocusMode}><span aria-hidden="true">⛶</span><small>Focus</small></button>
      </div>
      <div className="studio-mode-toggle" role="group" aria-label="Workspace mode">
        <button className={mode === 'editor' ? 'active' : ''} onClick={() => onModeChange('editor')} type="button">Editor</button>
        <button className={mode === 'preview' ? 'active' : ''} onClick={() => onModeChange('preview')} type="button">Preview</button>
      </div>
      <div className="studio-export-menu">
        <button className="studio-export-button" disabled={isExporting} onClick={() => setExportMenuOpen((open) => !open)} type="button" aria-expanded={exportMenuOpen} aria-haspopup="menu" aria-busy={isExporting} aria-live="polite">{exportLabel ?? 'Export'} <span aria-hidden="true">⌄</span></button>
        {exportMenuOpen && !isExporting && (
          <div className="studio-export-dropdown" role="menu">
            <button onClick={() => { setExportMenuOpen(false); onExportEpub(); }} type="button" role="menuitem">Export EPUB 3 <small>Reflowable e-book</small></button>
            <button onClick={() => { setExportMenuOpen(false); onExportDocx(); }} type="button" role="menuitem">Export DOCX <small>Editable manuscript</small></button>
            <button onClick={() => { setExportMenuOpen(false); onPrintPdf(); }} type="button" role="menuitem">Print / Save PDF <small>Open print preview</small></button>
          </div>
        )}
      </div>
      {exportError && <span className="studio-export-error" role="alert">{exportError}</span>}
      <button className="studio-avatar" type="button" aria-label="Open account menu">A</button>
    </header>
  );
}
