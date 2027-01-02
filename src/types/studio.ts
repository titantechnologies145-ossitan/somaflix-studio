import type { JSONContent } from '@tiptap/core';

export type BinderSection = 'front-matter' | 'body' | 'back-matter';
export type StudioMode = 'editor' | 'preview';
export type ReviewPanel = 'comments' | 'story-bible' | 'snapshots' | 'checks' | 'publish' | 'beta';
export type ImageAlignment = 'left' | 'center' | 'right';
export type ImageWidth = '50%' | '75%' | '100%';
export type ImageLayout = 'inline' | 'full-bleed' | 'separate-page' | 'wrap-left' | 'wrap-right';
export type ImageEdition = 'both' | 'ebook' | 'print';
export type ShapeLayout = 'inline' | 'wrap-left' | 'wrap-right' | 'top-bottom' | 'separate-page';
export type ShapeFillMode = 'none' | 'solid' | 'gradient';
export type ShapeOutlineStyle = 'solid' | 'dashed';
export type ChapterStatus = 'draft' | 'under_review' | 'locked';
export type CoverVariation = 'default' | 'minimal' | 'serif';
export type PageOrientation = 'portrait' | 'landscape';
export type PageBorderPreset = 'none' | 'classic-hairline' | 'double-frame' | 'ornamental-corners' | 'editorial-rules';
export type PageBorderScope = 'all-pages' | 'chapter-openers';
export type BetaChapterScope = 'all' | 'selected';

export interface PublishMetadata {
  subtitle: string;
  blurb: string;
  isbnEbook: string;
  isbnPrint: string;
  publisher: string;
  publicationDate: string;
  language: string;
  pageOrientation?: PageOrientation;
  pageBorder?: PageBorderPreset;
  pageBorderScope?: PageBorderScope;
  bisacCategories: string[];
  keywords: string[];
  coverVariation: CoverVariation;
  readerSlug: string;
  coverLabel?: string;
  coverUrl?: string;
}

export interface BetaLink {
  id: string;
  bookId: string;
  ownerId: string;
  token: string;
  label: string;
  chapterScope: BetaChapterScope;
  chapterIds: string[];
  active: boolean;
  expiresAt: string | null;
  createdAt: string;
}

export interface BetaFeedback {
  id: string;
  betaLinkId: string;
  bookId: string;
  chapterId: string;
  readerName: string;
  rating: number;
  reaction: string;
  note: string;
  paragraphRef: string;
  createdAt: string;
}

export interface ImageFigureAttrs {
  src: string;
  alt: string;
  caption: string;
  alignment: ImageAlignment;
  width: ImageWidth;
  layout: ImageLayout;
  edition: ImageEdition;
  printGrayscale: boolean;
  /** Free-position offset from the node's original manuscript anchor, in CSS pixels. */
  offsetX: number;
  offsetY: number;
  /** Private Supabase Storage path. Local/mock images leave this empty. */
  storagePath?: string | null;
}

export interface ShapeFigureAttrs {
  shape: string;
  width: number;
  height: number;
  fill: string;
  gradientEnd: string;
  fillMode: ShapeFillMode;
  outline: string;
  outlineWidth: number;
  outlineStyle: ShapeOutlineStyle;
  shadow: boolean;
  preset: string;
  layout: ShapeLayout;
  /** Free-position offset from the node's original manuscript anchor, in CSS pixels. */
  offsetX: number;
  offsetY: number;
}

export interface StudioMediaAsset {
  id: string;
  name: string;
  src: string;
  storagePath: string | null;
  size?: number;
  updatedAt?: string;
  references: Array<{ chapterId: string; chapterTitle: string }>;
  editions?: ImageEdition[];
}

export interface Chapter {
  id: string;
  title: string;
  section: BinderSection;
  content: JSONContent;
  wordCount: number;
  status: ChapterStatus;
  updatedAt?: string;
}

export interface ChapterSnapshot {
  id: string;
  bookId: string;
  chapterId: string;
  label: string;
  content: JSONContent;
  wordCount: number;
  createdAt: string;
}

export type StoryNoteCategory = 'character' | 'location' | 'timeline' | 'research';

export interface StoryNote {
  id: string;
  bookId: string;
  ownerId: string;
  category: StoryNoteCategory;
  title: string;
  body: string;
  updatedAt: string;
  createdAt: string;
}

export interface ReviewComment {
  id: string;
  chapterId: string;
  author: string;
  initials: string;
  location: string;
  body: string;
  timestamp: string;
  resolved: boolean;
}
