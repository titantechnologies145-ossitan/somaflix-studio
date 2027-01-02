import type { Chapter, PageOrientation } from '../types/studio';
import { escapeXml, hasLeadingChapterHeading, orderedChapters, renderNode, safeLanguage } from './manuscript';

export interface PdfExportOptions {
  title: string;
  author: string;
  language?: string;
  pageOrientation?: PageOrientation;
  chapters: Chapter[];
}

const printCss = (orientation: PageOrientation = 'portrait') => `
@page { size: A4 ${orientation}; margin: 22mm 18mm 20mm; @top-center { content: string(book-title); color: #777; font: 9pt Georgia, serif; } @bottom-center { content: counter(page); color: #777; font: 9pt Georgia, serif; } }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; color: #17131b; background: #fff; font-family: Georgia, 'Times New Roman', serif; line-height: 1.65; overflow-wrap: break-word; word-break: normal; }
body { font-size: 11.5pt; }
.book-title { string-set: book-title content(text); margin: 0 0 8pt; font-size: 26pt; line-height: 1.1; }
.book-author { margin: 0 0 36pt; color: #5d5362; font-size: 12pt; }
.manuscript-chapter { break-before: page; page-break-before: always; }
.manuscript-chapter:first-of-type { break-before: auto; page-break-before: auto; }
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

export function createPrintHtml(options: PdfExportOptions) {
  const language = safeLanguage(options.language ?? 'en');
  const chapters = orderedChapters(options.chapters);
  const chapterMarkup = chapters.map((chapter, index) => {
    const body = renderNode(chapter.content, { edition: 'print', gradientText: 'css' });
    const heading = hasLeadingChapterHeading(chapter.content, chapter.title) ? '' : `<h2 class="chapter-title">${escapeXml(chapter.title)}</h2>`;
    return `<section class="manuscript-chapter" data-chapter="${index + 1}">${heading}${body}</section>`;
  }).join('');
  return `<!doctype html>
<html lang="${escapeXml(language)}"><head><meta charset="utf-8"><title>${escapeXml(options.title)} — Print</title><style>${printCss(options.pageOrientation ?? 'portrait')}</style></head>
<body><header><h1 class="book-title">${escapeXml(options.title)}</h1><p class="book-author">${escapeXml(options.author)}</p></header><main>${chapterMarkup}</main></body></html>`;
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
