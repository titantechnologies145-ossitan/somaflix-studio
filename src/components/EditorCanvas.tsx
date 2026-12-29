import { useEffect, useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import Typography from '@tiptap/extension-typography';
import { Slice } from '@tiptap/pm/model';
import type { Editor, JSONContent } from '@tiptap/core';
import type { Chapter, ChapterStatus, ImageFigureAttrs, StudioMediaAsset, StudioMode } from '../types/studio';
import { countDocumentWords } from '../editor/document';
import { normalizePastedText, sanitizePastedHtml } from '../editor/pasteScrubber';
import { studioExtensions } from '../editor/extensions';
import { imageFilesFromDataTransfer, imageFilesFromList, insertImageFiles, insertImageFilesAtView } from '../editor/imageInsertion';
import { DevicePreview } from './DevicePreview';
import { MediaAssetGallery } from './MediaAssetGallery';

interface EditorCanvasProps {
  chapter: Chapter;
  mode: StudioMode;
  onDocumentChange: (chapterId: string, content: JSONContent, wordCount: number) => void;
  onStatusChange: (chapterId: string, status: ChapterStatus) => void;
  ownerId?: string;
  mediaAssets: StudioMediaAsset[];
  mediaLoading: boolean;
  mediaError: string | null;
  onRefreshMediaAssets: () => Promise<void>;
  onDeleteMediaAsset: (asset: StudioMediaAsset) => Promise<void>;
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
export function EditorCanvas({ chapter, mode, onDocumentChange, onStatusChange, ownerId, mediaAssets, mediaLoading, mediaError, onRefreshMediaAssets, onDeleteMediaAsset }: EditorCanvasProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [showMediaGallery, setShowMediaGallery] = useState(false);
  const [moreFormattingOpen, setMoreFormattingOpen] = useState(false);
  const editable = chapter.status !== 'locked';

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === 'm') {
        event.preventDefault();
        setMoreFormattingOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);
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
        <DevicePreview chapter={chapter} />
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

  const blockType = editor.isActive('heading', { level: 1 })
    ? 'heading-1'
    : editor.isActive('heading', { level: 2 })
      ? 'heading-2'
      : 'paragraph';

  return (
    <main className="studio-canvas">
      <div className="canvas-heading">
        <div>
          <span className="studio-overline">Editor canvas</span>
          <div className="canvas-breadcrumb"><span>{chapter.section === 'body' ? 'Body' : chapter.section.replace('-', ' ')}</span><b>›</b><span>{chapter.title}</span></div>
          <h1>Chapter workspace</h1>
        </div>
        <div className="canvas-heading-actions">{statusSelector}<button type="button" aria-label="Typography settings">Aa</button><button type="button" aria-label="More editor options">•••</button></div>
      </div>
      <div className="editor-toolbar" aria-label="Formatting toolbar">
        <div className="editor-toolbar-primary">
          <div className="toolbar-group toolbar-block-group">
            <select aria-label="Block style" value={blockType} disabled={!editable} onChange={(event) => {
              const value = event.currentTarget.value;
              if (value === 'paragraph') editor.chain().focus().setParagraph().run();
              else editor.chain().focus().toggleHeading({ level: Number(value.at(-1)) as 1 | 2 }).run();
            }}>
              <option value="paragraph">Paragraph</option><option value="heading-1">Heading 1</option><option value="heading-2">Heading 2</option>
            </select>
            <select aria-label="Font family" value={editor.getAttributes('textStyle').fontFamily ?? ''} disabled={!editable} onChange={(event) => editor.chain().focus().setMark('textStyle', { fontFamily: event.currentTarget.value || null }).run()}>
              <option value="">Font</option><option>Georgia</option><option>Arial</option><option>Verdana</option><option>Times New Roman</option><option>Courier New</option><option>Inter</option><option>Playfair Display</option>
            </select>
            <select aria-label="Font size" value={editor.getAttributes('textStyle').fontSize ?? ''} disabled={!editable} onChange={(event) => editor.chain().focus().setMark('textStyle', { fontSize: event.currentTarget.value || null }).run()}>
              <option value="">Size</option><option value="12px">12</option><option value="14px">14</option><option value="16px">16</option><option value="18px">18</option><option value="20px">20</option><option value="24px">24</option><option value="28px">28</option><option value="32px">32</option>
            </select>
          </div>
          <div className="toolbar-group" role="group" aria-label="Text emphasis">
            <ToolbarButton title="Bold" label={<b>B</b>} disabled={!editable} active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()} />
            <ToolbarButton title="Italic" label={<i>I</i>} disabled={!editable} active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()} />
            <ToolbarButton title="Underline" label={<u>U</u>} disabled={!editable} active={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()} />
            <ToolbarButton title="Strikethrough" label={<s>S</s>} disabled={!editable} active={editor.isActive('strike')} onClick={() => editor.chain().focus().toggleStrike().run()} />
          </div>
          <div className="toolbar-group">
            <select aria-label="Text color" value={editor.getAttributes('textStyle').color ?? ''} disabled={!editable} onChange={(event) => editor.chain().focus().setMark('textStyle', { color: event.currentTarget.value || null }).run()}>
              <option value="">Text color</option><option value="#30263a">Ink</option><option value="#6d36a4">Purple</option><option value="#ad3b8f">Rose</option><option value="#b36c13">Amber</option><option value="#28658c">Blue</option><option value="#168264">Green</option>
            </select>
            <select aria-label="Highlight color" value={editor.getAttributes('highlight').color ?? ''} disabled={!editable} onChange={(event) => {
              const color = event.currentTarget.value;
              if (color) editor.chain().focus().setMark('highlight', { color }).run();
              else editor.chain().focus().unsetMark('highlight').run();
            }}>
              <option value="">Highlight</option><option value="#f3d36b">Gold</option><option value="#f2a3c2">Rose</option><option value="#d3b4f4">Lavender</option><option value="#a6d9eb">Sky</option>
            </select>
          </div>
          <div className="toolbar-group" role="group" aria-label="Text alignment">
            {(['left', 'center', 'right', 'justify'] as const).map((alignment) => (
              <ToolbarButton key={alignment} title={`Align ${alignment}`} label={alignment === 'left' ? '⫷' : alignment === 'center' ? '≡' : alignment === 'right' ? '⫸' : '☷'} disabled={!editable} active={(editor.getAttributes(editor.isActive('heading') ? 'heading' : 'paragraph').textAlign ?? 'left') === alignment} onClick={() => editor.chain().focus().updateAttributes(editor.isActive('heading') ? 'heading' : 'paragraph', { textAlign: alignment }).run()} />
            ))}
          </div>
          <div className="toolbar-group" role="group" aria-label="Lists">
            <ToolbarButton title="Bullet list" label="•☷" disabled={!editable} active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()} />
            <ToolbarButton title="Ordered list" label="1☷" disabled={!editable} active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()} />
          </div>
          <div className="toolbar-group toolbar-insert-group">
            <button className="image-insert-button" disabled={!editable} type="button" onClick={() => fileInputRef.current?.click()}><span aria-hidden="true">▧</span> Image</button>
            <button className="image-gallery-button" type="button" onClick={() => setShowMediaGallery(true)}><span aria-hidden="true">▦</span> Gallery</button>
            <button className="suggesting-active" disabled type="button" title="Track Changes will be added in the collaboration phase"><span className="suggest-dot" /> Suggesting</button>
            <button className="toolbar-more-toggle" type="button" aria-expanded={moreFormattingOpen} aria-controls="editor-secondary-ribbon" title="More formatting (Ctrl/⌘+Shift+M)" onClick={() => setMoreFormattingOpen((open) => !open)}>{moreFormattingOpen ? 'Less formatting' : 'More formatting'} <span aria-hidden="true">{moreFormattingOpen ? '⌃' : '⌄'}</span></button>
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
              <ToolbarButton title="Clear formatting" label="Clear" disabled={!editable} onClick={() => editor.chain().focus().unsetAllMarks().setParagraph().updateAttributes('paragraph', { textAlign: null, lineHeight: null, paragraphSpacing: null, shading: null, borderStyle: 'none', indentLevel: 0, textDirection: 'auto' }).run()} />
              <ToolbarButton title="Undo" label="↶" disabled={!editable || !editor.can().chain().focus().undo().run()} onClick={() => editor.chain().focus().undo().run()} />
              <ToolbarButton title="Redo" label="↷" disabled={!editable || !editor.can().chain().focus().redo().run()} onClick={() => editor.chain().focus().redo().run()} />
            </div>
            <div className="toolbar-group" role="group" aria-label="Decorative text">
              <ToolbarButton title="Superscript" label="x²" disabled={!editable} active={editor.isActive('superscript')} onClick={() => editor.chain().focus().toggleMark('superscript').run()} />
              <ToolbarButton title="Subscript" label="x₂" disabled={!editable} active={editor.isActive('subscript')} onClick={() => editor.chain().focus().toggleMark('subscript').run()} />
              <ToolbarButton title="Outlined text" label="A◌" disabled={!editable} active={editor.isActive('outlinedText')} onClick={() => editor.chain().focus().toggleMark('outlinedText').run()} />
            </div>
            <div className="toolbar-group" role="group" aria-label="Paragraph layout">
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
              <select aria-label="Text direction" value={editor.getAttributes(editor.isActive('heading') ? 'heading' : 'paragraph').textDirection ?? 'auto'} disabled={!editable} onChange={(event) => editor.chain().focus().updateAttributes(editor.isActive('heading') ? 'heading' : 'paragraph', { textDirection: event.currentTarget.value }).run()}>
                <option value="auto">Direction</option><option value="ltr">LTR</option><option value="rtl">RTL</option>
              </select>
              <select aria-label="Line spacing" value={editor.getAttributes(editor.isActive('heading') ? 'heading' : 'paragraph').lineHeight ?? ''} disabled={!editable} onChange={(event) => editor.chain().focus().updateAttributes(editor.isActive('heading') ? 'heading' : 'paragraph', { lineHeight: event.currentTarget.value || null }).run()}>
                <option value="">Line spacing</option><option value="1">Single</option><option value="1.15">1.15</option><option value="1.5">1.5</option><option value="2">Double</option>
              </select>
              <select aria-label="Paragraph spacing" value={String(editor.getAttributes(editor.isActive('heading') ? 'heading' : 'paragraph').paragraphSpacing ?? '')} disabled={!editable} onChange={(event) => editor.chain().focus().updateAttributes(editor.isActive('heading') ? 'heading' : 'paragraph', { paragraphSpacing: event.currentTarget.value === '' ? null : Number(event.currentTarget.value) }).run()}>
                <option value="">Paragraph spacing</option><option value="0">None</option><option value="8">Compact</option><option value="16">Normal</option><option value="24">Wide</option><option value="32">Extra wide</option>
              </select>
            </div>
            <div className="toolbar-group" role="group" aria-label="Block shading and borders">
              <select aria-label="Block shading" value={editor.getAttributes(editor.isActive('heading') ? 'heading' : 'paragraph').shading ?? ''} disabled={!editable} onChange={(event) => editor.chain().focus().updateAttributes(editor.isActive('heading') ? 'heading' : 'paragraph', { shading: event.currentTarget.value || null }).run()}>
                <option value="">Block shading</option><option value="#f2e9ff">Lavender</option><option value="#f8e7ef">Rose</option><option value="#f4e8cf">Warm</option><option value="#e3eff5">Sky</option><option value="#e3f2e9">Mint</option>
              </select>
              <ToolbarButton title={`Borders: ${editor.getAttributes(editor.isActive('heading') ? 'heading' : 'paragraph').borderStyle ?? 'none'}`} label="▱" disabled={!editable} active={(editor.getAttributes(editor.isActive('heading') ? 'heading' : 'paragraph').borderStyle ?? 'none') !== 'none'} onClick={() => {
                const type = editor.isActive('heading') ? 'heading' : 'paragraph';
                const current = editor.getAttributes(type).borderStyle ?? 'none';
                const next = current === 'none' ? 'bottom' : current === 'bottom' ? 'box' : 'none';
                editor.chain().focus().updateAttributes(type, { borderStyle: next }).run();
              }} />
            </div>
          </div>
        )}
      </div>      <EditorContent editor={editor} className="editor-page" />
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
            const attrs: ImageFigureAttrs = { src: asset.src, alt: asset.name, caption: '', alignment: 'center', width: '100%', layout: 'inline', edition: 'both', printGrayscale: false, storagePath: asset.storagePath };
            if (editor.chain().focus().insertContent({ type: 'imageFigure', attrs }).run()) setShowMediaGallery(false);
          }}
          onDelete={onDeleteMediaAsset}
        />
      )}
    </main>
  );
}
