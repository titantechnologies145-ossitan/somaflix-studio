import {
  AlignmentType,
  BorderStyle,
  PageOrientation as DocxPageOrientation,
  Document,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  Packer,
  Paragraph,
  TextRun,
  UnderlineType,
} from 'docx';
import type { JSONContent } from '@tiptap/core';
import type { Chapter, PageOrientation as StudioPageOrientation } from '../types/studio';
import { normalizeShapeAttrs, shapeSvgMarkup } from '../editor/shapes';
import {
  hasLeadingChapterHeading,
  isImageIncluded,
  loadImageAssets,
  normalizeImageAttrs,
  orderedChapters,
  safeFilename,
  type ImageAsset,
} from './manuscript';

export interface DocxExportOptions {
  title: string;
  author: string;
  pageOrientation?: StudioPageOrientation;
  chapters: Chapter[];
}

type DocxImageType = 'jpg' | 'png' | 'gif' | 'bmp';

function imageType(mediaType: string): DocxImageType | null {
  if (mediaType === 'image/jpeg') return 'jpg';
  if (mediaType === 'image/gif') return 'gif';
  if (mediaType === 'image/bmp') return 'bmp';
  if (mediaType === 'image/png') return 'png';
  return null;
}

function safeDocxColor(value: unknown) {
  return typeof value === 'string' && /^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(value) ? value.slice(1).toUpperCase() : null;
}

