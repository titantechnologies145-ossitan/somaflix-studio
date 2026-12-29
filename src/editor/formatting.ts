import { Extension, Mark, mergeAttributes } from '@tiptap/core';

const lineHeights = new Set(['1', '1.15', '1.5', '2']);
const borderStyles = new Set(['none', 'bottom', 'box']);
const directions = new Set(['auto', 'ltr', 'rtl']);

export function safeFormatColor(value: unknown): string | null {
  return typeof value === 'string' && /^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(value) ? value.toLowerCase() : null;
}

function safeFontFamily(value: unknown) {
  if (typeof value !== 'string') return null;
  const normalized = value.replace(/^['"]|['"]$/g, '').trim();
  return /^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,63}$/u.test(normalized) ? normalized : null;
}

export function safeTextGradient(value: unknown) {
  if (typeof value !== 'string') return null;
  const match = value.trim().match(/^linear-gradient\(\s*(\d{1,3})deg\s*,\s*(#[\da-f]{6})\s*,\s*(#[\da-f]{6})\s*\)$/i);
  if (!match || Number(match[1]) > 359) return null;
  return `linear-gradient(${Number(match[1])}deg, ${match[2].toLowerCase()}, ${match[3].toLowerCase()})`;
}

function safeFontSize(value: unknown) {
  if (typeof value !== 'string') return null;
  const match = value.trim().match(/^(\d{1,2})(px|pt)$/i);
  if (!match) return null;
  const size = Number(match[1]);
  return size >= 8 && size <= 72 ? `${size}${match[2].toLowerCase()}` : null;
}

function safeIndent(value: unknown) {
  const parsed = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN;
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= 8 ? parsed : 0;
}

function safeSpacing(value: unknown) {
  const parsed = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN;
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= 48 ? parsed : null;
}

export const TextStyle = Mark.create({
  name: 'textStyle',
  priority: 100,

  addAttributes() {
    return {
      fontFamily: {
        default: null,
        parseHTML: (element) => safeFontFamily((element as HTMLElement).style.fontFamily),
        renderHTML: (attributes) => {
          const font = safeFontFamily(attributes.fontFamily);
          return font ? { style: `font-family: '${font}'` } : {};
        },
      },
      fontSize: {
        default: null,
        parseHTML: (element) => safeFontSize((element as HTMLElement).style.fontSize),
        renderHTML: (attributes) => attributes.fontSize ? { style: `font-size: ${attributes.fontSize}` } : {},
      },
      color: {
        default: null,
        parseHTML: (element) => safeFormatColor((element as HTMLElement).style.color),
        renderHTML: (attributes) => attributes.color ? { style: `color: ${attributes.color}` } : {},
      },
      backgroundColor: {
        default: null,
        parseHTML: (element) => safeFormatColor((element as HTMLElement).style.backgroundColor),
        renderHTML: (attributes) => attributes.backgroundColor ? { style: `background-color: ${attributes.backgroundColor}` } : {},
      },
      gradient: {
        default: null,
        parseHTML: (element) => safeTextGradient((element as HTMLElement).dataset.sfGradient) ?? safeTextGradient((element as HTMLElement).style.backgroundImage),
        renderHTML: (attributes) => {
          const gradient = safeTextGradient(attributes.gradient);
          return gradient ? { 'data-sf-gradient': gradient, class: 'somaflix-gradient-text', style: `background-image: ${gradient}` } : {};
        },
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[style]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes), 0];
  },
});

export const HighlightText = Mark.create({
  name: 'highlight',
  addAttributes() {
    return {
      color: {
        default: '#f3d36b',
        parseHTML: (element) => safeFormatColor((element as HTMLElement).dataset.sfHighlight) ?? safeFormatColor((element as HTMLElement).style.backgroundColor) ?? '#f3d36b',
        renderHTML: (attributes) => {
          const color = safeFormatColor(attributes.color);
          return color ? { 'data-sf-highlight': color, style: `background-color: ${color}` } : {};
        },
      },
    };
  },
  parseHTML() {
    return [{ tag: 'mark' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['mark', mergeAttributes(HTMLAttributes), 0];
  },
});

export const OutlinedText = Mark.create({
  name: 'outlinedText',
  addAttributes() {
    return {
      color: {
        default: '#8a45c4',
        parseHTML: (element) => safeFormatColor((element as HTMLElement).dataset.sfOutline) ?? '#8a45c4',
        renderHTML: (attributes) => {
          const color = safeFormatColor(attributes.color) ?? '#8a45c4';
          return { 'data-sf-outline': color, style: `-webkit-text-stroke: 1px ${color}; paint-order: stroke fill` };
        },
      },
    };
  },
  parseHTML() {
    return [{ tag: 'span[data-sf-outline]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes({ class: 'somaflix-outlined' }, HTMLAttributes), 0];
  },
});

export const SuperscriptText = Mark.create({
  name: 'superscript',
  excludes: 'subscript',
  parseHTML: () => [{ tag: 'sup' }],
  renderHTML: () => ['sup', 0],
});

export const SubscriptText = Mark.create({
  name: 'subscript',
  excludes: 'superscript',
  parseHTML: () => [{ tag: 'sub' }],
  renderHTML: () => ['sub', 0],
});

export const BlockFormatting = Extension.create({
  name: 'blockFormatting',

  addGlobalAttributes() {
    return [{
      types: ['paragraph', 'heading'],
      attributes: {
        textAlign: {
          default: null,
          parseHTML: (element) => {
            const value = (element as HTMLElement).dataset.sfAlign || (element as HTMLElement).style.textAlign;
            return ['left', 'center', 'right', 'justify'].includes(value) ? value : null;
          },
          renderHTML: (attributes) => ['left', 'center', 'right', 'justify'].includes(attributes.textAlign) ? { 'data-sf-align': attributes.textAlign, style: `text-align: ${attributes.textAlign}` } : {},
        },
        lineHeight: {
          default: null,
          parseHTML: (element) => {
            const value = (element as HTMLElement).dataset.sfLineHeight || (element as HTMLElement).style.lineHeight;
            return lineHeights.has(value) ? value : null;
          },
          renderHTML: (attributes) => lineHeights.has(attributes.lineHeight) ? { 'data-sf-line-height': attributes.lineHeight, style: `line-height: ${attributes.lineHeight}` } : {},
        },
        paragraphSpacing: {
          default: null,
          parseHTML: (element) => safeSpacing((element as HTMLElement).dataset.sfSpacing),
          renderHTML: (attributes) => {
            const spacing = safeSpacing(attributes.paragraphSpacing);
            return spacing === null ? {} : { 'data-sf-spacing': String(spacing), style: `margin-block-end: ${spacing}px` };
          },
        },
        shading: {
          default: null,
          parseHTML: (element) => safeFormatColor((element as HTMLElement).dataset.sfShading) ?? safeFormatColor((element as HTMLElement).style.backgroundColor),
          renderHTML: (attributes) => {
            const color = safeFormatColor(attributes.shading);
            return color ? { 'data-sf-shading': color, style: `background-color: ${color}` } : {};
          },
        },
        borderStyle: {
          default: 'none',
          parseHTML: (element) => {
            const value = (element as HTMLElement).dataset.sfBorder;
            return typeof value === 'string' && borderStyles.has(value) ? value : 'none';
          },
          renderHTML: (attributes) => {
            if (!borderStyles.has(attributes.borderStyle) || attributes.borderStyle === 'none') return {};
            const style = attributes.borderStyle === 'bottom'
              ? 'border-bottom: 1px solid #9b63c8; padding-bottom: .25em'
              : 'border: 1px solid #9b63c8; border-radius: .25em; padding: .25em .4em';
            return { 'data-sf-border': attributes.borderStyle, style };
          },
        },
        indentLevel: {
          default: 0,
          parseHTML: (element) => safeIndent((element as HTMLElement).dataset.sfIndent),
          renderHTML: (attributes) => {
            const level = safeIndent(attributes.indentLevel);
            return level === 0 ? {} : { 'data-sf-indent': String(level), style: `margin-inline-start: ${level * 1.5}em` };
          },
        },
        textDirection: {
          default: 'auto',
          parseHTML: (element) => {
            const value = (element as HTMLElement).dataset.sfDirection || (element as HTMLElement).dir || 'auto';
            return directions.has(value) ? value : 'auto';
          },
          renderHTML: (attributes) => attributes.textDirection === 'ltr' || attributes.textDirection === 'rtl'
            ? { 'data-sf-direction': attributes.textDirection, dir: attributes.textDirection }
            : {},
        },
      },
    }];
  },
});
