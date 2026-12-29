import type { Editor } from '@tiptap/core';
import type { EditorView } from '@tiptap/pm/view';
import type { ImageFigureAttrs } from '../types/studio';
import { imageFigureNodeName } from './imageFigure';

export function isImageFile(file: File) {
  return file.type.startsWith('image/');
}

export function imageAttrsFromFile(file: File): ImageFigureAttrs {
  const filename = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
  return {
    src: URL.createObjectURL(file),
    alt: filename || 'Manuscript image',
    caption: '',
    alignment: 'center',
    width: '100%',
  };
}

export function revokeImageObjectUrl(src: string) {
  if (src.startsWith('blob:')) URL.revokeObjectURL(src);
}

export function imageFilesFromList(files: FileList | File[] | null | undefined) {
  return Array.from(files ?? []).filter(isImageFile);
}

export function imageFilesFromDataTransfer(dataTransfer: DataTransfer | null | undefined) {
  const files = imageFilesFromList(dataTransfer?.files);
  if (files.length) return files;

  return Array.from(dataTransfer?.items ?? [])
    .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
    .map((item) => item.getAsFile())
    .filter((file): file is File => file !== null)
    .filter(isImageFile);
}

export function insertImageFiles(editor: Editor, files: File[]) {
  files.forEach((file) => {
    const attrs = imageAttrsFromFile(file);
    const inserted = editor.chain().focus().insertContent({ type: imageFigureNodeName, attrs }).run();
    if (!inserted) revokeImageObjectUrl(attrs.src);
  });
}

export function insertImageFilesAtView(view: EditorView, files: File[], position?: number) {
  let insertionPos = position;
  files.forEach((file) => {
    const nodeType = view.state.schema.nodes[imageFigureNodeName];
    if (!nodeType) return;
    const attrs = imageAttrsFromFile(file);
    try {
      const node = nodeType.create(attrs);
      const transaction = insertionPos === undefined
        ? view.state.tr.replaceSelectionWith(node)
        : view.state.tr.insert(insertionPos, node);
      view.dispatch(transaction.scrollIntoView());
      if (insertionPos !== undefined) insertionPos += node.nodeSize;
    } catch {
      revokeImageObjectUrl(attrs.src);
    }
  });
}
