import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { ImageFigureView } from '../components/ImageFigureView';
import type { ImageAlignment, ImageFigureAttrs, ImageWidth } from '../types/studio';

export const imageFigureNodeName = 'imageFigure';

export const ImageFigure = Node.create({
  name: imageFigureNodeName,
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,
  isolating: true,

  addAttributes() {
    return {
      src: { default: '' },
      alt: { default: '' },
      caption: { default: '' },
      alignment: { default: 'center' as ImageAlignment },
      width: { default: '100%' as ImageWidth },
      storagePath: { default: null },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'figure[data-image-figure]',
        getAttrs: (element) => {
          const figure = element as HTMLElement;
          const image = figure.querySelector('img');
          const caption = figure.querySelector('figcaption');
          return {
            src: image?.getAttribute('src') ?? '',
            alt: image?.getAttribute('alt') ?? '',
            caption: caption?.textContent ?? '',
            alignment: ['left', 'center', 'right'].includes(figure.dataset.alignment ?? '') ? figure.dataset.alignment as ImageAlignment : 'center',
            width: ['50%', '75%', '100%'].includes(figure.dataset.width ?? '') ? figure.dataset.width as ImageWidth : '100%',
            storagePath: figure.dataset.storagePath ?? null,
          } satisfies ImageFigureAttrs;
        },
      },
    ];
  },

  renderHTML({ node }) {
    const attrs = node.attrs as ImageFigureAttrs;
    return [
      'figure',
      mergeAttributes({
        'data-image-figure': '',
        'data-alignment': attrs.alignment,
        'data-width': attrs.width,
        ...(attrs.storagePath ? { 'data-storage-path': attrs.storagePath } : {}),
      }),
      ['img', { src: attrs.src, alt: attrs.alt }],
      ['figcaption', attrs.caption],
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageFigureView);
  },
});
