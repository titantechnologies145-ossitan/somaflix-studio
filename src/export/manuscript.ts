import type { JSONContent } from '@tiptap/core';
import type { Chapter, ImageFigureAttrs } from '../types/studio';
import { normalizeShapeAttrs, shapeSvgMarkup } from '../editor/shapes';

export interface ImageAsset {
  href: string;
  mediaType: string;
  data: Uint8Array;
}

export interface ManuscriptRenderOptions {
  assets?: Map<string, ImageAsset>;
  imagePrefix?: string;
  edition?: 'ebook' | 'print';
  gradientText?: 'solid' | 'css';
}

export function escapeXml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function safeLanguage(language: string) {
  return /^[a-z]{2,8}(?:-[A-Z][a-z]{1,7})?$/.test(language) ? language : 'en';
}

export function safeMediaType(value: string | null | undefined, source: string) {
  const fromResponse = value?.toLowerCase().split(';')[0].trim() ?? '';
  if (fromResponse.startsWith('image/')) return fromResponse;
  const extension = source.split('?')[0].split('.').pop()?.toLowerCase();
  if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg';
  if (extension === 'gif') return 'image/gif';
  if (extension === 'webp') return 'image/webp';
  return 'image/png';
}

export function extensionForMediaType(mediaType: string) {
  if (mediaType === 'image/jpeg') return 'jpg';
  if (mediaType === 'image/gif') return 'gif';
  if (mediaType === 'image/webp') return 'webp';
  if (mediaType === 'image/svg+xml') return 'svg';
  return 'png';
}

export function orderedChapters(chapters: Chapter[]) {
  const sectionOrder = { 'front-matter': 0, body: 1, 'back-matter': 2 } as const;
  return chapters
    .map((chapter, index) => ({ chapter, index }))
    .sort((a, b) => sectionOrder[a.chapter.section] - sectionOrder[b.chapter.section] || a.index - b.index)
    .map(({ chapter }) => chapter);
}

export function normalizeImageAttrs(node: JSONContent): ImageFigureAttrs {
  const attrs = (node.attrs ?? {}) as Partial<ImageFigureAttrs>;
  return {
    src: typeof attrs.src === 'string' ? attrs.src : '',
    alt: typeof attrs.alt === 'string' ? attrs.alt : '',
    caption: typeof attrs.caption === 'string' ? attrs.caption : '',
    alignment: attrs.alignment === 'left' || attrs.alignment === 'right' ? attrs.alignment : 'center',
    width: attrs.width === '50%' || attrs.width === '75%' ? attrs.width : '100%',
    layout: attrs.layout === 'full-bleed' || attrs.layout === 'separate-page' || attrs.layout === 'wrap-left' || attrs.layout === 'wrap-right' ? attrs.layout : 'inline',
    edition: attrs.edition === 'ebook' || attrs.edition === 'print' ? attrs.edition : 'both',
    printGrayscale: attrs.printGrayscale === true,
    storagePath: typeof attrs.storagePath === 'string' ? attrs.storagePath : null,
    offsetX: Number.isFinite(Number(attrs.offsetX)) ? Number(attrs.offsetX) : 0,
    offsetY: Number.isFinite(Number(attrs.offsetY)) ? Number(attrs.offsetY) : 0,
  };
}

export type ManuscriptEdition = 'ebook' | 'print';

export function isImageIncluded(attrs: ImageFigureAttrs, edition: ManuscriptEdition) {
  return attrs.edition === 'both' || attrs.edition === edition;
}

function collectImageSources(node: JSONContent, sources: Set<string>, edition: ManuscriptEdition) {
  if (node.type === 'imageFigure') {
    const attrs = normalizeImageAttrs(node);
    if (isImageIncluded(attrs, edition) && attrs.src) sources.add(attrs.src);
  }
  node.content?.forEach((child) => collectImageSources(child, sources, edition));
}

export async function loadImageAssets(chapters: Chapter[], edition: ManuscriptEdition) {
  const sources = new Set<string>();
  chapters.forEach((chapter) => collectImageSources(chapter.content, sources, edition));
  const assets = new Map<string, ImageAsset>();
  let imageIndex = 0;
  for (const source of sources) {
    try {
      const response = await fetch(source);
      if (!response.ok) continue;
      const mediaType = safeMediaType(response.headers.get('content-type'), source);
      const data = new Uint8Array(await response.arrayBuffer());
      assets.set(source, { href: `images/image-${imageIndex}.${extensionForMediaType(mediaType)}`, mediaType, data });
      imageIndex += 1;
    } catch {
      // Expired object URLs remain represented by their alt text/caption in exports.
    }
  }
  return assets;
}

function safeFormatColor(value: unknown) {
  return typeof value === 'string' && /^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(value) ? value.toLowerCase() : null;
}

