import type { JSONContent } from '@tiptap/core';

/** Count words from the plain text represented by a Tiptap JSON document. */
export function countWords(value: string) {
  const normalized = value.trim();
  return normalized ? normalized.split(/\s+/).length : 0;
}

const blockNodeTypes = new Set([
  'blockquote',
  'bulletList',
  'codeBlock',
  'heading',
  'horizontalRule',
  'imageFigure',
  'listItem',
  'orderedList',
  'paragraph',
]);

function collectText(node: JSONContent): string {
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'hardBreak') return '\n';

  const ownText = node.type === 'imageFigure' && typeof node.attrs?.caption === 'string' ? node.attrs.caption : '';
  const nestedText = node.content?.map(collectText).join('') ?? '';
  const text = `${ownText}${nestedText}`;
  return blockNodeTypes.has(node.type ?? '') ? `${text}\n` : text;
}

export function countDocumentWords(document: JSONContent) {
  return countWords(collectText(document));
}

const text = (value: string): JSONContent => ({ type: 'text', text: value });

export function createChapterDocument(title: string, paragraphs: string[], kicker = 'CHAPTER ONE'): JSONContent {
  return {
    type: 'doc',
    content: [
      { type: 'paragraph', content: [text(kicker)] },
      { type: 'heading', attrs: { level: 2 }, content: [text(title)] },
      ...paragraphs.map((paragraph) => ({ type: 'paragraph', content: [text(paragraph)] })),
    ],
  };
}
