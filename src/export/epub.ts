import { strToU8, zipSync, type Zippable } from 'fflate';
import type { Chapter, PageBorderPreset, PageBorderScope } from '../types/studio';
import {
  escapeXml,
  hasLeadingChapterHeading,
  loadImageAssets,
  orderedChapters,
  renderNode,
  safeFilename,
  safeLanguage,
  type ImageAsset,
} from './manuscript';

export interface EpubExportOptions {
  title: string;
  author: string;
  language?: string;
  chapters: Chapter[];
  pageBorder?: PageBorderPreset;
  pageBorderScope?: PageBorderScope;
}

const EPUB_CSS = `
body { color: #1b1720; font-family: Georgia, serif; line-height: 1.65; margin: 8%; overflow-wrap: break-word; word-break: normal; white-space: normal; }
h1, h2, h3, h4, h5, h6 { line-height: 1.2; }
blockquote { border-left: 3px solid #8d3de2; color: #58465f; margin: 1.5em 0; padding-left: 1em; }
mark { color: inherit; }
.somaflix-outlined { paint-order: stroke fill; }
figure.image-figure { margin: 1.8em 0; }
figure.shape-figure { display: block; margin: 1em auto 1.4em; max-width: 100%; break-inside: avoid; page-break-inside: avoid; }
figure.shape-figure svg { display: block; width: 100%; height: 100%; }
figure.shape-figure.layout-wrap-left { float: left; margin: .25em 1.2em .8em 0; }
figure.shape-figure.layout-wrap-right { float: right; margin: .25em 0 .8em 1.2em; }
figure.shape-figure.layout-separate-page { break-before: page; page-break-before: always; }
figure.align-left { text-align: left; }
figure.align-center { text-align: center; }
figure.align-right { text-align: right; }
figure.image-figure img { height: auto; max-width: 100%; }
figure.width-50 img { width: 50%; }
figure.width-75 img { width: 75%; }
figure.width-100 img { width: 100%; }
figure.layout-full-bleed { margin-left: -8%; margin-right: -8%; }
figure.layout-separate-page { break-before: page; page-break-before: always; }
figure.layout-wrap-left { float: left; margin: 0 1.2em 1em 0; }
figure.layout-wrap-right { float: right; margin: 0 0 1em 1.2em; }
figure.print-grayscale img { filter: grayscale(100%); }
figcaption { color: #665d6d; font-size: .9em; font-style: italic; margin-top: .5em; }
.epub-page-rules-all { border-top: 1px solid #766a7b; border-bottom: 1px solid #766a7b; padding: 1em 0; }
.epub-page-rules-openers { border-top: 1px solid #766a7b; padding-top: 1em; }
`;

const CONTAINER_XML = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/package.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`;

function chapterXhtml(chapter: Chapter, assets: Map<string, ImageAsset>, language: string, pageBorder: PageBorderPreset, pageBorderScope: PageBorderScope) {
  // EPUB reader support for gradient text varies, so the shared renderer uses the first gradient stop as a solid fallback.
  const body = renderNode(chapter.content, { assets, imagePrefix: '../', edition: 'ebook' });
  const chapterHeading = hasLeadingChapterHeading(chapter.content, chapter.title) ? '' : `<h1>${escapeXml(chapter.title)}</h1>`;
  const hasBorder = pageBorder !== 'none';
  const borderClass = hasBorder ? ` class="epub-page-rules-${pageBorderScope === 'chapter-openers' ? 'openers' : 'all'}"` : '';
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="${escapeXml(language)}" lang="${escapeXml(language)}">
<head><meta charset="UTF-8"/><title>${escapeXml(chapter.title)}</title><link rel="stylesheet" type="text/css" href="../styles.css"/></head>
<body><section${borderClass}>${chapterHeading}${body}</section></body>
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
  const chapters = orderedChapters(options.chapters);
  const assets = await loadImageAssets(chapters, 'ebook');
  const files: Zippable = {
    mimetype: [strToU8('application/epub+zip'), { level: 0 }],
    'META-INF/container.xml': strToU8(CONTAINER_XML),
    'OEBPS/package.opf': strToU8(packageOpf(options.title, options.author, language, uniqueBookId(), chapters, assets)),
    'OEBPS/nav.xhtml': strToU8(navigationXhtml(chapters, language)),
    'OEBPS/styles.css': strToU8(EPUB_CSS),
  };
  chapters.forEach((chapter, index) => {
    files[`OEBPS/text/chapter-${index + 1}.xhtml`] = strToU8(chapterXhtml(chapter, assets, language, options.pageBorder ?? 'none', options.pageBorderScope ?? 'all-pages'));
  });
  assets.forEach((asset) => { files[`OEBPS/${asset.href}`] = asset.data; });
  return zipSync(files);
}

export function downloadEpub(bytes: Uint8Array, title: string) {
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/epub+zip' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = safeFilename(title, 'epub');
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
