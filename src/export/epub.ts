import { strToU8, zipSync, type Zippable } from 'fflate';
import type { JSONContent } from '@tiptap/core';
import type { Chapter, ImageFigureAttrs } from '../types/studio';

interface ImageAsset {
  href: string;
  mediaType: string;
  data: Uint8Array;
}

export interface EpubExportOptions {
  title: string;
  author: string;
  language?: string;
  chapters: Chapter[];
}

const EPUB_CSS = `
body { color: #1b1720; font-family: Georgia, serif; line-height: 1.65; margin: 8%; overflow-wrap: break-word; word-break: normal; white-space: normal; }
h1, h2, h3, h4, h5, h6 { line-height: 1.2; }
blockquote { border-left: 3px solid #8d3de2; color: #58465f; margin: 1.5em 0; padding-left: 1em; }
figure.image-figure { margin: 1.8em 0; }
figure.align-left { text-align: left; }
figure.align-center { text-align: center; }
figure.align-right { text-align: right; }
figure.image-figure img { height: auto; max-width: 100%; }
figure.width-50 img { width: 50%; }
figure.width-75 img { width: 75%; }
figure.width-100 img { width: 100%; }
figcaption { color: #665d6d; font-size: .9em; font-style: italic; margin-top: .5em; }
`;

const CONTAINER_XML = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/package.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`;

function escapeXml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function safeLanguage(language: string) {
  return /^[a-z]{2,8}(?:-[A-Z][a-z]{1,7})?$/.test(language) ? language : 'en';
}

function safeMediaType(value: string | null | undefined, source: string) {
  const fromResponse = value?.toLowerCase().split(';')[0].trim() ?? '';
  if (fromResponse.startsWith('image/')) return fromResponse;
  const extension = source.split('?')[0].split('.').pop()?.toLowerCase();
  if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg';
  if (extension === 'gif') return 'image/gif';
  if (extension === 'webp') return 'image/webp';
  return 'image/png';
}

function extensionForMediaType(mediaType: string) {
  if (mediaType === 'image/jpeg') return 'jpg';
  if (mediaType === 'image/gif') return 'gif';
  if (mediaType === 'image/webp') return 'webp';
  if (mediaType === 'image/svg+xml') return 'svg';
  return 'png';
}

function collectImageSources(node: JSONContent, sources: Set<string>) {
  if (node.type === 'imageFigure' && typeof node.attrs?.src === 'string' && node.attrs.src) {
    sources.add(node.attrs.src);
  }
  node.content?.forEach((child) => collectImageSources(child, sources));
}

async function loadImageAssets(chapters: Chapter[]) {
  const sources = new Set<string>();
  chapters.forEach((chapter) => collectImageSources(chapter.content, sources));

  const assets = new Map<string, ImageAsset>();
  let imageIndex = 0;
  for (const source of sources) {
    try {
      const response = await fetch(source);
      if (!response.ok) continue;
      const mediaType = safeMediaType(response.headers.get('content-type'), source);
      const data = new Uint8Array(await response.arrayBuffer());
      const extension = extensionForMediaType(mediaType);
      assets.set(source, {
        href: `images/image-${imageIndex}.${extension}`,
        mediaType,
        data,
      });
      imageIndex += 1;
    } catch {
      // A temporary object URL may have expired after a refresh. The EPUB remains valid;
      // the figure's alt text and caption are retained without an unavailable asset.
    }
  }
  return assets;
}

function renderMarks(value: string, marks: JSONContent['marks']) {
  return (marks ?? []).reduce((html, mark) => {
    switch (mark.type) {
      case 'bold': return `<strong>${html}</strong>`;
      case 'italic': return `<em>${html}</em>`;
      case 'strike': return `<del>${html}</del>`;
      case 'code': return `<code>${html}</code>`;
      case 'link': {
        const href = typeof mark.attrs?.href === 'string' && /^(https?:|mailto:)/i.test(mark.attrs.href)
          ? mark.attrs.href
          : '#';
        return `<a href="${escapeXml(href)}">${html}</a>`;
      }
      default: return html;
    }
  }, value);
}

function renderInline(node: JSONContent, assets: Map<string, ImageAsset>): string {
  if (node.type === 'text') return renderMarks(escapeXml(node.text ?? ''), node.marks);
  if (node.type === 'hardBreak') return '<br />';
  return renderChildren(node.content ?? [], assets);
}

function imageFigureClass(attrs: ImageFigureAttrs) {
  const alignment = ['left', 'center', 'right'].includes(attrs.alignment) ? attrs.alignment : 'center';
  const width = ['50%', '75%', '100%'].includes(attrs.width) ? attrs.width.replace('%', '') : '100';
  return `image-figure align-${alignment} width-${width}`;
}

function renderImageFigure(node: JSONContent, assets: Map<string, ImageAsset>) {
  const attrs = (node.attrs ?? {}) as Partial<ImageFigureAttrs>;
  const imageAttrs: ImageFigureAttrs = {
    src: typeof attrs.src === 'string' ? attrs.src : '',
    alt: typeof attrs.alt === 'string' ? attrs.alt : '',
    caption: typeof attrs.caption === 'string' ? attrs.caption : '',
    alignment: attrs.alignment === 'left' || attrs.alignment === 'right' ? attrs.alignment : 'center',
    width: attrs.width === '50%' || attrs.width === '75%' ? attrs.width : '100%',
  };
  const asset = assets.get(imageAttrs.src);
  const image = asset
    ? `<img src="../${asset.href}" alt="${escapeXml(imageAttrs.alt)}" />`
    : `<p class="image-unavailable">[Image: ${escapeXml(imageAttrs.alt || 'Unavailable image')}]</p>`;
  const caption = imageAttrs.caption ? `<figcaption>${escapeXml(imageAttrs.caption)}</figcaption>` : '';
  return `<figure class="${imageFigureClass(imageAttrs)}">${image}${caption}</figure>`;
}

function renderNode(node: JSONContent, assets: Map<string, ImageAsset>): string {
  switch (node.type) {
    case 'doc': return renderChildren(node.content ?? [], assets);
    case 'paragraph': return `<p>${renderChildren(node.content ?? [], assets)}</p>`;
    case 'heading': {
      const level = Math.min(6, Math.max(1, Number(node.attrs?.level) || 1));
      return `<h${level}>${renderChildren(node.content ?? [], assets)}</h${level}>`;
    }
    case 'blockquote': return `<blockquote>${renderChildren(node.content ?? [], assets)}</blockquote>`;
    case 'bulletList': return `<ul>${renderChildren(node.content ?? [], assets)}</ul>`;
    case 'orderedList': return `<ol>${renderChildren(node.content ?? [], assets)}</ol>`;
    case 'listItem': return `<li>${renderChildren(node.content ?? [], assets)}</li>`;
    case 'horizontalRule': return '<hr />';
    case 'imageFigure': return renderImageFigure(node, assets);
    case 'text': return renderInline(node, assets);
    case 'hardBreak': return '<br />';
    default: return renderChildren(node.content ?? [], assets);
  }
}

function renderChildren(nodes: JSONContent[], assets: Map<string, ImageAsset>) {
  return nodes.map((node) => renderNode(node, assets)).join('');
}

function plainText(node: JSONContent): string {
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'hardBreak') return '\n';
  return (node.content ?? []).map(plainText).join('');
}

function hasLeadingChapterHeading(document: JSONContent, title: string) {
  const leadingNodes = document.type === 'doc' ? (document.content ?? []).slice(0, 4) : [];
  const normalizedTitle = title.trim().toLocaleLowerCase();
  return leadingNodes.some((node) => (
    node.type === 'heading' && plainText(node).trim().toLocaleLowerCase() === normalizedTitle
  ));
}

function chapterXhtml(chapter: Chapter, assets: Map<string, ImageAsset>, language: string) {
  const body = renderNode(chapter.content, assets);
  const chapterHeading = hasLeadingChapterHeading(chapter.content, chapter.title)
    ? ''
    : `<h1>${escapeXml(chapter.title)}</h1>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="${escapeXml(language)}" lang="${escapeXml(language)}">
