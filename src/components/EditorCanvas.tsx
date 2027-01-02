import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import Typography from '@tiptap/extension-typography';
import { Slice } from '@tiptap/pm/model';
import type { Editor, JSONContent } from '@tiptap/core';
import type { Chapter, ChapterStatus, ImageFigureAttrs, PageBorderPreset, PageBorderScope, PageOrientation, StudioMediaAsset, StudioMode } from '../types/studio';
import { countDocumentWords } from '../editor/document';
import { normalizePastedText, sanitizePastedHtml } from '../editor/pasteScrubber';
import { studioExtensions } from '../editor/extensions';
import { imageFilesFromDataTransfer, imageFilesFromList, insertImageFiles, insertImageFilesAtView } from '../editor/imageInsertion';
import { DevicePreview } from './DevicePreview';
import { MediaAssetGallery } from './MediaAssetGallery';
import { ShapePickerPopover } from './ShapePickerPopover';
import { FontPickerPopover, HighlightPopover, TextColorPopover, type FontChoice } from './FormattingPopovers';
import { readFormattingPreferences, writeFormattingPreferences, type FormattingPreferences } from '../lib/formattingPreferences';
import { createShapeAttrs, type ShapeDefinition } from '../editor/shapes';

interface EditorCanvasProps {
  chapter: Chapter;
  mode: StudioMode;
  pageOrientation: PageOrientation;
  onPageOrientationChange: (orientation: PageOrientation) => void;
  pageBorder: PageBorderPreset;
  pageBorderScope: PageBorderScope;
  onPageBorderChange: (border: PageBorderPreset) => void;
  onPageBorderScopeChange: (scope: PageBorderScope) => void;
  onDocumentChange: (chapterId: string, content: JSONContent, wordCount: number) => void;
  onStatusChange: (chapterId: string, status: ChapterStatus) => void;
  focusOnMount?: boolean;
  onEditorFocused?: (chapterId: string) => void;
  ownerId?: string;
  mediaAssets: StudioMediaAsset[];
  mediaLoading: boolean;
  mediaError: string | null;
  onRefreshMediaAssets: () => Promise<void>;
  onDeleteMediaAsset: (asset: StudioMediaAsset) => Promise<void>;
}

type FormattingPopoverKey = 'font' | 'textColor' | 'highlight';

const PAGE_BORDER_OPTIONS: Array<{ id: PageBorderPreset; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'classic-hairline', label: 'Classic hairline' },
  { id: 'double-frame', label: 'Double frame' },
  { id: 'ornamental-corners', label: 'Ornamental corners' },
  { id: 'editorial-rules', label: 'Editorial rules' },
];

function PageBorderThumbnail({ preset }: { preset: PageBorderPreset }) {
  const stroke = '#75637e';
  return (
    <svg viewBox="0 0 28 36" aria-hidden="true">
      <rect x="2.5" y="1.5" width="23" height="33" rx="1.5" fill="#fff" stroke="#d8d2dc" />
      {preset === 'classic-hairline' && <rect x="5" y="4" width="18" height="28" fill="none" stroke={stroke} strokeWidth="0.8" />}
      {preset === 'double-frame' && <><rect x="4.5" y="4" width="19" height="28" fill="none" stroke={stroke} strokeWidth="1.2" /><rect x="7" y="6.5" width="14" height="23" fill="none" stroke={stroke} strokeWidth="0.65" /></>}
      {preset === 'ornamental-corners' && <path d="M6 12V5h7M15 5h7v7M22 24v7h-7M13 31H6v-7" fill="none" stroke={stroke} strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />}
      {preset === 'editorial-rules' && <><path d="M5 7h18M5 9h18M5 27h18M5 29h18" fill="none" stroke={stroke} strokeWidth="0.75" /><path d="M8 14h12M8 17h12M8 20h12" fill="none" stroke="#d6d0d9" strokeWidth="0.65" /></>}
    </svg>
  );
}

function ToolbarButton({
  label,
  title,
  active = false,
  disabled = false,
  onClick,
}: {
  label: React.ReactNode;
  title: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button className={active ? 'is-active' : ''} aria-label={title} title={title} disabled={disabled} onClick={onClick} type="button">
      {label}
    </button>
  );
}

