import type { Editor } from '@tiptap/core';
import type { EditorView } from '@tiptap/pm/view';
import type { ImageFigureAttrs } from '../types/studio';
import { imageFigureNodeName } from './imageFigure';
import { supabase } from '../lib/supabase';
import { uploadStudioImage } from '../lib/storage';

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
    layout: 'inline',
    edition: 'both',
    printGrayscale: false,
    storagePath: null,
    offsetX: 0,
    offsetY: 0,
  };
}

export async function imageAttrsFromFileForOwner(file: File, ownerId?: string) {
  const localAttrs = imageAttrsFromFile(file);
  if (!supabase || !ownerId) return localAttrs;

  try {
    const upload = await uploadStudioImage(file, ownerId);
    // The cloud path replaces the temporary preview, so release the preview
    // immediately instead of waiting for the document registry to see it.
    revokeImageObjectUrl(localAttrs.src);
    return { ...localAttrs, src: upload.src, storagePath: upload.storagePath };
  } catch (error) {
    revokeImageObjectUrl(localAttrs.src);
    throw error;
  }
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

export async function insertImageFiles(editor: Editor, files: File[], ownerId?: string) {
  for (const file of files) {
    const attrs = await imageAttrsFromFileForOwner(file, ownerId);
    const inserted = editor.chain().focus().insertContent({ type: imageFigureNodeName, attrs }).run();
    if (!inserted) revokeImageObjectUrl(attrs.src);
  }
}

export async function insertImageFilesAtView(view: EditorView, files: File[], position?: number, ownerId?: string) {
  let insertionPos = position;
  for (const file of files) {
    const nodeType = view.state.schema.nodes[imageFigureNodeName];
    if (!nodeType) return;
    const attrs = await imageAttrsFromFileForOwner(file, ownerId);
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
  }
}
