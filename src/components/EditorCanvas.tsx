import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import Typography from '@tiptap/extension-typography';
import { Slice } from '@tiptap/pm/model';
import type { JSONContent } from '@tiptap/core';
import type { Chapter, StudioMode } from '../types/studio';
import { countDocumentWords } from '../editor/document';
import { normalizePastedText, sanitizePastedHtml } from '../editor/pasteScrubber';
import { DevicePreview } from './DevicePreview';

interface EditorCanvasProps {
  chapter: Chapter;
  mode: StudioMode;
  onDocumentChange: (chapterId: string, content: JSONContent, wordCount: number) => void;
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

export function EditorCanvas({ chapter, mode, onDocumentChange }: EditorCanvasProps) {
  const editor = useEditor({
    extensions: [
      StarterKit,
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
    },
    onUpdate: ({ editor: currentEditor }) => {
      const content = currentEditor.getJSON();
      onDocumentChange(chapter.id, content, countDocumentWords(content));
    },
  });

  if (mode === 'preview') {
    return (
      <main className="studio-canvas studio-canvas-preview">
        <div className="canvas-heading">
          <div><span className="studio-overline">Live device preview</span><h1>{chapter.title}</h1></div>
          <span className="canvas-badge">Reader view</span>
        </div>
        <DevicePreview />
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

  const blockType = editor.isActive('heading', { level: 1 })
    ? 'heading-1'
    : editor.isActive('heading', { level: 2 })
      ? 'heading-2'
      : 'paragraph';

  return (
    <main className="studio-canvas">
      <div className="canvas-heading">
        <div>
          <div className="canvas-breadcrumb"><span>{chapter.section === 'body' ? 'Body' : chapter.section.replace('-', ' ')}</span><b>›</b><span>{chapter.title}</span></div>
          <h1>{chapter.title}</h1>
        </div>
        <div className="canvas-heading-actions"><button type="button" aria-label="Typography settings">Aa</button><button type="button" aria-label="More editor options">•••</button></div>
      </div>
      <div className="editor-toolbar" aria-label="Formatting toolbar">
        <select
          aria-label="Text style"
          value={blockType}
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
        <ToolbarButton label={<b>B</b>} active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()} />
        <ToolbarButton label={<i>I</i>} active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()} />
        <span className="toolbar-divider" />
        <ToolbarButton label="❝" active={editor.isActive('blockquote')} onClick={() => editor.chain().focus().toggleBlockquote().run()} />
        <ToolbarButton label="•☷" active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()} />
        <ToolbarButton label="1☷" active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()} />
        <span className="toolbar-divider" />
        <ToolbarButton label="↶" disabled={!editor.can().chain().focus().undo().run()} onClick={() => editor.chain().focus().undo().run()} />
        <ToolbarButton label="↷" disabled={!editor.can().chain().focus().redo().run()} onClick={() => editor.chain().focus().redo().run()} />
        <span className="toolbar-divider" />
        <button className="suggesting-active" disabled type="button" title="Track Changes will be added in the collaboration phase"><span className="suggest-dot" /> Suggesting</button>
      </div>
      <EditorContent editor={editor} className="editor-page" />
      <div className="editor-footer"><span>⌘ Enter to insert a scene break</span><span>Autosave is ready</span></div>
    </main>
  );
}
