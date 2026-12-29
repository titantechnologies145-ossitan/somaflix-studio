import { useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import Typography from '@tiptap/extension-typography';
import { Slice } from '@tiptap/pm/model';
import type { JSONContent } from '@tiptap/core';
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
  active = false,
  disabled = false,
  onClick,
}: {
  label: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button className={active ? 'is-active' : ''} disabled={disabled} onClick={onClick} type="button">
      {label}
    </button>
  );
}

export function EditorCanvas({ chapter, mode, onDocumentChange, onStatusChange, ownerId, mediaAssets, mediaLoading, mediaError, onRefreshMediaAssets, onDeleteMediaAsset }: EditorCanvasProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [showMediaGallery, setShowMediaGallery] = useState(false);
  const editable = chapter.status !== 'locked';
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
        <select
          aria-label="Text style"
          value={blockType}
          disabled={!editable}
          onChange={(event) => {
            const value = event.currentTarget.value;
            if (value === 'paragraph') {
              editor.chain().focus().setParagraph().run();
            } else {
              editor.chain().focus().toggleHeading({ level: Number(value.at(-1)) as 1 | 2 }).run();
            }
          }}
        >
          <option value="paragraph">Paragraph</option>
          <option value="heading-1">Heading 1</option>
          <option value="heading-2">Heading 2</option>
        </select>
        <span className="toolbar-divider" />
        <ToolbarButton disabled={!editable} label={<b>B</b>} active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()} />
        <ToolbarButton disabled={!editable} label={<i>I</i>} active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()} />
        <span className="toolbar-divider" />
        <ToolbarButton disabled={!editable} label="❝" active={editor.isActive('blockquote')} onClick={() => editor.chain().focus().toggleBlockquote().run()} />
        <ToolbarButton disabled={!editable} label="•☷" active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()} />
        <ToolbarButton disabled={!editable} label="1☷" active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()} />
        <span className="toolbar-divider" />
        <ToolbarButton label="↶" disabled={!editable || !editor.can().chain().focus().undo().run()} onClick={() => editor.chain().focus().undo().run()} />
        <ToolbarButton label="↷" disabled={!editable || !editor.can().chain().focus().redo().run()} onClick={() => editor.chain().focus().redo().run()} />
        <span className="toolbar-divider" />
        <button className="image-insert-button" disabled={!editable} type="button" onClick={() => fileInputRef.current?.click()}><span aria-hidden="true">▧</span> Image</button>
        <button className="image-gallery-button" type="button" onClick={() => setShowMediaGallery(true)}><span aria-hidden="true">▦</span> Gallery</button>
        <input ref={fileInputRef} className="image-file-input" type="file" accept="image/*" multiple onChange={handleFileSelection} />
        <span className="toolbar-divider" />
        <button className="suggesting-active" disabled type="button" title="Track Changes will be added in the collaboration phase"><span className="suggest-dot" /> Suggesting</button>
      </div>
      <EditorContent editor={editor} className="editor-page" />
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
