import { supabase } from './supabase';
import type { JSONContent } from '@tiptap/core';
import type { ImageFigureAttrs } from '../types/studio';

export const STUDIO_ASSETS_BUCKET = 'studio-assets';

export interface StudioImageUpload {
  src: string;
  storagePath: string | null;
  persisted: boolean;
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