function safeDocxFont(value: unknown) {
  if (typeof value !== 'string') return null;
  const normalized = value.replace(/^['"]|['"]$/g, '').trim();
  return /^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,63}$/u.test(normalized) ? normalized : null;
}

function textRuns(nodes: JSONContent[]): TextRun[] {
  const runs: TextRun[] = [];
  nodes.forEach((node) => {
    if (node.type === 'text') {
      const marks = node.marks ?? [];
      const textStyle = marks.find((mark) => mark.type === 'textStyle')?.attrs ?? {};
      const highlight = marks.find((mark) => mark.type === 'highlight')?.attrs?.color;
      const outlined = marks.some((mark) => mark.type === 'outlinedText');
      const fontSize = typeof textStyle.fontSize === 'string' ? textStyle.fontSize.match(/^(\d{1,2})(px|pt)$/i) : null;
      const size = fontSize ? Math.round(Number(fontSize[1]) * (fontSize[2].toLowerCase() === 'px' ? 1.5 : 2)) : undefined;
      const background = safeDocxColor(textStyle.backgroundColor) ?? safeDocxColor(highlight);
      runs.push(new TextRun({
        text: node.text ?? '',
        bold: marks.some((mark) => mark.type === 'bold') || outlined,
        italics: marks.some((mark) => mark.type === 'italic'),
        strike: marks.some((mark) => mark.type === 'strike'),
        underline: marks.some((mark) => mark.type === 'underline') ? { type: UnderlineType.SINGLE } : undefined,
        superScript: marks.some((mark) => mark.type === 'superscript'),
        subScript: marks.some((mark) => mark.type === 'subscript'),
        font: marks.some((mark) => mark.type === 'code') ? 'Consolas' : safeDocxFont(textStyle.fontFamily) ?? undefined,
        size: size && size >= 12 && size <= 108 ? size : undefined,
        // DOCX records the font name without embedding web fonts; readers use the installed font or their fallback.
        // Gradient fills fall back to their first solid color for broad OOXML compatibility.
        color: safeDocxColor(textStyle.color) ?? (typeof textStyle.gradient === 'string' ? safeDocxColor(textStyle.gradient.match(/#[\da-f]{6}/i)?.[0]) : null) ?? undefined,
        shading: background ? { fill: background } : undefined,
      }));
    } else if (node.type === 'hardBreak') {
      runs.push(new TextRun({ break: 1 }));
    } else if (node.type !== 'imageFigure') {
      runs.push(...textRuns(node.content ?? []));
    }
  });
  return runs;
}

function paragraphFormat(attrs: JSONContent['attrs'] = {}) {
  const alignment = attrs?.textAlign === 'center'
    ? AlignmentType.CENTER
    : attrs?.textAlign === 'right'
      ? AlignmentType.RIGHT
      : attrs?.textAlign === 'justify'
        ? AlignmentType.JUSTIFIED
        : attrs?.textAlign === 'left' ? AlignmentType.LEFT : undefined;
  const lineHeight = typeof attrs?.lineHeight === 'string' ? Number(attrs.lineHeight) : NaN;
  const paragraphSpacing = attrs?.paragraphSpacing === null || attrs?.paragraphSpacing === undefined ? NaN : Number(attrs.paragraphSpacing);
  const indentLevel = Number(attrs?.indentLevel);
  const shading = safeDocxColor(attrs?.shading);
  const border = attrs?.borderStyle === 'bottom'
    ? { bottom: { style: BorderStyle.SINGLE, size: 4, color: '9B63C8', space: 3 } }
    : attrs?.borderStyle === 'box'
      ? {
          top: { style: BorderStyle.SINGLE, size: 4, color: '9B63C8', space: 3 },
          bottom: { style: BorderStyle.SINGLE, size: 4, color: '9B63C8', space: 3 },
          left: { style: BorderStyle.SINGLE, size: 4, color: '9B63C8', space: 3 },
          right: { style: BorderStyle.SINGLE, size: 4, color: '9B63C8', space: 3 },
        }
      : undefined;
  return {
    alignment,
    bidirectional: attrs?.textDirection === 'rtl' ? true : undefined,
    spacing: {
      ...(Number.isInteger(paragraphSpacing) && paragraphSpacing >= 0 && paragraphSpacing <= 48 ? { after: paragraphSpacing * 15 } : {}),
      ...(lineHeight >= 1 && lineHeight <= 2 ? { line: Math.round(lineHeight * 240) } : {}),
    },
    indent: Number.isInteger(indentLevel) && indentLevel > 0 && indentLevel <= 8 ? { left: indentLevel * 360 } : undefined,
    shading: shading ? { fill: shading } : undefined,
    border,
  };
}
function headingLevel(level: number) {
  if (level <= 1) return HeadingLevel.HEADING_1;
  if (level === 2) return HeadingLevel.HEADING_2;
  if (level === 3) return HeadingLevel.HEADING_3;
  if (level === 4) return HeadingLevel.HEADING_4;
  if (level === 5) return HeadingLevel.HEADING_5;
  return HeadingLevel.HEADING_6;
}

function contentParagraph(content: JSONContent[], options: { quote?: boolean; bullet?: number; ordered?: number; attrs?: JSONContent['attrs'] } = {}) {
  return new Paragraph({
    ...paragraphFormat(options.attrs),
    children: textRuns(content),
    style: options.quote ? 'Quote' : undefined,
    indent: options.quote ? { left: 720 } : paragraphFormat(options.attrs).indent,
    bullet: options.ordered === undefined && options.bullet !== undefined ? { level: options.bullet } : undefined,
    numbering: options.ordered === undefined ? undefined : { reference: 'studio-ordered', level: options.ordered },
  });
}

async function imageDimensions(asset: ImageAsset) {
  const fallback = { width: 560, height: 364 };
  if (typeof createImageBitmap !== 'function') return fallback;
  try {
    const bitmap = await createImageBitmap(new Blob([asset.data.buffer as ArrayBuffer], { type: asset.mediaType }));
    const dimensions = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return dimensions;
  } catch {
    return fallback;
  }
}

async function listParagraphs(node: JSONContent, ordered: boolean, level: number, assets: Map<string, ImageAsset>): Promise<Paragraph[]> {
  const paragraphs: Paragraph[] = [];
  for (const item of node.content ?? []) {
    if (item.type !== 'listItem') continue;
    for (const block of item.content ?? []) {
      if (block.type === 'paragraph') paragraphs.push(contentParagraph(block.content ?? [], { ...(ordered ? { ordered: level } : { bullet: level }), attrs: block.attrs }));
      else if (block.type === 'bulletList') paragraphs.push(...await listParagraphs(block, false, level + 1, assets));
      else if (block.type === 'orderedList') paragraphs.push(...await listParagraphs(block, true, level + 1, assets));
      else paragraphs.push(...await blockParagraphs(block, assets));
    }
  }
  return paragraphs;
}

async function imageParagraphs(node: JSONContent, assets: Map<string, ImageAsset>): Promise<Paragraph[]> {
  const attrs = normalizeImageAttrs(node);
  if (!isImageIncluded(attrs, 'print')) return [];
  const asset = assets.get(attrs.src);
  const type = asset ? imageType(asset.mediaType) : null;
  if (!asset || !type) {
    return [new Paragraph({ pageBreakBefore: attrs.layout === 'separate-page', children: [new TextRun({ text: `[Image: ${attrs.alt || 'Unavailable image'}]`, italics: true, color: '6B6170' })] })];
  }
  const dimensions = await imageDimensions(asset);
  const width = 560 * Number.parseInt(attrs.width, 10) / 100;
  const height = Math.max(1, Math.round(width * dimensions.height / dimensions.width));
  return [
    new Paragraph({
      pageBreakBefore: attrs.layout === 'separate-page',
      alignment: attrs.alignment === 'left' ? AlignmentType.LEFT : attrs.alignment === 'right' ? AlignmentType.RIGHT : AlignmentType.CENTER,
      children: [new ImageRun({
        data: asset.data,
        type,
        transformation: { width, height },
        altText: { title: attrs.alt || 'Image', description: attrs.alt || 'Manuscript image' },
      })],
    }),
    ...(attrs.caption ? [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: attrs.caption, italics: true, color: '6B6170' })] })] : []),
  ];
}

