import type { ChangeEvent, MouseEvent } from 'react';
import { NodeViewWrapper } from '@tiptap/react';
import type { ReactNodeViewProps } from '@tiptap/react';
import type { ImageAlignment, ImageEdition, ImageFigureAttrs, ImageLayout, ImageWidth } from '../types/studio';

function stopEditorSelection(event: MouseEvent) {
  event.stopPropagation();
}

export function ImageFigureView({ node, selected, updateAttributes }: ReactNodeViewProps) {
  const attrs = node.attrs as ImageFigureAttrs;
  const layout = attrs.layout ?? 'inline';
  const edition = attrs.edition ?? 'both';
  const printGrayscale = attrs.printGrayscale ?? false;

  const updateTextAttribute = (attribute: 'alt' | 'caption') => (event: ChangeEvent<HTMLInputElement>) => {
    updateAttributes({ [attribute]: event.currentTarget.value });
  };

  return (
    <NodeViewWrapper
      as="figure"
      className={`image-figure-node ${selected ? 'is-selected' : ''}`}
      data-alignment={attrs.alignment}
      data-image-figure
      data-layout={layout}
      data-edition={edition}
      data-print-grayscale={printGrayscale ? 'true' : 'false'}
      data-width={attrs.width}
    >
      <img src={attrs.src} alt={attrs.alt} draggable={false} style={{ width: attrs.width }} />
      <figcaption data-empty={!attrs.caption}>{attrs.caption}</figcaption>
      {selected && (
        <div className="image-inline-toolbar" contentEditable={false} onMouseDown={stopEditorSelection}>
          <label>
            <span>Alt text</span>
            <input aria-label="Image alt text" value={attrs.alt} onChange={updateTextAttribute('alt')} placeholder="Describe the image" />
          </label>
          <label>
            <span>Caption</span>
            <input aria-label="Image caption" value={attrs.caption} onChange={updateTextAttribute('caption')} placeholder="Add a caption" />
          </label>
          <label>
            <span>Align</span>
            <select aria-label="Image alignment" value={attrs.alignment} onChange={(event) => updateAttributes({ alignment: event.currentTarget.value as ImageAlignment })}>
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="right">Right</option>
            </select>
          </label>
          <label>
            <span>Width</span>
            <select aria-label="Image width" value={attrs.width} onChange={(event) => updateAttributes({ width: event.currentTarget.value as ImageWidth })}>
              <option value="50%">50%</option>
              <option value="75%">75%</option>
              <option value="100%">100%</option>
            </select>
          </label>
          <label>
            <span>Flow</span>
            <select aria-label="Image flow" value={layout} onChange={(event) => updateAttributes({ layout: event.currentTarget.value as ImageLayout })}>
              <option value="inline">Inline</option>
              <option value="full-bleed">Full bleed</option>
              <option value="separate-page">Separate page</option>
              <option value="wrap-left">Wrap left</option>
              <option value="wrap-right">Wrap right</option>
            </select>
          </label>
          <label>
            <span>Edition</span>
            <select aria-label="Image edition" value={edition} onChange={(event) => updateAttributes({ edition: event.currentTarget.value as ImageEdition })}>
              <option value="both">Both</option>
              <option value="ebook">E-Book only</option>
              <option value="print">Print only</option>
            </select>
          </label>
          <label className="image-grayscale-toggle">
            <span>Print treatment</span>
            <span><input aria-label="Grayscale in print" checked={printGrayscale} onChange={(event) => updateAttributes({ printGrayscale: event.currentTarget.checked })} type="checkbox" /> Grayscale in print</span>
          </label>
        </div>
      )}
    </NodeViewWrapper>
  );
}
