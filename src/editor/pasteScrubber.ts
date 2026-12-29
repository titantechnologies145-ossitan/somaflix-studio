const SAFE_INLINE_TAGS = new Set(['a', 'b', 'code', 'del', 'em', 'i', 'mark', 's', 'strong', 'sub', 'sup', 'u']);
const SAFE_BLOCK_TAGS = new Set(['blockquote', 'br', 'code', 'h1', 'h2', 'h3', 'hr', 'li', 'ol', 'p', 'pre', 'ul']);
const DROPPED_TAGS = new Set(['canvas', 'iframe', 'img', 'link', 'meta', 'object', 'script', 'style', 'svg', 'video']);

function styleValue(element: Element, property: string) {
  const style = element.getAttribute('style') ?? '';
  return style.match(new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+)`, 'i'))?.[1].trim().toLowerCase() ?? '';
}

function hasBoldStyle(element: Element) {
  const weight = styleValue(element, 'font-weight');
  return weight === 'bold' || weight === 'bolder' || Number(weight) >= 600;
}

function hasItalicStyle(element: Element) {
  const style = styleValue(element, 'font-style');
  return style === 'italic' || style === 'oblique';
}

function hasUnderlineStyle(element: Element) {
  return styleValue(element, 'text-decoration').includes('underline');
}

function hasStrikeStyle(element: Element) {
  const decoration = styleValue(element, 'text-decoration');
  return decoration.includes('line-through') || decoration.includes('strike');
}

function detectHeadingLevel(element: Element) {
  const tag = element.tagName.toLowerCase();
  if (tag === 'h1' || tag === 'h2' || tag === 'h3') return Number(tag.slice(1));

  const source = `${element.getAttribute('class') ?? ''} ${element.getAttribute('style') ?? ''}`.toLowerCase();
  if (source.includes('title')) return 1;
  const headingMatch = source.match(/(?:mso)?heading\s*([1-3])/);
  return headingMatch ? Number(headingMatch[1]) : null;
}

function normalizeText(value: string, preserveWhitespace: boolean) {
  const normalized = value.replace(/\u00a0/g, ' ');
  if (preserveWhitespace) return normalized;
  return normalized
    .replace(/\t+/g, ' ')
    .replace(/[ ]{2,}/g, ' ')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/\n{3,}/g, '\n\n');
}

function wrapChildren(document: Document, tag: string, children: Node[]) {
  if (!children.length) return children;
  const wrapper = document.createElement(tag);
  children.forEach((child) => wrapper.appendChild(child));
  return [wrapper];
}

function applyInlineFormatting(document: Document, element: Element, children: Node[]) {
  let formatted = children;
  if (hasStrikeStyle(element)) formatted = wrapChildren(document, 's', formatted);
  if (hasUnderlineStyle(element)) formatted = wrapChildren(document, 'u', formatted);
  if (hasItalicStyle(element)) formatted = wrapChildren(document, 'em', formatted);
  if (hasBoldStyle(element)) formatted = wrapChildren(document, 'strong', formatted);
  return formatted;
}

function isBlockElement(element: Element) {
  return SAFE_BLOCK_TAGS.has(element.tagName.toLowerCase()) || element.tagName.toLowerCase() === 'div';
}

function collapseBreaks(nodes: Node[]) {
  const collapsed: Node[] = [];
  let breakRun = 0;
  nodes.forEach((node) => {
    const isBreak = node instanceof HTMLElement && node.tagName.toLowerCase() === 'br';
    if (isBreak) {
      breakRun += 1;
      if (breakRun > 2) return;
    } else {
      breakRun = 0;
    }
    collapsed.push(node);
  });
  return collapsed;
}

function sanitizeNode(node: Node, document: Document, preserveWhitespace = false): Node[] {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = normalizeText(node.textContent ?? '', preserveWhitespace);
    return text ? [document.createTextNode(text)] : [];
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return [];

  const element = node as HTMLElement;
  const sourceTag = element.tagName.toLowerCase();
  if (DROPPED_TAGS.has(sourceTag)) return [];

  const nextPreserveWhitespace = preserveWhitespace || sourceTag === 'pre' || sourceTag === 'code';
  const childNodes = collapseBreaks(Array.from(element.childNodes).flatMap((child) => sanitizeNode(child, document, nextPreserveWhitespace)));

  const headingLevel = detectHeadingLevel(element);
  const hasBlockChildren = Array.from(element.children).some(isBlockElement);
  const isContainer = sourceTag === 'span' || sourceTag === 'font' || sourceTag === 'o:p' || sourceTag !== 'div' && !SAFE_BLOCK_TAGS.has(sourceTag) && !SAFE_INLINE_TAGS.has(sourceTag);

  if (sourceTag === 'div' && hasBlockChildren) return childNodes;
  if (isContainer && !headingLevel) return applyInlineFormatting(document, element, childNodes);

  const targetTag = headingLevel ? `h${headingLevel}` : sourceTag === 'b' ? 'strong' : sourceTag === 'i' ? 'em' : sourceTag === 'del' || sourceTag === 'strike' ? 's' : sourceTag === 'div' ? 'p' : sourceTag;
  if (!SAFE_BLOCK_TAGS.has(targetTag) && !SAFE_INLINE_TAGS.has(targetTag)) return applyInlineFormatting(document, element, childNodes);

  if (targetTag === 'a') {
    const href = element.getAttribute('href') ?? '';
    if (!/^(?:https?:|mailto:|tel:)/i.test(href)) return childNodes;
  }

  const cleanElement = document.createElement(targetTag);
  if (targetTag === 'a') cleanElement.setAttribute('href', element.getAttribute('href') ?? '');
  collapseBreaks(applyInlineFormatting(document, element, childNodes)).forEach((child) => cleanElement.appendChild(child));
  return [cleanElement];
}

export function normalizePastedText(value: string) {
  return normalizeText(value.replace(/\r\n?/g, '\n'), false).trim();
}

function escapeHtml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function plainTextToHtml(value: string) {
  const normalized = normalizePastedText(value);
  if (!normalized) return '';
  return normalized
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

export function sanitizePastedHtml(value: string) {
  if (typeof DOMParser === 'undefined' || typeof document === 'undefined') return plainTextToHtml(value.replace(/<[^>]*>/g, ' '));

  const parsed = new DOMParser().parseFromString(value, 'text/html');
  const root = document.createElement('div');
  collapseBreaks(Array.from(parsed.body.childNodes).flatMap((child) => sanitizeNode(child, document))).forEach((child) => root.appendChild(child));
  return root.innerHTML.trim();
}
