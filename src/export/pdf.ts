import type { Chapter, PageBorderPreset, PageBorderScope, PageOrientation } from '../types/studio';
import { escapeXml, hasLeadingChapterHeading, orderedChapters, renderNode, safeLanguage } from './manuscript';

export interface PdfExportOptions {
  title: string;
  author: string;
  language?: string;
  pageOrientation?: PageOrientation;
  pageBorder?: PageBorderPreset;
  pageBorderScope?: PageBorderScope;
  chapters: Chapter[];
}

const printCss = (orientation: PageOrientation = 'portrait', border: PageBorderPreset = 'none', scope: PageBorderScope = 'all-pages') => {
  const pageBorder = border !== 'none' && scope === 'all-pages' ? {
    'classic-hairline': 'border: 0.7pt solid #74677a;',
    'double-frame': 'border: 2pt double #74677a;',
    'ornamental-corners': '',
    'editorial-rules': 'border-top: 1.2pt solid #74677a; border-bottom: 1.2pt solid #74677a;',
  }[border] : '';
  return `
@page { size: A4 ${orientation}; margin: 22mm 18mm 20mm; ${pageBorder} @top-center { content: string(book-title); color: #777; font: 9pt Georgia, serif; } @bottom-center { content: counter(page); color: #777; font: 9pt Georgia, serif; } }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; color: #17131b; background: #fff; font-family: Georgia, 'Times New Roman', serif; line-height: 1.65; overflow-wrap: break-word; word-break: normal; }
body { font-size: 11.5pt; }
.book-title { string-set: book-title content(text); margin: 0 0 8pt; font-size: 26pt; line-height: 1.1; }
.book-author { margin: 0 0 36pt; color: #5d5362; font-size: 12pt; }
.manuscript-chapter { break-before: page; page-break-before: always; }
.manuscript-chapter:first-of-type { break-before: auto; page-break-before: auto; }
.manuscript-chapter.page-border-opener { position: relative; padding: 7mm; }
.manuscript-chapter.page-border-opener::before { content: ''; position: absolute; z-index: 5; top: 2mm; right: 2mm; left: 2mm; height: calc(100vh - 4mm); box-sizing: border-box; pointer-events: none; }
.manuscript-chapter.page-border-opener.border-classic-hairline::before { border: 0.7pt solid #74677a; }
.manuscript-chapter.page-border-opener.border-double-frame::before { border: 2pt double #74677a; }
.manuscript-chapter.page-border-opener.border-editorial-rules::before { border-top: 1.2pt solid #74677a; border-bottom: 1.2pt solid #74677a; }
.manuscript-chapter.page-border-opener.border-ornamental-corners::before { background: linear-gradient(#74677a,#74677a) left top/22mm .6pt no-repeat, linear-gradient(#74677a,#74677a) left top/.6pt 22mm no-repeat, linear-gradient(#74677a,#74677a) right top/22mm .6pt no-repeat, linear-gradient(#74677a,#74677a) right top/.6pt 22mm no-repeat, linear-gradient(#74677a,#74677a) left bottom/22mm .6pt no-repeat, linear-gradient(#74677a,#74677a) left bottom/.6pt 22mm no-repeat, linear-gradient(#74677a,#74677a) right bottom/22mm .6pt no-repeat, linear-gradient(#74677a,#74677a) right bottom/.6pt 22mm no-repeat; }
.print-page-border-corners { position: fixed; z-index: 1000; inset: 0; width: 100vw; height: 100vh; pointer-events: none; }
.print-page-border-corners path { fill: none; stroke: #74677a; stroke-width: 1.2; vector-effect: non-scaling-stroke; }
.chapter-title { margin: 0 0 24pt; font-size: 22pt; line-height: 1.15; }
h1, h2, h3, h4, h5, h6 { break-after: avoid; line-height: 1.2; }
p, blockquote, ul, ol { orphans: 3; widows: 3; }
blockquote { margin: 16pt 0; padding: 2pt 0 2pt 14pt; border-left: 3px solid #7f3bc2; color: #58465f; font-style: italic; }
mark { color: inherit; }
.somaflix-outlined { paint-order: stroke fill; }
.somaflix-gradient-text { color: #7c3aed; }
@supports ((background-clip: text) or (-webkit-background-clip: text)) {
  .somaflix-gradient-text { -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; }
}
ul, ol { padding-left: 24pt; }
figure.image-figure { margin: 20pt 0; break-inside: avoid; page-break-inside: avoid; }
figure.shape-figure { display: block; margin: 14pt auto 18pt; max-width: 100%; break-inside: avoid; page-break-inside: avoid; }
figure.shape-figure svg { display: block; width: 100%; height: 100%; }
figure.shape-figure.layout-wrap-left { float: left; margin: 4pt 14pt 10pt 0; }
figure.shape-figure.layout-wrap-right { float: right; margin: 4pt 0 10pt 14pt; }
figure.shape-figure.layout-separate-page { break-before: page; page-break-before: always; }
figure.align-left { text-align: left; } figure.align-center { text-align: center; } figure.align-right { text-align: right; }
figure.image-figure img { display: inline-block; height: auto; max-width: 100%; }
figure.width-50 img { width: 50%; } figure.width-75 img { width: 75%; } figure.width-100 img { width: 100%; }
figure.layout-full-bleed { margin-left: -18mm; margin-right: -18mm; }
figure.layout-separate-page { break-before: page; page-break-before: always; }
figure.layout-wrap-left { float: left; margin: 0 14pt 10pt 0; }
figure.layout-wrap-right { float: right; margin: 0 0 10pt 14pt; }
figure.print-grayscale img { filter: grayscale(100%); }
figcaption { margin-top: 6pt; color: #665d6d; font-size: 9.5pt; font-style: italic; }
.image-unavailable { color: #777; font-style: italic; }
`;
};

