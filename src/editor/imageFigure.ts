import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { ImageFigureView } from '../components/ImageFigureView';
import type { ImageAlignment, ImageEdition, ImageFigureAttrs, ImageLayout, ImageWidth } from '../types/studio';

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
      layout: { default: 'inline' as ImageLayout },
      edition: { default: 'both' as ImageEdition },
      printGrayscale: { default: false },
      storagePath: { default: null },
      offsetX: { default: 0 },
      offsetY: { default: 0 },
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
            layout: ['inline', 'full-bleed', 'separate-page', 'wrap-left', 'wrap-right'].includes(figure.dataset.layout ?? '') ? figure.dataset.layout as ImageLayout : 'inline',
            edition: ['both', 'ebook', 'print'].includes(figure.dataset.edition ?? '') ? figure.dataset.edition as ImageEdition : 'both',
            printGrayscale: figure.dataset.printGrayscale === 'true',
            storagePath: figure.dataset.storagePath ?? null,
            offsetX: Number.isFinite(Number(figure.dataset.offsetX)) ? Number(figure.dataset.offsetX) : 0,
            offsetY: Number.isFinite(Number(figure.dataset.offsetY)) ? Number(figure.dataset.offsetY) : 0,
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
        'data-layout': attrs.layout,
        'data-edition': attrs.edition,
        'data-print-grayscale': attrs.printGrayscale ? 'true' : 'false',
        'data-offset-x': attrs.offsetX ?? 0,
        'data-offset-y': attrs.offsetY ?? 0,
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
