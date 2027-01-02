import { useState } from 'react';
import type { JSONContent } from '@tiptap/core';
import type { Chapter, PageBorderPreset, PageBorderScope } from '../types/studio';
import { plainText, renderNode } from '../export/manuscript';

interface DevicePreviewProps {
  compact?: boolean;
  chapter?: Chapter;
  pageBorder?: PageBorderPreset;
  pageBorderScope?: PageBorderScope;
}

type PreviewDevice = 'phone' | 'tablet' | 'ereader';

function readerPreview(chapter?: Chapter) {
  const document = chapter?.content;
  if (!document) return { title: chapter?.title ?? '', html: '' };

  const nodes = document.type === 'doc' ? [...(document.content ?? [])] : [];
  const chapterHeadingIndex = nodes.findIndex((node, index) => index < 4 && node.type === 'heading');
  const chapterHeading = chapterHeadingIndex >= 0 ? nodes[chapterHeadingIndex] : undefined;
  const title = chapterHeading ? plainText(chapterHeading).trim() || chapter?.title || '' : chapter?.title || '';
  const body: JSONContent = document.type === 'doc' && chapterHeading
    ? { ...document, content: nodes.filter((_, index) => index !== chapterHeadingIndex) }
    : document;

  return { title, html: renderNode(body, { edition: 'ebook' }) };
}

export function DevicePreview({ compact = false, chapter, pageBorder = 'none', pageBorderScope = 'all-pages' }: DevicePreviewProps) {
  const [device, setDevice] = useState<PreviewDevice>('phone');
  const preview = readerPreview(chapter);
  return (
    <div className={`device-preview ${compact ? 'compact' : ''}`}>
      <div className="device-switcher" role="group" aria-label="Preview device">
        <button className={device === 'phone' ? 'active' : ''} onClick={() => setDevice('phone')} type="button">Phone</button>
        <button className={device === 'tablet' ? 'active' : ''} onClick={() => setDevice('tablet')} type="button">Tablet</button>
        <button className={device === 'ereader' ? 'active' : ''} onClick={() => setDevice('ereader')} type="button">E-reader</button>
      </div>
      <div className={`device-frame ${device}-frame`}>
        <div className="device-speaker" />
        <div className="device-screen" data-page-border={pageBorder} data-page-border-scope={pageBorderScope}>
          <span className="device-kicker">SomaFlix</span>
          {preview.title && <h3>{preview.title}</h3>}
          <div className="device-rule" />
          {preview.html
            ? <div className="device-prose" dangerouslySetInnerHTML={{ __html: preview.html }} />
            : <p className="device-empty">This chapter has no content yet.</p>}
          <span className="device-page-number">1</span>
        </div>
      </div>
      {!compact && <p className="device-preview-hint">Preview updates as you write.</p>}
    </div>
  );
}
