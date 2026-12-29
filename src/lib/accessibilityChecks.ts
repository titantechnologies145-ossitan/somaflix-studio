import type { JSONContent } from '@tiptap/core';
import type { Chapter } from '../types/studio';

export type AccessibilityIssueKind = 'image-alt' | 'heading-hierarchy' | 'heading-count' | 'figure-caption' | 'table' | 'list' | 'metadata';

export interface AccessibilityIssue {
  kind: AccessibilityIssueKind;
  message: string;
  detail?: string;
  chapterId?: string;
  chapterTitle?: string;
  imageIndex?: number;
}

export interface AccessibilityCheckResult {
  issueCount: number;
  imagesChecked: number;
  headingsChecked: number;
  issues: AccessibilityIssue[];
}

export interface AccessibilityMetadata {
  title: string;
  author: string;
  language: string;
}

const PLACEHOLDER_ALT = /^(?:image|photo|picture|graphic|figure|untitled|placeholder|alt text|add alt)(?:\s|[-_:]|$)/i;

function isMeaningfulAlt(value: unknown) {
  const alt = typeof value === 'string' ? value.trim() : '';
  return Boolean(alt) && !PLACEHOLDER_ALT.test(alt);
}

function inspectDocument(document: JSONContent, chapter: Chapter, issues: AccessibilityIssue[]) {
  let imagesChecked = 0;
  let headingsChecked = 0;
  let headingCount = 0;
  let h1Count = 0;
  let previousHeadingLevel: number | null = null;
  let imageIndex = 0;

  const visit = (node: JSONContent) => {
    if (node.type === 'imageFigure') {
      imagesChecked += 1;
      imageIndex += 1;
      const attrs = node.attrs ?? {};
      if (!isMeaningfulAlt(attrs.alt)) {
        issues.push({
          kind: 'image-alt',
          message: `Image ${imageIndex} is missing meaningful alt text.`,
          detail: 'Describe the useful visual information, or mark it decorative when your export workflow supports that choice.',
          chapterId: chapter.id,
          chapterTitle: chapter.title,
          imageIndex,
        });
      }
      const caption = typeof attrs.caption === 'string' ? attrs.caption.trim() : '';
      if (!caption) {
        issues.push({
          kind: 'figure-caption',
          message: `Image ${imageIndex} has no caption or figure context.`,
          detail: 'Add a short caption when the figure needs context beyond its alt text.',
          chapterId: chapter.id,
          chapterTitle: chapter.title,
          imageIndex,
        });
      }
    }

    if (node.type === 'heading') {
      const level = Math.min(6, Math.max(1, Number(node.attrs?.level) || 1));
      headingsChecked += 1;
      headingCount += 1;
      if (level === 1) h1Count += 1;
      if (previousHeadingLevel !== null && level > previousHeadingLevel + 1) {
        issues.push({
          kind: 'heading-hierarchy',
          message: `Heading hierarchy skips from H${previousHeadingLevel} to H${level}.`,
          detail: 'Use sequential heading levels so screen-reader users can follow the document outline.',
          chapterId: chapter.id,
          chapterTitle: chapter.title,
        });
      }
      previousHeadingLevel = level;
    }

    if (node.type === 'table') {
      const firstRow = node.content?.find((child) => child.type === 'tableRow');
      const hasHeader = Boolean(firstRow?.content?.some((cell) => cell.type === 'tableHeader'));
      if (!hasHeader) {
        issues.push({
          kind: 'table',
          message: 'Table has no detected header row.',
          detail: 'Add header cells so the table structure is announced clearly by assistive technology.',
          chapterId: chapter.id,
          chapterTitle: chapter.title,
        });
      }
    }

    if ((node.type === 'bulletList' || node.type === 'orderedList') && !(node.content ?? []).length) {
      issues.push({
        kind: 'list',
        message: 'Empty list detected.',
        detail: 'Remove the empty list or add a list item before exporting.',
        chapterId: chapter.id,
        chapterTitle: chapter.title,
      });
    }

    node.content?.forEach(visit);
  };

  visit(document);
  if (h1Count > 1) {
    issues.push({
      kind: 'heading-count',
      message: `This chapter contains ${h1Count} H1 headings.`,
      detail: 'Prefer one top-level heading per chapter and use H2/H3 for nested sections.',
      chapterId: chapter.id,
      chapterTitle: chapter.title,
    });
  }
  // A chapter can use an H2 as its visible title while the EPUB book title is
  // supplied by metadata, so a first H2 is intentionally not flagged here.
  return { imagesChecked, headingsChecked, headingCount };
}

export function runAccessibilityChecks(chapters: Chapter[], metadata: AccessibilityMetadata): AccessibilityCheckResult {
  const issues: AccessibilityIssue[] = [];
  let imagesChecked = 0;
  let headingsChecked = 0;

  chapters.forEach((chapter) => {
    const result = inspectDocument(chapter.content, chapter, issues);
    imagesChecked += result.imagesChecked;
    headingsChecked += result.headingsChecked;
  });

  if (!metadata.title.trim()) {
    issues.push({ kind: 'metadata', message: 'Book title is missing.', detail: 'Add a title for EPUB 3 document metadata.' });
  }
  if (!metadata.author.trim()) {
    issues.push({ kind: 'metadata', message: 'Author metadata is missing.', detail: 'Add an author name for EPUB 3 document metadata.' });
  }
  if (!metadata.language.trim()) {
    issues.push({ kind: 'metadata', message: 'Book language is missing.', detail: 'Set a language code such as en for EPUB 3 accessibility.' });
  }

  return { issueCount: issues.length, imagesChecked, headingsChecked, issues };
}
