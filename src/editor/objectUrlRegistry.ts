import type { JSONContent } from '@tiptap/core';

const REVOCATION_GRACE_MS = 30_000;

function collectFromNode(node: JSONContent, output: Set<string>) {
  const src = node.type === 'imageFigure' && typeof node.attrs?.src === 'string' ? node.attrs.src : '';
  if (src.startsWith('blob:')) output.add(src);
  node.content?.forEach((child) => collectFromNode(child, output));
}

export function collectImageObjectUrls(documents: JSONContent[]) {
  const urls = new Set<string>();
  documents.forEach((document) => collectFromNode(document, urls));
  return urls;
}

/** Tracks temporary browser object URLs while allowing a short undo window before revocation. */
export class ObjectUrlRegistry {
  private readonly known = new Set<string>();
  private readonly active = new Set<string>();
  private readonly pending = new Map<string, number>();

  sync(documents: JSONContent[]) {
    const next = collectImageObjectUrls(documents);
    this.active.clear();
    next.forEach((url) => {
      this.active.add(url);
      this.known.add(url);
      const pendingTimer = this.pending.get(url);
      if (pendingTimer !== undefined) {
        window.clearTimeout(pendingTimer);
        this.pending.delete(url);
      }
    });

    this.known.forEach((url) => {
      if (!this.active.has(url)) this.scheduleRevocation(url);
    });
  }

  dispose() {
    this.pending.forEach((timer) => window.clearTimeout(timer));
    this.pending.clear();
    this.known.forEach((url) => URL.revokeObjectURL(url));
    this.known.clear();
    this.active.clear();
  }

  private scheduleRevocation(url: string) {
    if (this.pending.has(url)) return;
    const timer = window.setTimeout(() => {
      if (!this.active.has(url)) {
        URL.revokeObjectURL(url);
        this.known.delete(url);
      }
      this.pending.delete(url);
    }, REVOCATION_GRACE_MS);
    this.pending.set(url, timer);
  }
}