<head><meta charset="UTF-8"/><title>${escapeXml(chapter.title)}</title><link rel="stylesheet" type="text/css" href="../styles.css"/></head>
<body>${chapterHeading}${body}</body>
</html>`;
}

function navigationXhtml(chapters: Chapter[], language: string) {
  const links = chapters.map((chapter, index) => `<li><a href="text/chapter-${index + 1}.xhtml">${escapeXml(chapter.title)}</a></li>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escapeXml(language)}" lang="${escapeXml(language)}">
<head><meta charset="UTF-8"/><title>Table of Contents</title></head>
<body><nav epub:type="toc" id="toc"><h1>Table of Contents</h1><ol>${links}</ol></nav></body>
</html>`;
}

function packageOpf(title: string, author: string, language: string, bookId: string, chapters: Chapter[], assets: Map<string, ImageAsset>) {
  const manifestChapters = chapters.map((_chapter, index) => `<item id="chapter-${index + 1}" href="text/chapter-${index + 1}.xhtml" media-type="application/xhtml+xml"/>`).join('');
  const manifestImages = Array.from(assets.values()).map((asset, index) => `<item id="image-${index + 1}" href="${asset.href}" media-type="${escapeXml(asset.mediaType)}"/>`).join('');
  const spineChapters = chapters.map((_chapter, index) => `<itemref idref="chapter-${index + 1}"/>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="pub-id" version="3.0" xml:lang="${escapeXml(language)}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/">
  <dc:identifier id="pub-id">urn:uuid:${escapeXml(bookId)}</dc:identifier>
  <dc:title>${escapeXml(title)}</dc:title>
  <dc:creator>${escapeXml(author)}</dc:creator>
  <dc:language>${escapeXml(language)}</dc:language>
  <meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')}</meta>
</metadata>
<manifest>
  <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
  <item id="css" href="styles.css" media-type="text/css"/>
  ${manifestChapters}
  ${manifestImages}
</manifest>
<spine>${spineChapters}</spine>
</package>`;
}

function uniqueBookId() {
  return globalThis.crypto?.randomUUID?.() ?? `somaflix-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export async function createEpub(options: EpubExportOptions) {
  const language = safeLanguage(options.language ?? 'en');
  const assets = await loadImageAssets(options.chapters);
  const files: Zippable = {
    mimetype: [strToU8('application/epub+zip'), { level: 0 }],
    'META-INF/container.xml': strToU8(CONTAINER_XML),
    'OEBPS/package.opf': strToU8(packageOpf(options.title, options.author, language, uniqueBookId(), options.chapters, assets)),
    'OEBPS/nav.xhtml': strToU8(navigationXhtml(options.chapters, language)),
    'OEBPS/styles.css': strToU8(EPUB_CSS),
  };

  options.chapters.forEach((chapter, index) => {
    files[`OEBPS/text/chapter-${index + 1}.xhtml`] = strToU8(chapterXhtml(chapter, assets, language));
  });
  assets.forEach((asset) => {
    files[`OEBPS/${asset.href}`] = asset.data;
  });

  return zipSync(files);
}

export function downloadEpub(bytes: Uint8Array, title: string) {
  const filename = `${title.trim().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'somaflix-book'}.epub`;
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/epub+zip' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
