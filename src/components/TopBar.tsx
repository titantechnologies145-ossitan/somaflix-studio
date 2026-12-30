import { useState } from 'react';
import type { StudioMode } from '../types/studio';
import type { SaveStatus } from '../lib/studioPersistence';

interface TopBarProps {
  bookTitle: string;
  chapterTitle?: string;
  chapterBreadcrumb?: string;
  wordCount: number;
  accountName?: string;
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
  onHome?: () => void;
}

export function TopBar({ bookTitle, chapterTitle, chapterBreadcrumb, wordCount, accountName = 'Account', mode, onModeChange, saveStatus, isExporting, exportLabel, exportError, onExportEpub, onExportDocx, onPrintPdf, storageMode, syncState, leftCollapsed, rightCollapsed, onToggleInspector, onFocusMode, onHome }: TopBarProps) {
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const accountInitials = accountName.trim().split(/\s+/).map((part) => part[0] ?? '').join('').slice(0, 2).toUpperCase() || 'U';
  const chapterLabel = chapterBreadcrumb ?? chapterTitle ?? '';
  const statusLabel = storageMode === 'cloud'
    ? syncState === 'offline' ? 'Offline — cached locally' : syncState === 'syncing' ? 'Syncing queued changes...' : syncState === 'conflict' ? 'Conflict — review needed' : 'Synced to cloud'
    : saveStatus === 'saving' ? 'Saving...' : saveStatus === 'error' ? 'Could not save locally' : 'Saved locally';
  return (
    <header className="studio-topbar">
      <div className="studio-topbar-left">
        <button className="studio-brand-lockup studio-brand-home" type="button" onClick={onHome} aria-label="Go to Studio home" title="Studio home">
          <span className="studio-logo-mark" aria-hidden="true">
            <svg viewBox="0 0 28 32" fill="none">
              <path d="M22.8 3.3 8.7 9.5l8.9 5.1L5.2 21.1l-.1 7.5 14.1-6.2-8.8-5.2 12.6-6.4-.2-7.5Z" fill="currentColor" />
              <path d="m5.2 21.1 5.2-2.4 8.8 5.2-5.3 2.3-8.8-5.1Z" fill="#bd8aff" />
            </svg>
          </span>
          <span className="studio-brand-name">Soma<span>Flix</span> <small>STUDIO</small></span>
        </button>
        <span className="studio-topbar-divider" aria-hidden="true" />
        <div className="studio-topbar-context">
          <div className="studio-book-context"><strong>{bookTitle}</strong><span aria-hidden="true">›</span><span>{chapterLabel}</span></div>
          <div className="studio-topbar-meta">
            <span className={`studio-save-status ${saveStatus} ${syncState}`} aria-live="polite"><i /> {statusLabel}</span>
            <span className="studio-topbar-meta-divider" aria-hidden="true">·</span>
            <span className="studio-word-count"><b>{wordCount.toLocaleString()}</b> words</span>
          </div>
        </div>
      </div>
      <div className="studio-mode-controls" role="group" aria-label="Workspace mode and focus">
        <div className="studio-mode-toggle" role="group" aria-label="Workspace mode">
          <button className={mode === 'editor' ? 'active' : ''} onClick={() => onModeChange('editor')} type="button" aria-pressed={mode === 'editor'}><svg aria-hidden="true" viewBox="0 0 16 16"><path d="m3 11.9-.5 2.1 2.1-.5 7.7-7.7-1.6-1.6L3 11.9Z"/><path d="m9.8 5.1 1.6 1.6M2.5 14h4"/></svg> Editor</button>
          <button className={mode === 'preview' ? 'active' : ''} onClick={() => onModeChange('preview')} type="button" aria-pressed={mode === 'preview'}><svg aria-hidden="true" viewBox="0 0 16 16"><path d="M1.5 8s2.2-4 6.5-4 6.5 4 6.5 4-2.2 4-6.5 4S1.5 8 1.5 8Z"/><circle cx="8" cy="8" r="1.8"/></svg> Preview</button>
        </div>
        <button className={`studio-focus-button ${leftCollapsed && rightCollapsed ? 'active' : ''}`} type="button" aria-label="Focus mode: collapse both sidebars" aria-pressed={leftCollapsed && rightCollapsed} aria-keyshortcuts="Control+Alt+F Meta+Alt+F" title="Focus mode · Ctrl/⌘+Alt+F" onClick={onFocusMode}><svg aria-hidden="true" viewBox="0 0 16 16"><path d="M2.5 6V3.5H5M11 3.5h2.5V6M13.5 10v2.5H11M5 12.5H2.5V10"/><path d="M5.5 5.5h5v5h-5z"/></svg> Focus Mode</button>
      </div>
      <div className="studio-topbar-actions">
        <div className="studio-layout-controls" role="group" aria-label="Workspace layout">
          <button className={!rightCollapsed ? 'active' : ''} type="button" aria-label="Toggle inspector" aria-pressed={!rightCollapsed} aria-keyshortcuts="Control+Alt+I Meta+Alt+I" title="Toggle inspector · Ctrl/⌘+Alt+I" onClick={onToggleInspector}><svg aria-hidden="true" viewBox="0 0 16 16"><rect x="2.2" y="2.2" width="11.6" height="11.6" rx="1.5"/><path d="M8.5 2.5v11"/></svg></button>
        </div>
        <div className="studio-export-menu">
          <button className="studio-export-button" disabled={isExporting} onClick={() => setExportMenuOpen((open) => !open)} type="button" aria-expanded={exportMenuOpen} aria-haspopup="menu" aria-busy={isExporting} aria-live="polite">
            <svg className="studio-export-icon" aria-hidden="true" viewBox="0 0 16 16" fill="none"><path d="M8 2.25v7.1m0 0 2.65-2.65M8 9.35 5.35 6.7M3 10.75v2h10v-2" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span className="studio-export-label">{exportLabel ?? 'Export'}</span>
            {!isExporting && <span className="studio-export-caret" aria-hidden="true">⌄</span>}
          </button>
          {exportMenuOpen && !isExporting && (
            <div className="studio-export-dropdown" role="menu">
              <button onClick={() => { setExportMenuOpen(false); onExportEpub(); }} type="button" role="menuitem">Export EPUB 3 <small>Reflowable e-book</small></button>
              <button onClick={() => { setExportMenuOpen(false); onExportDocx(); }} type="button" role="menuitem">Export DOCX <small>Editable manuscript</small></button>
              <button onClick={() => { setExportMenuOpen(false); onPrintPdf(); }} type="button" role="menuitem">Print / Save PDF <small>Open print preview</small></button>
            </div>
          )}
        </div>
        <button className="studio-avatar" type="button" aria-label={`Account: ${accountName}`} title={accountName}>{accountInitials}</button>
        {exportError && <span className="studio-export-error" role="alert">{exportError}</span>}
      </div>
    </header>
  );
}