export function createPrintHtml(options: PdfExportOptions) {
  const language = safeLanguage(options.language ?? 'en');
  const chapters = orderedChapters(options.chapters);
  const chapterMarkup = chapters.map((chapter, index) => {
    const body = renderNode(chapter.content, { edition: 'print', gradientText: 'css' });
    const heading = hasLeadingChapterHeading(chapter.content, chapter.title) ? '' : `<h2 class="chapter-title">${escapeXml(chapter.title)}</h2>`;
    const openerBorder = (options.pageBorder ?? 'none') !== 'none' && (options.pageBorderScope ?? 'all-pages') === 'chapter-openers';
    const borderClass = openerBorder ? ` page-border-opener border-${options.pageBorder}` : '';
    return `<section class="manuscript-chapter${borderClass}" data-chapter="${index + 1}">${heading}${body}</section>`;
  }).join('');
  const allPageCorners = options.pageBorder === 'ornamental-corners' && (options.pageBorderScope ?? 'all-pages') === 'all-pages'
    ? '<svg class="print-page-border-corners" viewBox="0 0 210 297" preserveAspectRatio="none" aria-hidden="true"><path d="M9 30V9h21M180 9h21v21M201 267v21h-21M30 288H9v-21"/><path d="M13 30V13h17M180 13h17v17M197 267v17h-17M30 284H13v-17"/></svg>'
    : '';
  return `<!doctype html>
<html lang="${escapeXml(language)}"><head><meta charset="utf-8"><title>${escapeXml(options.title)} — Print</title><style>${printCss(options.pageOrientation ?? 'portrait', options.pageBorder ?? 'none', options.pageBorderScope ?? 'all-pages')}</style></head>
<body>${allPageCorners}<header><h1 class="book-title">${escapeXml(options.title)}</h1><p class="book-author">${escapeXml(options.author)}</p></header><main>${chapterMarkup}</main></body></html>`;
}

export function printBook(options: PdfExportOptions) {
  const printWindow = window.open('', '_blank', 'popup,width=980,height=820');
  if (!printWindow) throw new Error('The print preview was blocked. Allow pop-ups and try again.');
  printWindow.document.open();
  printWindow.document.write(createPrintHtml(options));
  printWindow.document.close();
  const startPrint = () => {
    printWindow.focus();
    printWindow.print();
  };
  if (printWindow.document.fonts?.ready) {
    void printWindow.document.fonts.ready.then(startPrint);
  } else {
    printWindow.setTimeout(startPrint, 250);
  }
}