async function svgFallbackPng(svg: string, width: number, height: number): Promise<Uint8Array> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * 2));
    canvas.height = Math.max(1, Math.round(height * 2));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas is unavailable');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error('Could not render shape fallback')), 'image/png'));
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function shapeParagraphs(node: JSONContent): Promise<Paragraph[]> {
  const attrs = normalizeShapeAttrs(node.attrs);
  const width = Math.min(420, attrs.width * .75);
  const height = Math.min(320, attrs.height * .75);
  const svg = shapeSvgMarkup(attrs.shape, attrs, attrs.width, attrs.height);
  try {
    const fallback = await svgFallbackPng(svg, width, height);
    const alignment = attrs.layout === 'wrap-left' ? AlignmentType.LEFT : attrs.layout === 'wrap-right' ? AlignmentType.RIGHT : AlignmentType.CENTER;
    return [new Paragraph({
      pageBreakBefore: attrs.layout === 'separate-page',
      alignment,
      children: [new ImageRun({
        data: new TextEncoder().encode(svg),
        type: 'svg',
        fallback: { type: 'png', data: fallback },
        transformation: { width, height },
        altText: { title: attrs.shape, description: `${attrs.shape} shape` },
      })],
    })];
  } catch {
    return [new Paragraph({ pageBreakBefore: attrs.layout === 'separate-page', children: [new TextRun({ text: `[Shape: ${attrs.shape}]`, italics: true, color: '6B6170' })] })];
  }
}

async function blockParagraphs(node: JSONContent, assets: Map<string, ImageAsset>): Promise<Paragraph[]> {
  switch (node.type) {
    case 'paragraph': return [contentParagraph(node.content ?? [], { attrs: node.attrs })];
    case 'heading': return [new Paragraph({ ...paragraphFormat(node.attrs), children: textRuns(node.content ?? []), heading: headingLevel(Number(node.attrs?.level) || 1) })];
    case 'blockquote': {
      const paragraphs: Paragraph[] = [];
      for (const child of node.content ?? []) paragraphs.push(...(child.type === 'paragraph' ? [contentParagraph(child.content ?? [], { quote: true, attrs: child.attrs })] : await blockParagraphs(child, assets)));
      return paragraphs;
    }
    case 'bulletList': return listParagraphs(node, false, 0, assets);
    case 'orderedList': return listParagraphs(node, true, 0, assets);
    case 'imageFigure': return imageParagraphs(node, assets);
    case 'shapeFigure': return shapeParagraphs(node);
    case 'horizontalRule': return [new Paragraph({ children: [new TextRun({ text: '──────────', color: 'A99EAE' })] })];
    case 'doc': {
      const paragraphs: Paragraph[] = [];
      for (const child of node.content ?? []) paragraphs.push(...await blockParagraphs(child, assets));
      return paragraphs;
    }
    default: return [contentParagraph(node.content ?? [])];
  }
}

export async function createDocx(options: DocxExportOptions) {
  const chapters = orderedChapters(options.chapters);
  const assets = await loadImageAssets(chapters, 'print');
  const children: Paragraph[] = [
    new Paragraph({ text: options.title, heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER }),
    new Paragraph({ text: options.author, alignment: AlignmentType.CENTER }),
  ];
  for (const [index, chapter] of chapters.entries()) {
    if (index > 0) children.push(new Paragraph({ pageBreakBefore: true, children: [] }));
    if (!hasLeadingChapterHeading(chapter.content, chapter.title)) children.push(new Paragraph({ text: chapter.title, heading: HeadingLevel.HEADING_1 }));
    children.push(...await blockParagraphs(chapter.content, assets));
  }
  const document = new Document({
    creator: options.author,
    title: options.title,
    subject: 'SomaFlix manuscript',
    numbering: {
      config: [{
        reference: 'studio-ordered',
        levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.START, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }],
      }],
    },
    sections: [{ properties: { page: { size: { orientation: options.pageOrientation === 'landscape' ? DocxPageOrientation.LANDSCAPE : DocxPageOrientation.PORTRAIT }, margin: { top: 1080, right: 1080, bottom: 1080, left: 1080 } } }, children }],
  });
  return Packer.toBlob(document);
}

export function downloadDocx(blob: Blob, title: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = safeFilename(title, 'docx');
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
