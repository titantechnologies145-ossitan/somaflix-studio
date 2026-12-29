import { supabase } from './supabase';

export const STUDIO_ASSETS_BUCKET = 'studio-assets';

export interface StudioImageUpload {
  src: string;
  storagePath: string | null;
  persisted: boolean;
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

  const { data, error: signedUrlError } = await supabase.storage
    .from(STUDIO_ASSETS_BUCKET)
    .createSignedUrl(storagePath, 60 * 60);
  if (signedUrlError) throw signedUrlError;

  return { src: data.signedUrl, storagePath, persisted: true };
}