function safeFontFamily(value: unknown) {
  if (typeof value !== 'string') return null;
  const normalized = value.replace(/^['"]|['"]$/g, '').trim();
  return /^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,63}$/u.test(normalized) ? normalized : null;
}

function safeTextGradient(value: unknown) {
  if (typeof value !== 'string') return null;
  const match = value.trim().match(/^linear-gradient\(\s*(\d{1,3})deg\s*,\s*(#[\da-f]{6})\s*,\s*(#[\da-f]{6})\s*\)$/i);
  if (!match || Number(match[1]) > 359) return null;
  return `linear-gradient(${Number(match[1])}deg, ${match[2].toLowerCase()}, ${match[3].toLowerCase()})`;
}

function safeFontSize(value: unknown) {
  if (typeof value !== 'string') return null;
  const match = value.trim().match(/^(\d{1,2})(px|pt)$/i);
  const size = match ? Number(match[1]) : 0;
  return match && size >= 8 && size <= 72 ? `${size}${match[2].toLowerCase()}` : null;
}

function renderMarks(value: string, marks: JSONContent['marks'], options: ManuscriptRenderOptions) {
  return (marks ?? []).reduce((html, mark) => {
    switch (mark.type) {
      case 'bold': return `<strong>${html}</strong>`;
      case 'italic': return `<em>${html}</em>`;
      case 'underline': return `<u>${html}</u>`;
      case 'strike': return `<del>${html}</del>`;
      case 'superscript': return `<sup>${html}</sup>`;
      case 'subscript': return `<sub>${html}</sub>`;
      case 'code': return `<code>${html}</code>`;
      case 'highlight': {
        const color = safeFormatColor(mark.attrs?.color) ?? '#f3d36b';
        return `<mark style="background-color: ${color}">${html}</mark>`;
      }
      case 'outlinedText': {
        const color = safeFormatColor(mark.attrs?.color) ?? '#8a45c4';
        return `<span class="somaflix-outlined" style="-webkit-text-stroke: 1px ${color}; paint-order: stroke fill">${html}</span>`;
      }
      case 'textStyle': {
        const attrs = mark.attrs ?? {};
        const family = safeFontFamily(attrs.fontFamily);
        const size = safeFontSize(attrs.fontSize);
        const gradient = safeTextGradient(attrs.gradient);
        const color = safeFormatColor(attrs.color) ?? gradient?.match(/#[\da-f]{6}/i)?.[0] ?? null;
        const background = safeFormatColor(attrs.backgroundColor);
        const styles = [
          family ? `font-family: '${family}'` : null,
          size ? `font-size: ${size}` : null,
          color ? `color: ${color}` : null,
          gradient && options.gradientText === 'css' ? `background-image: ${gradient}` : null,
          background ? `background-color: ${background}` : null,
        ].filter(Boolean).join('; ');
        if (!styles) return html;
        const gradientClass = gradient && options.gradientText === 'css' ? ' class="somaflix-gradient-text"' : '';
        return `<span${gradientClass} style="${escapeXml(styles)}">${html}</span>`;
      }
      case 'link': {
        const href = typeof mark.attrs?.href === 'string' && /^(https?:|mailto:)/i.test(mark.attrs.href) ? mark.attrs.href : '#';
        return `<a href="${escapeXml(href)}">${html}</a>`;
      }
      default: return html;
    }
  }, value);
}

function renderBlockAttrs(attrs: Record<string, unknown> | null | undefined) {
  if (!attrs) return '';
  const styles: string[] = [];
  const alignment = attrs.textAlign;
  if (alignment === 'left' || alignment === 'center' || alignment === 'right' || alignment === 'justify') styles.push(`text-align: ${alignment}`);
  const lineHeight = attrs.lineHeight;
  if (lineHeight === '1' || lineHeight === '1.15' || lineHeight === '1.5' || lineHeight === '2') styles.push(`line-height: ${lineHeight}`);
  const spacing = attrs.paragraphSpacing === null || attrs.paragraphSpacing === undefined ? NaN : Number(attrs.paragraphSpacing);
  if (Number.isInteger(spacing) && spacing >= 0 && spacing <= 48) styles.push(`margin-block-end: ${spacing}px`);
  const shading = safeFormatColor(attrs.shading);
  if (shading) styles.push(`background-color: ${shading}`);
  if (attrs.borderStyle === 'bottom') styles.push('border-bottom: 1px solid #9b63c8', 'padding-bottom: .25em');
  if (attrs.borderStyle === 'box') styles.push('border: 1px solid #9b63c8', 'border-radius: .25em', 'padding: .25em .4em');
  const indent = Number(attrs.indentLevel);
  if (Number.isInteger(indent) && indent > 0 && indent <= 8) styles.push(`margin-inline-start: ${indent * 1.5}em`);
  const direction = attrs.textDirection === 'rtl' || attrs.textDirection === 'ltr' ? attrs.textDirection : null;
  return `${styles.length ? ` style="${escapeXml(styles.join('; '))}"` : ''}${direction ? ` dir="${direction}"` : ''}`;
}
export function plainText(node: JSONContent): string {
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'hardBreak') return '\n';
  if (node.type === 'imageFigure') return typeof node.attrs?.caption === 'string' ? node.attrs.caption : '';
  return (node.content ?? []).map(plainText).join('');
}

export function hasLeadingChapterHeading(document: JSONContent, title: string) {
  const leadingNodes = document.type === 'doc' ? (document.content ?? []).slice(0, 4) : [];
  const normalizedTitle = title.trim().toLocaleLowerCase();
  return leadingNodes.some((node) => node.type === 'heading' && plainText(node).trim().toLocaleLowerCase() === normalizedTitle);
}

function renderInline(node: JSONContent, options: ManuscriptRenderOptions): string {
  if (node.type === 'text') return renderMarks(escapeXml(node.text ?? ''), node.marks, options);
  if (node.type === 'hardBreak') return '<br />';
  return renderChildren(node.content ?? [], options);
}

function imageFigureClass(attrs: ImageFigureAttrs) {
  return `image-figure align-${attrs.alignment} width-${attrs.width.replace('%', '')} layout-${attrs.layout}${attrs.printGrayscale ? ' print-grayscale' : ''}`;
}

function renderImageFigure(node: JSONContent, options: ManuscriptRenderOptions) {
  const attrs = normalizeImageAttrs(node);
  if (options.edition && !isImageIncluded(attrs, options.edition)) return '';
  const asset = options.assets?.get(attrs.src);
  const imageSrc = options.assets ? (asset ? `${options.imagePrefix ?? ''}${asset.href}` : '') : attrs.src;
  const image = imageSrc
    ? `<img src="${escapeXml(imageSrc)}" alt="${escapeXml(attrs.alt)}" />`
    : `<p class="image-unavailable">[Image: ${escapeXml(attrs.alt || 'Unavailable image')}]</p>`;
  const caption = attrs.caption ? `<figcaption>${escapeXml(attrs.caption)}</figcaption>` : '';
  return `<figure class="${imageFigureClass(attrs)}" style="transform:translate(${attrs.offsetX}px,${attrs.offsetY}px)">${image}${caption}</figure>`;
}

function renderShapeFigure(node: JSONContent) {
  const attrs = normalizeShapeAttrs(node.attrs);
  const layout = attrs.layout === 'wrap-left' || attrs.layout === 'wrap-right' || attrs.layout === 'separate-page' ? attrs.layout : 'inline';
  const svg = shapeSvgMarkup(attrs.shape, attrs, attrs.width, attrs.height);
  return `<figure class="shape-figure layout-${layout}" style="width:${attrs.width}px;height:${attrs.height}px;transform:translate(${attrs.offsetX}px,${attrs.offsetY}px)">${svg}</figure>`;
}

export function renderNode(node: JSONContent, options: ManuscriptRenderOptions = {}): string {
  switch (node.type) {
    case 'doc': return renderChildren(node.content ?? [], options);
    case 'paragraph': return `<p${renderBlockAttrs(node.attrs)}>${renderChildren(node.content ?? [], options)}</p>`;
    case 'heading': {
      const level = Math.min(6, Math.max(1, Number(node.attrs?.level) || 1));
      return `<h${level}${renderBlockAttrs(node.attrs)}>${renderChildren(node.content ?? [], options)}</h${level}>`;
    }
    case 'blockquote': return `<blockquote>${renderChildren(node.content ?? [], options)}</blockquote>`;
    case 'bulletList': return `<ul>${renderChildren(node.content ?? [], options)}</ul>`;
    case 'orderedList': return `<ol>${renderChildren(node.content ?? [], options)}</ol>`;
    case 'listItem': return `<li>${renderChildren(node.content ?? [], options)}</li>`;
    case 'horizontalRule': return '<hr />';
    case 'imageFigure': return renderImageFigure(node, options);
    case 'shapeFigure': return renderShapeFigure(node);
    case 'text': return renderInline(node, options);
    case 'hardBreak': return '<br />';
    default: return renderChildren(node.content ?? [], options);
  }
}

export function renderChildren(nodes: JSONContent[], options: ManuscriptRenderOptions = {}) {
  return nodes.map((node) => renderNode(node, options)).join('');
}

export function safeFilename(title: string, extension: string) {
  const base = title.trim().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'somaflix-book';
  return `${base}.${extension}`;
}