function RibbonIcon({ name }: { name: 'align-left' | 'align-center' | 'align-right' | 'align-justify' | 'bullet-list' | 'number-list' | 'image' | 'gallery' | 'shapes' | 'highlight' }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.45, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const alignPaths = {
    'align-left': ['M2 3h12', 'M2 6.3h8.5', 'M2 9.7h12', 'M2 13h8.5'],
    'align-center': ['M2 3h12', 'M3.7 6.3h8.6', 'M2 9.7h12', 'M3.7 13h8.6'],
    'align-right': ['M2 3h12', 'M5.5 6.3H14', 'M2 9.7h12', 'M5.5 13H14'],
    'align-justify': ['M2 3h12', 'M2 6.3h12', 'M2 9.7h12', 'M2 13h12'],
  } as const;
  if (name.startsWith('align-')) {
    return <svg className="ribbon-icon" viewBox="0 0 16 16" aria-hidden="true" {...common}>{alignPaths[name as keyof typeof alignPaths].map((path) => <path key={path} d={path} />)}</svg>;
  }
  if (name === 'bullet-list') return <svg className="ribbon-icon" viewBox="0 0 16 16" aria-hidden="true" {...common}><circle cx="3" cy="4" r=".8" fill="currentColor" stroke="none" /><circle cx="3" cy="8" r=".8" fill="currentColor" stroke="none" /><circle cx="3" cy="12" r=".8" fill="currentColor" stroke="none" /><path d="M6 4h8M6 8h8M6 12h8" /></svg>;
  if (name === 'number-list') return <svg className="ribbon-icon ribbon-number-icon" viewBox="0 0 16 16" aria-hidden="true" {...common}><path d="M6 4h8M6 8h8M6 12h8" /><text x="1" y="5">1</text><text x="1" y="9">2</text><text x="1" y="13">3</text></svg>;
  if (name === 'image') return <svg className="ribbon-icon" viewBox="0 0 16 16" aria-hidden="true" {...common}><rect x="1.5" y="2" width="13" height="12" rx="1.4" /><circle cx="5" cy="5.4" r="1.1" /><path d="m2.5 12 3.7-3.6 2.4 2.2 2.2-2 2.7 2.6" /></svg>;
  if (name === 'gallery') return <svg className="ribbon-icon" viewBox="0 0 16 16" aria-hidden="true" {...common}><rect x="1.5" y="1.5" width="5.5" height="5.5" rx=".7" /><rect x="9" y="1.5" width="5.5" height="5.5" rx=".7" /><rect x="1.5" y="9" width="5.5" height="5.5" rx=".7" /><rect x="9" y="9" width="5.5" height="5.5" rx=".7" /></svg>;
  if (name === 'shapes') return <svg className="ribbon-icon" viewBox="0 0 16 16" aria-hidden="true" {...common}><rect x="1.5" y="2" width="5.5" height="5.5" rx=".6" /><circle cx="11.5" cy="4.8" r="2.6" /><path d="M3 14 6 9l3 5z" /></svg>;
  return <svg className="ribbon-icon" viewBox="0 0 16 16" aria-hidden="true" {...common}><path d="m3 10.8 6.8-6.9 2.6 2.6-6.8 6.9-3.2.6zM8.5 5.3l2.6 2.6M2 14h12" /></svg>;
}

