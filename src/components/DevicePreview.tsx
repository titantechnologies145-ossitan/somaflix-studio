import { useState } from 'react';
import type { JSONContent } from '@tiptap/core';
import type { Chapter } from '../types/studio';

interface DevicePreviewProps {
  compact?: boolean;
  chapter?: Chapter;
}

type PreviewDevice = 'phone' | 'tablet' | 'ereader';

function textFromNode(node: JSONContent): string {
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'hardBreak') return '\n';
  if (node.type === 'imageFigure') return typeof node.attrs?.caption === 'string' ? node.attrs.caption : '';
  return (node.content ?? []).map(textFromNode).join('');
}

function previewBlocks(document: JSONContent | undefined) {
  const blocks: string[] = [];
  const collect = (node: JSONContent) => {
    if (node.type === 'paragraph' || node.type === 'blockquote' || node.type === 'listItem') {
      const value = textFromNode(node).replace(/\s+/g, ' ').trim();
      if (value) blocks.push(value);
      return;
    }
    node.content?.forEach(collect);
  };
  if (document) collect(document);
  return blocks;
}

export function DevicePreview({ compact = false, chapter }: DevicePreviewProps) {
  const [device, setDevice] = useState<PreviewDevice>('phone');
  const blocks = previewBlocks(chapter?.content);
  const paragraphs = blocks.length ? blocks : [
    'Every meaningful story starts quietly. Before the world notices, there is only an idea and the courage to follow it.',
    'That first spark is easy to dismiss. It is also where everything begins.',
  ];
  const title = chapter?.title ?? 'The first spark';
  return (
    <div className={`device-preview ${compact ? 'compact' : ''}`}>
      <div className="device-switcher" role="group" aria-label="Preview device">
        <button className={device === 'phone' ? 'active' : ''} onClick={() => setDevice('phone')} type="button">Phone</button>
        <button className={device === 'tablet' ? 'active' : ''} onClick={() => setDevice('tablet')} type="button">Tablet</button>
        <button className={device === 'ereader' ? 'active' : ''} onClick={() => setDevice('ereader')} type="button">E-reader</button>
      </div>
      <div className={`device-frame ${device}-frame`}>
        <div className="device-speaker" />
        <div className="device-screen">
          <span className="device-kicker">SomaFlix</span>
          <h3>{title}</h3>
          <div className="device-rule" />
          {paragraphs.slice(0, 2).map((paragraph, index) => <p key={`${chapter?.id ?? 'preview'}-${index}`}>{paragraph}</p>)}
          <span className="device-page-number">1</span>
        </div>
      </div>
      {!compact && <p className="device-preview-hint">Preview updates as you write.</p>}
    </div>
  );
}
