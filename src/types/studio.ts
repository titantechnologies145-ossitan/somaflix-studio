import type { JSONContent } from '@tiptap/core';

export type BinderSection = 'front-matter' | 'body' | 'back-matter';
export type StudioMode = 'editor' | 'preview';
export type ReviewPanel = 'comments' | 'preview';
export type ImageAlignment = 'left' | 'center' | 'right';
export type ImageWidth = '50%' | '75%' | '100%';

export interface ImageFigureAttrs {
  src: string;
  alt: string;
  caption: string;
  alignment: ImageAlignment;
  width: ImageWidth;
  /** Private Supabase Storage path. Local/mock images leave this empty. */
  storagePath?: string | null;
}

export interface Chapter {
  id: string;
  title: string;
  section: BinderSection;
  content: JSONContent;
  wordCount: number;
  status: 'Draft' | 'In review' | 'Ready';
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