function applyTextCase(editor: Editor, mode: string) {
  const { from, to, empty } = editor.state.selection;
  if (empty || !['sentence', 'lower', 'upper', 'title'].includes(mode)) return;
  const segments: Array<{ from: number; to: number; text: string; marks: typeof editor.state.storedMarks }> = [];
  editor.state.doc.nodesBetween(from, to, (node, position) => {
    if (!node.isText || !node.text) return;
    const start = Math.max(from, position);
    const end = Math.min(to, position + node.nodeSize);
    if (end <= start) return;
    segments.push({ from: start, to: end, text: node.text.slice(start - position, end - position), marks: node.marks });
  });
  if (!segments.length) return;

  let sentenceStart = true;
  let titleWordStart = true;
  const replacements = segments.map((segment) => {
    let text = '';
    for (const character of Array.from(segment.text)) {
      if (mode === 'lower') text += character.toLocaleLowerCase();
      else if (mode === 'upper') text += character.toLocaleUpperCase();
      else if (mode === 'sentence') {
        if (/\p{L}/u.test(character)) {
          text += sentenceStart ? character.toLocaleUpperCase() : character.toLocaleLowerCase();
          sentenceStart = false;
        } else {
          text += character;
          if (/[.!?]/u.test(character)) sentenceStart = true;
        }
      } else if (mode === 'title') {
        if (/[\p{L}\p{N}]/u.test(character)) {
          text += titleWordStart ? character.toLocaleUpperCase() : character.toLocaleLowerCase();
          titleWordStart = false;
        } else {
          text += character;
          if (/\s|[-–—/]/u.test(character)) titleWordStart = true;
        }
      }
    }
    return { ...segment, text };
  });
  let transaction = editor.state.tr;
  for (const segment of replacements.reverse()) {
    if (segment.text !== editor.state.doc.textBetween(segment.from, segment.to)) {
      transaction = transaction.replaceWith(segment.from, segment.to, editor.schema.text(segment.text, segment.marks ?? undefined));
    }
  }
  if (transaction.docChanged) editor.view.dispatch(transaction);
  editor.commands.focus();
}
export function EditorCanvas({ chapter, mode, pageOrientation, onPageOrientationChange, pageBorder, pageBorderScope, onPageBorderChange, onPageBorderScopeChange, onDocumentChange, onStatusChange, focusOnMount = false, onEditorFocused, ownerId, mediaAssets, mediaLoading, mediaError, onRefreshMediaAssets, onDeleteMediaAsset }: EditorCanvasProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const shapeTriggerRef = useRef<HTMLButtonElement>(null);
  const shapeHoverCloseRef = useRef<number | null>(null);
  const fontTriggerRef = useRef<HTMLButtonElement>(null);
  const textColorTriggerRef = useRef<HTMLButtonElement>(null);
  const highlightTriggerRef = useRef<HTMLButtonElement>(null);
  const orientationTriggerRef = useRef<HTMLButtonElement>(null);
  const orientationMenuRef = useRef<HTMLDivElement>(null);
  const pageBorderTriggerRef = useRef<HTMLButtonElement>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [showMediaGallery, setShowMediaGallery] = useState(false);
  const [showShapeGallery, setShowShapeGallery] = useState(false);
  const [shapeGalleryClosing, setShapeGalleryClosing] = useState(false);
  const [moreFormattingOpen, setMoreFormattingOpen] = useState(false);
  const [orientationMenuOpen, setOrientationMenuOpen] = useState(false);
  const [pageBorderMenuOpen, setPageBorderMenuOpen] = useState(false);
  const [openPopovers, setOpenPopovers] = useState<Record<FormattingPopoverKey, boolean>>({ font: false, textColor: false, highlight: false });
  const togglePopover = (key: FormattingPopoverKey) => setOpenPopovers((current) => ({ ...current, [key]: !current[key] }));
  const closePopover = (key: FormattingPopoverKey) => setOpenPopovers((current) => ({ ...current, [key]: false }));
  const closeAllPopovers = () => setOpenPopovers({ font: false, textColor: false, highlight: false });
  const popoverPosition = (trigger: HTMLButtonElement | null, width: number, offset = 0, maxHeight?: number): CSSProperties => {
    const bounds = trigger?.getBoundingClientRect();
    if (!bounds) return { position: 'fixed', top: 40, left: 8, ...(maxHeight ? { maxHeight: Math.min(maxHeight, window.innerHeight - 48) } : {}) };
    const preferredTop = bounds.bottom + 6;
    const roomBelow = window.innerHeight - preferredTop - 8;
    const roomAbove = bounds.top - 14;
    const openAbove = Boolean(maxHeight && roomBelow < 240 && roomAbove > roomBelow);
    const top = openAbove ? Math.max(8, bounds.top - Math.min(maxHeight ?? 0, roomAbove) - 6) : preferredTop;
    const availableHeight = openAbove ? bounds.top - top - 6 : window.innerHeight - top - 8;
    return {
      position: 'fixed',
      top,
      left: Math.max(8, Math.min(bounds.left + offset, window.innerWidth - width - 8)),
      ...(maxHeight ? { maxHeight: Math.max(0, Math.min(maxHeight, availableHeight)) } : {}),
    };
  };
  const [formattingPreferences, setFormattingPreferences] = useState<FormattingPreferences>(() => readFormattingPreferences(ownerId));
  const loadedFormattingOwner = useRef(ownerId ?? 'session');
  const editable = chapter.status !== 'locked';
  const clearShapeHoverClose = () => {
    if (shapeHoverCloseRef.current !== null) {
      window.clearTimeout(shapeHoverCloseRef.current);
      shapeHoverCloseRef.current = null;
    }
  };
  const closeShapeGallery = () => {
    clearShapeHoverClose();
    setShapeGalleryClosing(false);
    setShowShapeGallery(false);
  };
  const openShapeGalleryFromPointer = (pointerType: string) => {
    if (pointerType !== 'mouse' || !editable) return;
    clearShapeHoverClose();
    closeAllPopovers();
    setShapeGalleryClosing(false);
    setShowShapeGallery(true);
  };
  const scheduleShapeGalleryClose = () => {
    clearShapeHoverClose();
    setShapeGalleryClosing(true);
    shapeHoverCloseRef.current = window.setTimeout(() => {
      shapeHoverCloseRef.current = null;
      setShapeGalleryClosing(false);
      setShowShapeGallery(false);
    }, 150);
  };
  const keepShapeGalleryOpen = () => {
    clearShapeHoverClose();
    setShapeGalleryClosing(false);
  };
  useEffect(() => () => {
    if (shapeHoverCloseRef.current !== null) window.clearTimeout(shapeHoverCloseRef.current);
  }, []);

  useEffect(() => {
    const currentOwner = ownerId ?? 'session';
    if (loadedFormattingOwner.current !== currentOwner) {
      loadedFormattingOwner.current = currentOwner;
      setFormattingPreferences(readFormattingPreferences(ownerId));
      return;
    }
    writeFormattingPreferences(ownerId, formattingPreferences);
  }, [ownerId, formattingPreferences]);

  useEffect(() => {
    if (!editable) {
      closeAllPopovers();
      setMoreFormattingOpen(false);
      setShowMediaGallery(false);
      closeShapeGallery();
      setOrientationMenuOpen(false);
      setPageBorderMenuOpen(false);
    }
  }, [editable]);

  useEffect(() => {
    closeAllPopovers();
    setMoreFormattingOpen(false);
    setShowMediaGallery(false);
    closeShapeGallery();
    setOrientationMenuOpen(false);
    setPageBorderMenuOpen(false);
  }, [chapter.id]);

  useEffect(() => {
    if (!orientationMenuOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !orientationMenuRef.current?.contains(event.target)) {
        setOrientationMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOrientationMenuOpen(false);
        orientationTriggerRef.current?.focus();
      }
    };
    const handleResize = () => setOrientationMenuOpen(false);
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, [orientationMenuOpen]);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.altKey && !event.shiftKey && !event.repeat && editable && event.key.toLowerCase() === 'm') {
        event.preventDefault();
        setMoreFormattingOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [editable]);
  useEffect(() => {
    if (!Object.values(openPopovers).some(Boolean) && !showShapeGallery && !pageBorderMenuOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest('.toolbar-popover-anchor, .format-popover, .shape-popover-anchor, .shape-picker-popover, .page-border-anchor, .page-border-popover')) return;
      closeAllPopovers();
      closeShapeGallery();
      setPageBorderMenuOpen(false);
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { closeAllPopovers(); closeShapeGallery(); setPageBorderMenuOpen(false); }
    };
    const handleResize = () => { closeAllPopovers(); closeShapeGallery(); setPageBorderMenuOpen(false); };
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleEscape);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleEscape);
      window.removeEventListener('resize', handleResize);
    };
  }, [openPopovers, showShapeGallery, pageBorderMenuOpen]);
  const editor = useEditor({
    extensions: [
      StarterKit,
      ...studioExtensions,
      Placeholder.configure({ placeholder: 'Start writing this chapter…' }),
      Typography,
    ],
    content: chapter.content,
    editorProps: {
      attributes: {
        'aria-label': `${chapter.title} editor`,
        spellcheck: 'true',
      },
      transformPastedHTML: (html) => sanitizePastedHtml(html),
      transformPastedText: (text) => normalizePastedText(text),
      transformPasted: (slice) => slice.openStart || slice.openEnd ? new Slice(slice.content, 0, 0) : slice,
      handlePaste: (view, event) => {
        if (!editable) return false;
        const files = imageFilesFromDataTransfer(event.clipboardData);
        if (!files.length) return false;
        event.preventDefault();
        void insertImageFilesAtView(view, files, undefined, ownerId).catch(() => setImageError('Could not upload that image. Please try again.'));
        return true;
      },
      handleDrop: (view, event) => {
        if (!editable) return false;
        const files = imageFilesFromDataTransfer(event.dataTransfer);
        if (!files.length) return false;
        event.preventDefault();
        const dropPosition = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
        void insertImageFilesAtView(view, files, dropPosition, ownerId).catch(() => setImageError('Could not upload that image. Please try again.'));
        return true;
      },
      handleDOMEvents: {
        dragover: (_view, event) => {
          const dragEvent = event as DragEvent;
          if (!dragEvent.dataTransfer?.types.includes('Files')) return false;
          dragEvent.preventDefault();
          return true;
        },
      },
    },
    onUpdate: ({ editor: currentEditor }) => {
      const content = currentEditor.getJSON();
      onDocumentChange(chapter.id, content, countDocumentWords(content));
    },
    editable,
  }, [chapter.id, chapter.status, editable, ownerId]);

  useEffect(() => {
    if (!editor || !focusOnMount) return;
    editor.commands.focus('end');
    onEditorFocused?.(chapter.id);
  }, [editor, focusOnMount, chapter.id, onEditorFocused]);

  const statusSelector = (
    <label className={`chapter-status-selector ${chapter.status}`}>
      <span>Status</span>
      <select aria-label="Chapter status" value={chapter.status} onChange={(event) => onStatusChange(chapter.id, event.currentTarget.value as ChapterStatus)}>
        <option value="draft">Draft</option>
        <option value="under_review">Under Review</option>
        <option value="locked">Locked</option>
      </select>
    </label>
  );

  if (mode === 'preview') {
    return (
      <main className="studio-canvas studio-canvas-preview">
        <div className="canvas-heading">
          <div><span className="studio-overline">Live device preview</span><h1>{chapter.title}</h1></div>
          <div className="canvas-heading-actions">{statusSelector}<span className="canvas-badge">Reader view</span></div>
        </div>
        <DevicePreview chapter={chapter} pageBorder={pageBorder} pageBorderScope={pageBorderScope} />
      </main>
    );
  }

  if (!editor) {
    return (
      <main className="studio-canvas">
        <div className="editor-loading">Loading chapter editor…</div>
      </main>
    );
  }

  const handleFileSelection = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = imageFilesFromList(event.currentTarget.files);
    if (files.length) {
      setImageError(null);
      void insertImageFiles(editor, files, ownerId).catch(() => setImageError('Could not upload that image. Please try again.'));
    }
    event.currentTarget.value = '';
  };

  const handleInsertShape = (shape: ShapeDefinition) => {
    const insertionPosition = editor.state.selection.from;
    const inserted = editor.chain().focus().insertContent({ type: 'shapeFigure', attrs: createShapeAttrs(shape.id) }).run();
    if (inserted) {
      const shapePositions: number[] = [];
      editor.state.doc.descendants((node, position) => {
        if (node.type.name === 'shapeFigure') shapePositions.push(position);
      });
      const nearestPosition = shapePositions.reduce<number | null>((closest, position) =>
        closest === null || Math.abs(position - insertionPosition) < Math.abs(closest - insertionPosition) ? position : closest, null);
      if (nearestPosition !== null) editor.commands.setNodeSelection(nearestPosition);
    }
    closeShapeGallery();
  };

  const blockType = editor.isActive('heading', { level: 1 })
    ? 'heading-1'
    : editor.isActive('heading', { level: 2 })
      ? 'heading-2'
      : 'paragraph';
  const textStyle = editor.getAttributes('textStyle') as { fontFamily?: string | null; fontSize?: string | null; color?: string | null; gradient?: string | null };
  const fontLabel = textStyle.fontFamily ? (textStyle.fontFamily === 'Calibri' ? 'Calibri (Body)' : textStyle.fontFamily) : 'Calibri (Body)';
  const textColorIndicator = textStyle.color ?? textStyle.gradient?.match(/#[\da-f]{6}/i)?.[0] ?? '#b966ff';
  const highlightColor = (editor.getAttributes('highlight') as { color?: string | null }).color ?? null;
  const recordFont = (font: FontChoice) => {
    editor.chain().focus().setMark('textStyle', { fontFamily: font.name }).run();
    setFormattingPreferences((previous) => ({ ...previous, recentFonts: [font.name, ...previous.recentFonts.filter((name) => name !== font.name)].slice(0, 12) }));
    closePopover('font');
  };
  const togglePinnedFont = (fontName: string) => setFormattingPreferences((previous) => ({
    ...previous,
    pinnedFonts: previous.pinnedFonts.includes(fontName)
      ? previous.pinnedFonts.filter((name) => name !== fontName)
      : [fontName, ...previous.pinnedFonts].slice(0, 30),
  }));
  const recordColor = (color: string) => setFormattingPreferences((previous) => ({ ...previous, recentColors: [color, ...previous.recentColors.filter((value) => value !== color)].slice(0, 16) }));
  const applyColor = (color: string | null) => {
    editor.chain().focus().setMark('textStyle', { color, gradient: null }).run();
    closePopover('textColor');
  };
  const applyGradient = (gradient: string) => {
    const firstColor = gradient.match(/#[\da-f]{6}/i)?.[0] ?? '#7c3aed';
    editor.chain().focus().setMark('textStyle', { color: firstColor, gradient }).run();
    closePopover('textColor');
  };
  const applyHighlight = (color: string | null) => {
    if (color) editor.chain().focus().setMark('highlight', { color }).run();
    else editor.chain().focus().unsetMark('highlight').run();
    closePopover('highlight');
  };

  return (
    <main className="studio-canvas studio-canvas-editor">
      <div className="editor-toolbar" aria-label="Formatting toolbar">
        <div className="editor-toolbar-primary" tabIndex={0} aria-label="Editor tools; scroll horizontally to see more controls" onScroll={closeAllPopovers}>
          <div className="toolbar-group toolbar-block-group">
            <select aria-label="Block style" value={blockType} disabled={!editable} onChange={(event) => {
              const value = event.currentTarget.value;
              if (value === 'paragraph') editor.chain().focus().setParagraph().run();
              else editor.chain().focus().toggleHeading({ level: Number(value.at(-1)) as 1 | 2 }).run();
            }}>
              <option value="paragraph">Paragraph</option><option value="heading-1">Heading 1</option><option value="heading-2">Heading 2</option>
            </select>
            <div className="toolbar-popover-anchor font-popover-anchor"><button ref={fontTriggerRef} className="format-trigger font-format-trigger" type="button" disabled={!editable} aria-haspopup="dialog" aria-expanded={openPopovers.font} onClick={() => togglePopover('font')} title="Choose font">
              <span style={{ fontFamily: textStyle.fontFamily ? `'${textStyle.fontFamily.replace(/['"\\]/g, '')}', Arial, sans-serif` : 'Calibri, Arial, sans-serif' }}>{fontLabel}</span><span aria-hidden="true">⌄</span>
            </button>{editable && openPopovers.font && <FontPickerPopover style={popoverPosition(fontTriggerRef.current, 340, 0, 620)} currentFont={textStyle.fontFamily ?? 'Calibri'} preferences={formattingPreferences} onSelect={recordFont} onTogglePinned={togglePinnedFont} onSync={() => writeFormattingPreferences(ownerId, formattingPreferences)} />}</div>
            <select aria-label="Font size" value={textStyle.fontSize ?? '10pt'} disabled={!editable} onChange={(event) => editor.chain().focus().setMark('textStyle', { fontSize: event.currentTarget.value || null }).run()}>
              <option value="8pt">8</option><option value="9pt">9</option><option value="10pt">10</option><option value="11pt">11</option><option value="12pt">12</option><option value="14pt">14</option><option value="16pt">16</option><option value="18pt">18</option><option value="20pt">20</option><option value="24pt">24</option><option value="12px">12 px</option><option value="14px">14 px</option><option value="16px">16 px</option><option value="18px">18 px</option><option value="20px">20 px</option><option value="24px">24 px</option><option value="28px">28 px</option><option value="32px">32 px</option>
            </select>
          </div>
          <div className="toolbar-group" role="group" aria-label="Text emphasis">
            <ToolbarButton title="Bold" label={<b>B</b>} disabled={!editable} active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()} />
            <ToolbarButton title="Italic" label={<i>I</i>} disabled={!editable} active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()} />
            <ToolbarButton title="Underline" label={<u>U</u>} disabled={!editable} active={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()} />
            <ToolbarButton title="Strikethrough" label={<s>S</s>} disabled={!editable} active={editor.isActive('strike')} onClick={() => editor.chain().focus().toggleStrike().run()} />
            <ToolbarButton title="Superscript" label="x²" disabled={!editable} active={editor.isActive('superscript')} onClick={() => editor.chain().focus().toggleMark('superscript').run()} />
            <ToolbarButton title="Subscript" label="x₂" disabled={!editable} active={editor.isActive('subscript')} onClick={() => editor.chain().focus().toggleMark('subscript').run()} />
          </div>
          <div className="toolbar-group">
            <div className="toolbar-popover-anchor text-color-popover-anchor">
              <button ref={textColorTriggerRef} className="format-trigger color-format-trigger" type="button" disabled={!editable} aria-haspopup="dialog" aria-expanded={openPopovers.textColor} onClick={() => togglePopover('textColor')} title="Text color and gradient">
              <span className="format-trigger-color" style={{ color: '#f5eef9', borderBottom: `2px solid ${textColorIndicator}` }} aria-hidden="true">A</span><span>Text color</span><span aria-hidden="true">⌄</span>
              </button>
              {editable && openPopovers.textColor && <TextColorPopover style={popoverPosition(textColorTriggerRef.current, 148)} currentColor={textStyle.color ?? null} currentGradient={textStyle.gradient ?? null} recentColors={formattingPreferences.recentColors} onApplyColor={applyColor} onApplyGradient={applyGradient} onUseColor={recordColor} />}
            </div>
            <div className="toolbar-popover-anchor highlight-popover-anchor">
              <button ref={highlightTriggerRef} className="format-trigger color-format-trigger" type="button" disabled={!editable} aria-haspopup="dialog" aria-expanded={openPopovers.highlight} onClick={() => togglePopover('highlight')} title="Highlight color">
              <span className="format-trigger-color highlight-format-icon" style={{ color: '#f5eef9', borderBottom: `2px solid ${highlightColor ?? '#f3d34a'}` }} aria-hidden="true"><RibbonIcon name="highlight" /></span><span>Highlight</span><span aria-hidden="true">⌄</span>
              </button>
              {editable && openPopovers.highlight && <HighlightPopover style={popoverPosition(highlightTriggerRef.current, 137, openPopovers.textColor ? 132 : 0)} currentColor={highlightColor} onApply={applyHighlight} />}
            </div>
          </div>
          <div className="toolbar-group" role="group" aria-label="Text alignment">
            {(['left', 'center', 'right', 'justify'] as const).map((alignment) => (
              <ToolbarButton key={alignment} title={`Align ${alignment}`} label={<RibbonIcon name={`align-${alignment}`} />} disabled={!editable} active={(editor.getAttributes(editor.isActive('heading') ? 'heading' : 'paragraph').textAlign ?? 'left') === alignment} onClick={() => editor.chain().focus().updateAttributes(editor.isActive('heading') ? 'heading' : 'paragraph', { textAlign: alignment }).run()} />
            ))}
          </div>
          <div className="toolbar-group" role="group" aria-label="Lists">
            <ToolbarButton title="Bullet list" label={<RibbonIcon name="bullet-list" />} disabled={!editable} active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()} />
            <ToolbarButton title="Ordered list" label={<RibbonIcon name="number-list" />} disabled={!editable} active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()} />
          </div>
          <div className="toolbar-group" role="group" aria-label="Indentation">
            <ToolbarButton title="Decrease indent" label="⇤" disabled={!editable} onClick={() => {
              const type = editor.isActive('heading') ? 'heading' : 'paragraph';
              const current = Number(editor.getAttributes(type).indentLevel) || 0;
              editor.chain().focus().updateAttributes(type, { indentLevel: Math.max(0, current - 1) }).run();
            }} />
            <ToolbarButton title="Increase indent" label="⇥" disabled={!editable} onClick={() => {
              const type = editor.isActive('heading') ? 'heading' : 'paragraph';
              const current = Number(editor.getAttributes(type).indentLevel) || 0;
              editor.chain().focus().updateAttributes(type, { indentLevel: Math.min(8, current + 1) }).run();
            }} />
          </div>
          <div className="toolbar-group toolbar-insert-group">
            <button className="image-insert-button" aria-label="Insert image" title="Insert image" disabled={!editable} type="button" onClick={() => fileInputRef.current?.click()}><RibbonIcon name="image" /> Image</button>
            <button className="image-gallery-button" aria-label="Open image gallery" title="Open image gallery" type="button" disabled={!editable} onClick={() => setShowMediaGallery(true)}><RibbonIcon name="gallery" /> Gallery</button>
            <div className="shape-popover-anchor" onPointerEnter={(event) => openShapeGalleryFromPointer(event.pointerType)} onPointerLeave={scheduleShapeGalleryClose}>
              <button ref={shapeTriggerRef} className="shape-insert-button" aria-label="Insert shape" aria-haspopup="dialog" aria-expanded={showShapeGallery} title="Point to browse shapes or activate to open" disabled={!editable} type="button" onClick={() => { closeAllPopovers(); keepShapeGalleryOpen(); setShowShapeGallery(true); }}><RibbonIcon name="shapes" /> Shapes</button>
              {editable && showShapeGallery && <ShapePickerPopover style={popoverPosition(shapeTriggerRef.current, 520, 0, Math.min(680, window.innerHeight - 32))} onPointerEnter={keepShapeGalleryOpen} isClosing={shapeGalleryClosing} onSelect={handleInsertShape} />}
            </div>
          </div>
          <div className="toolbar-group toolbar-more-group">
            <button className="toolbar-more-toggle" type="button" disabled={!editable} aria-expanded={moreFormattingOpen} aria-controls="editor-secondary-ribbon" title="More formatting (Ctrl/⌘+Alt+M)" onClick={() => setMoreFormattingOpen((open) => !open)}>{moreFormattingOpen ? 'Less formatting' : 'More formatting'} <span aria-hidden="true">{moreFormattingOpen ? '⌃' : '⌄'}</span></button>
          </div>
          <input ref={fileInputRef} className="image-file-input" type="file" accept="image/*" multiple onChange={handleFileSelection} />
        </div>
        {moreFormattingOpen && (
          <div className="editor-toolbar-secondary" id="editor-secondary-ribbon" aria-label="More formatting controls">
            <div className="toolbar-group" role="group" aria-label="Font size and text case">
              <ToolbarButton title="Decrease font size" label="A−" disabled={!editable} onClick={() => {
                const current = Number.parseInt(editor.getAttributes('textStyle').fontSize ?? '16px', 10) || 16;
                editor.chain().focus().setMark('textStyle', { fontSize: `${Math.max(8, current - 2)}px` }).run();
              }} />
              <ToolbarButton title="Increase font size" label="A+" disabled={!editable} onClick={() => {
                const current = Number.parseInt(editor.getAttributes('textStyle').fontSize ?? '16px', 10) || 16;
                editor.chain().focus().setMark('textStyle', { fontSize: `${Math.min(72, current + 2)}px` }).run();
              }} />
              <select aria-label="Text case" defaultValue="" disabled={!editable} onChange={(event) => { applyTextCase(editor, event.currentTarget.value); event.currentTarget.value = ''; }}>
                <option value="">Text case · Aa</option><option value="sentence">Sentence case</option><option value="lower">lowercase</option><option value="upper">UPPERCASE</option><option value="title">Title Case</option>
              </select>
              <ToolbarButton title="Clear formatting" label="Clear formatting" disabled={!editable} onClick={() => editor.chain().focus().unsetAllMarks().setParagraph().updateAttributes('paragraph', { textAlign: null, lineHeight: null, paragraphSpacing: null, shading: null, borderStyle: 'none', indentLevel: 0, textDirection: 'auto' }).run()} />
              <ToolbarButton title="Undo" label="Undo" disabled={!editable || !editor.can().chain().focus().undo().run()} onClick={() => editor.chain().focus().undo().run()} />
              <ToolbarButton title="Redo" label="Redo" disabled={!editable || !editor.can().chain().focus().redo().run()} onClick={() => editor.chain().focus().redo().run()} />
            </div>
            <div className="toolbar-group" role="group" aria-label="Decorative text">
              <ToolbarButton title="Outlined text" label="Outlined text" disabled={!editable} active={editor.isActive('outlinedText')} onClick={() => editor.chain().focus().toggleMark('outlinedText').run()} />
            </div>
            <div className="toolbar-group" role="group" aria-label="Paragraph layout">
              <select aria-label="Text direction" value={editor.getAttributes(editor.isActive('heading') ? 'heading' : 'paragraph').textDirection ?? 'auto'} disabled={!editable} onChange={(event) => editor.chain().focus().updateAttributes(editor.isActive('heading') ? 'heading' : 'paragraph', { textDirection: event.currentTarget.value }).run()}>
                <option value="auto">Direction</option><option value="ltr">LTR</option><option value="rtl">RTL</option>
              </select>
              <select className="line-spacing-select" aria-label="Line spacing" value={editor.getAttributes(editor.isActive('heading') ? 'heading' : 'paragraph').lineHeight ?? ''} disabled={!editable} onChange={(event) => editor.chain().focus().updateAttributes(editor.isActive('heading') ? 'heading' : 'paragraph', { lineHeight: event.currentTarget.value || null }).run()}>
                <option value="">Line spacing</option><option value="1">Single</option><option value="1.15">1.15</option><option value="1.5">1.5</option><option value="2">Double</option>
              </select>
              <select className="paragraph-spacing-select" aria-label="Paragraph spacing" value={String(editor.getAttributes(editor.isActive('heading') ? 'heading' : 'paragraph').paragraphSpacing ?? '')} disabled={!editable} onChange={(event) => editor.chain().focus().updateAttributes(editor.isActive('heading') ? 'heading' : 'paragraph', { paragraphSpacing: event.currentTarget.value === '' ? null : Number(event.currentTarget.value) }).run()}>
                <option value="">Paragraph spacing</option><option value="0">None</option><option value="8">Compact</option><option value="16">Normal</option><option value="24">Wide</option><option value="32">Extra wide</option>
              </select>
            </div>
            <div className="toolbar-group page-orientation-group" role="group" aria-label="Page orientation">
              <div className="page-orientation-menu-anchor" ref={orientationMenuRef}>
                <button ref={orientationTriggerRef} className="orientation-menu-trigger" type="button" aria-label="Page orientation" aria-haspopup="menu" aria-expanded={orientationMenuOpen} title="Page orientation" disabled={!editable} onClick={() => setOrientationMenuOpen((open) => !open)}>
                  <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4.2 3.2h7.2l3 3v3.1H6.2a2 2 0 0 0-2 2v3.5H3.1a1.4 1.4 0 0 1-1.4-1.4V4.6a1.4 1.4 0 0 1 1.4-1.4h1.1Z" /><path d="M11.4 3.2v3h3M7.2 15.1h8.6a2 2 0 0 0 2-2V8.8M15.4 6.7l2.4 2.1 1.1-2.9" className="orientation-blue-mark" /></svg>
                  <span>Orientation</span>
                  <svg className={`orientation-caret${orientationMenuOpen ? ' is-open' : ''}`} viewBox="0 0 12 12" aria-hidden="true"><path d="m2.5 4.5 3.5 3 3.5-3" /></svg>
                </button>
                {orientationMenuOpen && <div className="orientation-menu" role="menu" aria-label="Page orientation options" style={popoverPosition(orientationTriggerRef.current, 172, 0, 120)}>
                  {(['portrait', 'landscape'] as const).map((orientation) => <button key={orientation} type="button" role="menuitemradio" aria-checked={pageOrientation === orientation} className={`orientation-menu-item${pageOrientation === orientation ? ' is-selected' : ''}`} onClick={() => { onPageOrientationChange(orientation); setOrientationMenuOpen(false); orientationTriggerRef.current?.focus(); }}>
                    <span className="orientation-option-icon" aria-hidden="true"><svg viewBox="0 0 20 20">{orientation === 'portrait' ? <path d="M5 2.5h7l3 3v12H5zM12 2.5v3h3" /> : <path d="M2.5 5h12l3 3v7H2.5zM14.5 5v3h3" />}</svg></span>
                    <span>{orientation === 'portrait' ? 'Portrait' : 'Landscape'}</span>
                    {pageOrientation === orientation && <svg className="orientation-selected-check" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 8 3.2 3.1L13 4.8" /></svg>}
                  </button>)}
                </div>}
              </div>
            </div>
            <div className="toolbar-group page-border-group" role="group" aria-label="Page border">
              <div className="page-border-anchor">
                <button ref={pageBorderTriggerRef} className={`page-border-trigger${pageBorder !== 'none' ? ' is-active' : ''}`} type="button" aria-label="Page border" aria-haspopup="dialog" aria-expanded={pageBorderMenuOpen} title="Page border" disabled={!editable} onClick={() => setPageBorderMenuOpen((open) => !open)}>
                  <span className="page-border-trigger-swatch" aria-hidden="true"><PageBorderThumbnail preset={pageBorder} /></span><span>Page Border</span><span className="page-border-caret" aria-hidden="true">{pageBorderMenuOpen ? '⌃' : '⌄'}</span>
                </button>
                {pageBorderMenuOpen && <div className="page-border-popover" role="dialog" aria-label="Page border settings" style={popoverPosition(pageBorderTriggerRef.current, 346, 0, 320)}>
                  <div className="page-border-popover-heading"><strong>Page Border</strong><span>Applies to the book theme</span></div>
                  <div className="page-border-presets" role="group" aria-label="Page border preset">
                    {PAGE_BORDER_OPTIONS.map((option) => <button key={option.id} type="button" aria-pressed={pageBorder === option.id} className={pageBorder === option.id ? 'is-selected' : ''} onClick={() => onPageBorderChange(option.id)}><PageBorderThumbnail preset={option.id} /><span>{option.label}</span></button>)}
                  </div>
                  <label className="page-border-scope"><span>Apply to</span><select aria-label="Page border scope" value={pageBorderScope} onChange={(event) => onPageBorderScopeChange(event.currentTarget.value as PageBorderScope)}><option value="all-pages">All pages</option><option value="chapter-openers">Chapter openers</option></select></label>
                </div>}
              </div>
            </div>
            <div className="toolbar-group" role="group" aria-label="Block shading and borders">
              <select aria-label="Block shading" value={editor.getAttributes(editor.isActive('heading') ? 'heading' : 'paragraph').shading ?? ''} disabled={!editable} onChange={(event) => editor.chain().focus().updateAttributes(editor.isActive('heading') ? 'heading' : 'paragraph', { shading: event.currentTarget.value || null }).run()}>
                <option value="">Block shading</option><option value="#f2e9ff">Lavender</option><option value="#f8e7ef">Rose</option><option value="#f4e8cf">Warm</option><option value="#e3eff5">Sky</option><option value="#e3f2e9">Mint</option>
              </select>
              <ToolbarButton title={`Borders: ${editor.getAttributes(editor.isActive('heading') ? 'heading' : 'paragraph').borderStyle ?? 'none'}`} label="Borders" disabled={!editable} active={(editor.getAttributes(editor.isActive('heading') ? 'heading' : 'paragraph').borderStyle ?? 'none') !== 'none'} onClick={() => {
                const type = editor.isActive('heading') ? 'heading' : 'paragraph';
                const current = editor.getAttributes(type).borderStyle ?? 'none';
                const next = current === 'none' ? 'bottom' : current === 'bottom' ? 'box' : 'none';
                editor.chain().focus().updateAttributes(type, { borderStyle: next }).run();
              }} />
            </div>
          </div>
        )}
      </div>
      <EditorContent editor={editor} className={`editor-page orientation-${pageOrientation}`} data-page-border={pageBorder} data-page-border-scope={pageBorderScope} />
      {!editable && <p className="editor-lock-note" role="status">This chapter is locked. Unlock it to edit; reading, comments and export remain available.</p>}
      {imageError && <p className="editor-inline-error" role="alert">{imageError}</p>}
      <div className="editor-footer"><span>⌘ Enter to insert a scene break</span><span>Autosave is ready</span></div>
      {showMediaGallery && (
        <MediaAssetGallery
          assets={mediaAssets}
          activeChapterId={chapter.id}
          canEdit={editable}
          loading={mediaLoading}
          error={mediaError}
          onClose={() => setShowMediaGallery(false)}
          onRefresh={onRefreshMediaAssets}
          onInsert={(asset) => {
            const attrs: ImageFigureAttrs = { src: asset.src, alt: asset.name, caption: '', alignment: 'center', width: '100%', layout: 'inline', edition: 'both', printGrayscale: false, storagePath: asset.storagePath, offsetX: 0, offsetY: 0 };
            if (editor.chain().focus().insertContent({ type: 'imageFigure', attrs }).run()) setShowMediaGallery(false);
          }}
          onDelete={onDeleteMediaAsset}
        />
      )}
    </main>
  );
}
