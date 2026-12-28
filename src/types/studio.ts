import type { JSONContent } from '@tiptap/core';

export type BinderSection = 'front-matter' | 'body' | 'back-matter';
export type StudioMode = 'editor' | 'preview';
export type ReviewPanel = 'comments' | 'preview';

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
  author: string;
  initials: string;
  location: string;
  body: string;
  timestamp: string;
  resolved: boolean;
}
