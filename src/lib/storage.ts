import { supabase } from './supabase';
import type { JSONContent } from '@tiptap/core';
import type { Chapter, ImageEdition, ImageFigureAttrs, StudioMediaAsset } from '../types/studio';

export const STUDIO_ASSETS_BUCKET = 'studio-assets';

export interface StudioImageUpload {
  src: string;
  storagePath: string | null;
  persisted: boolean;
}

export async function listStudioImages(ownerId: string): Promise<StudioMediaAsset[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.storage
    .from(STUDIO_ASSETS_BUCKET)
    .list(ownerId, { limit: 100, offset: 0, sortBy: { column: 'updated_at', order: 'desc' } });
  if (error) throw error;
  const assets: StudioMediaAsset[] = [];
  for (const entry of data ?? []) {
    if (!entry.name || !entry.id) continue;
    const storagePath = `${ownerId}/${entry.name}`;
    const src = await createStudioImageSignedUrl(storagePath);
    if (!src) continue;
    const metadata = entry.metadata as Record<string, unknown> | null | undefined;
    assets.push({
      id: entry.id,
      name: entry.name,
      src,
      storagePath,
      size: typeof metadata?.size === 'number' ? metadata.size : undefined,
      updatedAt: entry.updated_at ?? entry.created_at ?? undefined,
      references: [],
    });
  }
  return assets;
}

export async function deleteStudioImage(storagePath: string) {
  if (!supabase) return;
  const { error } = await supabase.storage.from(STUDIO_ASSETS_BUCKET).remove([storagePath]);
  if (error) throw error;
}

function visitImageFigures(node: JSONContent, callback: (attrs: Partial<ImageFigureAttrs>) => void) {
  if (isImageFigure(node)) callback(node.attrs as Partial<ImageFigureAttrs>);
  node.content?.forEach((child) => visitImageFigures(child, callback));
}

export function mergeStudioMediaAssets(chapters: Chapter[], listedAssets: StudioMediaAsset[]): StudioMediaAsset[] {
  const byKey = new Map<string, StudioMediaAsset>();
  listedAssets.forEach((asset) => byKey.set(asset.storagePath ?? asset.src, { ...asset, references: [], editions: [] }));
  chapters.forEach((chapter) => visitImageFigures(chapter.content, (attrs) => {
    const src = typeof attrs.src === 'string' ? attrs.src : '';
    const storagePath = typeof attrs.storagePath === 'string' ? attrs.storagePath : null;
    if (!src && !storagePath) return;
    const key = storagePath ?? src;
    const edition: ImageEdition = attrs.edition === 'ebook' || attrs.edition === 'print' ? attrs.edition : 'both';
    const existing = byKey.get(key) ?? {
      id: key,
      name: typeof attrs.alt === 'string' && attrs.alt ? attrs.alt : 'Manuscript image',
      src,
      storagePath,
      references: [],
      editions: [],
    };
    if (!existing.references.some((reference) => reference.chapterId === chapter.id)) {
      existing.references = [...existing.references, { chapterId: chapter.id, chapterTitle: chapter.title }];
    }
    if (!existing.src && src) existing.src = src;
    existing.editions = Array.from(new Set([...(existing.editions ?? []), edition]));
    byKey.set(key, existing);
  }));
  return Array.from(byKey.values()).map((asset) => ({ ...asset, editions: asset.editions?.length ? asset.editions : ['both' as ImageEdition] })).sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '') || a.name.localeCompare(b.name));
}

export async function createStudioImageSignedUrl(storagePath: string) {
  if (!supabase) return null;
  const { data, error } = await supabase.storage
    .from(STUDIO_ASSETS_BUCKET)
    .createSignedUrl(storagePath, 60 * 60);
  if (error) throw error;
  return data.signedUrl;
}

function isImageFigure(node: JSONContent) {
  return node.type === 'imageFigure' && node.attrs && typeof node.attrs === 'object';
}

/** Rehydrates private image paths with fresh signed URLs after a cloud load. */
export async function refreshStudioImageUrls(document: JSONContent): Promise<JSONContent> {
  if (!supabase) return document;

  const signedUrlCache = new Map<string, string>();
  const visit = async (node: JSONContent): Promise<JSONContent> => {
    const content = node.content ? await Promise.all(node.content.map(visit)) : node.content;
    if (!isImageFigure(node)) return content ? { ...node, content } : node;

    const attrs = node.attrs as Partial<ImageFigureAttrs>;
    if (!attrs.storagePath || typeof attrs.storagePath !== 'string') {
      return content ? { ...node, content } : node;
    }

    let signedUrl = signedUrlCache.get(attrs.storagePath);
    if (!signedUrl) {
      signedUrl = await createStudioImageSignedUrl(attrs.storagePath) ?? '';
      if (signedUrl) signedUrlCache.set(attrs.storagePath, signedUrl);
    }

    return {
      ...node,
      ...(content ? { content } : {}),
      attrs: { ...attrs, src: signedUrl || attrs.src },
    };
  };

  return visit(document);
}

function safeFilename(filename: string) {
  return filename.replace(/[^a-z0-9._-]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'image';
}

function randomId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/**
 * Uploads an image to the private Studio bucket when Supabase is configured.
 * In local/mock mode it deliberately keeps the existing blob URL workflow.
 */
export async function uploadStudioImage(file: File, ownerId: string): Promise<StudioImageUpload> {
  if (!supabase) {
    return { src: URL.createObjectURL(file), storagePath: null, persisted: false };
  }

  const storagePath = `${ownerId}/${randomId()}-${safeFilename(file.name)}`;
  const { error: uploadError } = await supabase.storage
    .from(STUDIO_ASSETS_BUCKET)
    .upload(storagePath, file, { contentType: file.type || 'application/octet-stream', upsert: false });
  if (uploadError) throw uploadError;

  const signedUrl = await createStudioImageSignedUrl(storagePath);
  if (!signedUrl) throw new Error('Could not create a signed Studio image URL.');

  return { src: signedUrl, storagePath, persisted: true };
}
