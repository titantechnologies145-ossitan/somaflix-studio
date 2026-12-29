import {
  AlignmentType,
  Document,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  Packer,
  Paragraph,
  TextRun,
} from 'docx';
import type { JSONContent } from '@tiptap/core';
import type { Chapter } from '../types/studio';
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

function textRuns(nodes: JSONContent[]): TextRun[] {
  const runs: TextRun[] = [];
  nodes.forEach((node) => {
    if (node.type === 'text') {
      const marks = node.marks ?? [];
      runs.push(new TextRun({
        text: node.text ?? '',
        bold: marks.some((mark) => mark.type === 'bold'),
        italics: marks.some((mark) => mark.type === 'italic'),
        strike: marks.some((mark) => mark.type === 'strike'),
        font: marks.some((mark) => mark.type === 'code') ? 'Consolas' : undefined,
      }));
    } else if (node.type === 'hardBreak') {
      runs.push(new TextRun({ break: 1 }));
    } else if (node.type !== 'imageFigure') {
      runs.push(...textRuns(node.content ?? []));
    }
  });
  return runs;
}

function headingLevel(level: number) {
  if (level <= 1) return HeadingLevel.HEADING_1;
  if (level === 2) return HeadingLevel.HEADING_2;
  if (level === 3) return HeadingLevel.HEADING_3;
  if (level === 4) return HeadingLevel.HEADING_4;
  if (level === 5) return HeadingLevel.HEADING_5;
  return HeadingLevel.HEADING_6;
}

function contentParagraph(content: JSONContent[], options: { quote?: boolean; bullet?: number; ordered?: number } = {}) {
  return new Paragraph({
    children: textRuns(content),
    style: options.quote ? 'Quote' : undefined,
    indent: options.quote ? { left: 720 } : undefined,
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
      if (block.type === 'paragraph') paragraphs.push(contentParagraph(block.content ?? [], ordered ? { ordered: level } : { bullet: level }));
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

async function blockParagraphs(node: JSONContent, assets: Map<string, ImageAsset>): Promise<Paragraph[]> {
  switch (node.type) {
    case 'paragraph': return [contentParagraph(node.content ?? [])];
    case 'heading': return [new Paragraph({ children: textRuns(node.content ?? []), heading: headingLevel(Number(node.attrs?.level) || 1) })];
    case 'blockquote': {
      const paragraphs: Paragraph[] = [];
      for (const child of node.content ?? []) paragraphs.push(...(child.type === 'paragraph' ? [contentParagraph(child.content ?? [], { quote: true })] : await blockParagraphs(child, assets)));
      return paragraphs;
    }
    case 'bulletList': return listParagraphs(node, false, 0, assets);
    case 'orderedList': return listParagraphs(node, true, 0, assets);
    case 'imageFigure': return imageParagraphs(node, assets);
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
    sections: [{ properties: { page: { margin: { top: 1080, right: 1080, bottom: 1080, left: 1080 } } }, children }],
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
