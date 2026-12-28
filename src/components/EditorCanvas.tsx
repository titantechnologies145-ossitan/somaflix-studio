import type { Chapter, StudioMode } from '../types/studio';
import { DevicePreview } from './DevicePreview';

interface EditorCanvasProps {
  chapter: Chapter;
  mode: StudioMode;
  onWordCountChange: (count: number) => void;
}

const starterText = `Every meaningful story starts quietly. Before the world notices, there is only an idea and the courage to follow it.\n\nThat first spark is easy to dismiss. It is also where everything begins.`;

function countWords(value: string) {
  return value.trim() ? value.trim().split(/\s+/).length : 0;
}

export function EditorCanvas({ chapter, mode, onWordCountChange }: EditorCanvasProps) {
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

  return (
    <main className="studio-canvas">
      <div className="canvas-heading">
        <div>
          <div className="canvas-breadcrumb"><span>Body</span><b>›</b><span>{chapter.title}</span></div>
          <h1>{chapter.title}</h1>
        </div>
        <div className="canvas-heading-actions"><button type="button">Aa</button><button type="button">•••</button></div>
      </div>
      <div className="editor-toolbar" aria-label="Formatting toolbar">
        <select defaultValue="Paragraph" aria-label="Text style"><option>Paragraph</option><option>Heading 1</option><option>Heading 2</option></select>
        <span className="toolbar-divider" />
        <button type="button"><b>B</b></button><button type="button"><i>I</i></button><button type="button">U</button>
        <span className="toolbar-divider" />
        <button type="button">≡</button><button type="button">☷</button><button type="button">❝</button>
        <span className="toolbar-divider" />
        <button className="suggesting-active" type="button"><span className="suggest-dot" /> Suggesting</button>
      </div>
      <article
        className="editor-page"
        contentEditable
        suppressContentEditableWarning
        onInput={(event) => onWordCountChange(countWords(event.currentTarget.textContent || ''))}
        spellCheck
        data-editor-canvas="tiptap-ready"
      >
        <p className="editor-kicker">CHAPTER ONE</p>
        <h2>{chapter.title}</h2>
        {starterText.split('\n\n').map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
        <p className="editor-caret-line"><span className="editor-caret" /> </p>
      </article>
      <div className="editor-footer"><span>⌘ Enter to insert a scene break</span><span>Autosave is ready</span></div>
    </main>
  );
}
