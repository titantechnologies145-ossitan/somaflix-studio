import { Node, mergeAttributes } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { ShapeFigureView } from '../components/ShapeFigureView';
import { normalizeShapeAttrs, shapeSvgDomSpec } from './shapes';
import type { ShapeFigureAttrs } from '../types/studio';

export const shapeFigureNodeName = 'shapeFigure';

export const ShapeFigure = Node.create({
  name: shapeFigureNodeName,
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,
  isolating: true,

  addAttributes() {
    return {
      shape: { default: 'rectangle' },
      width: { default: 260 },
      height: { default: 150 },
      fill: { default: '#4777ca' },
      gradientEnd: { default: '#315eaa' },
      fillMode: { default: 'solid' },
      outline: { default: '#315eaa' },
      outlineWidth: { default: 2 },
      outlineStyle: { default: 'solid' },
      shadow: { default: false },
      preset: { default: 'solid-blue' },
      layout: { default: 'inline' },
      offsetX: { default: 0 },
      offsetY: { default: 0 },
    };
  },

  parseHTML() {
    return [{
      tag: 'figure[data-shape-figure]',
      getAttrs: (element) => {
        const figure = element as HTMLElement;
        return normalizeShapeAttrs({
          shape: figure.dataset.shape,
          width: Number(figure.dataset.width),
          height: Number(figure.dataset.height),
          fill: figure.dataset.fill,
          gradientEnd: figure.dataset.gradientEnd,
          fillMode: figure.dataset.fillMode,
          outline: figure.dataset.outline,
          outlineWidth: Number(figure.dataset.outlineWidth),
          outlineStyle: figure.dataset.outlineStyle,
          shadow: figure.dataset.shadow === 'true',
          preset: figure.dataset.preset,
          layout: figure.dataset.layout,
          offsetX: Number(figure.dataset.offsetX),
          offsetY: Number(figure.dataset.offsetY),
        }) satisfies ShapeFigureAttrs;
      },
    }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const attrs = normalizeShapeAttrs(node.attrs);
    return [
      'figure',
      mergeAttributes(HTMLAttributes, {
        'data-shape-figure': '',
        'data-shape': attrs.shape,
        'data-width': attrs.width,
        'data-height': attrs.height,
        'data-fill': attrs.fill,
        'data-gradient-end': attrs.gradientEnd,
        'data-fill-mode': attrs.fillMode,
        'data-outline': attrs.outline,
        'data-outline-width': attrs.outlineWidth,
        'data-outline-style': attrs.outlineStyle,
        'data-shadow': attrs.shadow ? 'true' : 'false',
        'data-preset': attrs.preset,
        'data-layout': attrs.layout,
        'data-offset-x': attrs.offsetX,
        'data-offset-y': attrs.offsetY,
      }),
      shapeSvgDomSpec(attrs.shape, attrs),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(ShapeFigureView);
  },
});
