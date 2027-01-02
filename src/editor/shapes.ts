import type { ShapeFigureAttrs, ShapeFillMode } from '../types/studio';

export type ShapeKind =
  | 'line' | 'elbow' | 'curve' | 'rect' | 'rounded' | 'snipped' | 'beveled'
  | 'text-box' | 'vertical-text-box' | 'ellipse' | 'triangle' | 'right-triangle'
  | 'parallelogram' | 'trapezoid' | 'polygon' | 'pie' | 'pie-wedge' | 'frame'
  | 'donut' | 'no-symbol' | 'brace' | 'bracket' | 'plus' | 'cube' | 'can'
  | 'folded' | 'smiley' | 'heart' | 'lightning' | 'sun' | 'moon' | 'cloud'
  | 'arrow' | 'chevron' | 'bent-arrow' | 'u-turn-arrow' | 'curved-arrow'
  | 'equation' | 'flow-process' | 'flow-terminator' | 'flow-decision'
  | 'flow-data' | 'flow-predefined' | 'flow-storage' | 'flow-document'
  | 'flow-multi-document' | 'flow-manual-input' | 'flow-preparation'
  | 'flow-display' | 'flow-delay' | 'flow-connector' | 'flow-off-page'
  | 'flow-card' | 'flow-tape' | 'flow-junction' | 'flow-sort' | 'star'
  | 'explosion' | 'scroll' | 'ribbon' | 'wave' | 'callout-rect'
  | 'callout-round' | 'callout-oval' | 'callout-cloud' | 'callout-line';

export interface ShapeDefinition {
  id: string;
  label: string;
  kind: ShapeKind;
  variant?: number;
}

export interface ShapeGroup {
  label: string;
  shapes: ShapeDefinition[];
}

const group = (label: string, rows: Array<[string, string, ShapeKind, number?]>): ShapeGroup => ({
  label,
  shapes: rows.map(([id, name, kind, variant]) => ({ id, label: name, kind, variant })),
});

export const SHAPE_GROUPS: ShapeGroup[] = [
  group('Lines', [
    ['line', 'Line', 'line'], ['arrow-line', 'Arrow line', 'line', 1], ['double-arrow-line', 'Double arrow line', 'line', 2],
    ['elbow-connector', 'Elbow connector', 'elbow'], ['elbow-arrow-connector', 'Elbow arrow connector', 'elbow', 1],
    ['elbow-double-arrow', 'Elbow double arrow connector', 'elbow', 2], ['curved-connector', 'Curved connector', 'curve'],
    ['curved-arrow', 'Curved arrow', 'curve', 1], ['curved-double-arrow', 'Curved double arrow', 'curve', 2],
    ['curved-down-arrow-line', 'Curved down arrow', 'curve', 3], ['curved-up-arrow-line', 'Curved up arrow', 'curve', 4],
    ['freeform', 'Freeform', 'curve', 5], ['scribble', 'Scribble', 'curve', 6], ['arc-line', 'Arc', 'curve', 7],
    ['brace-connector', 'Brace connector', 'brace'],
  ]),
  group('Rectangles', [
    ['rectangle', 'Rectangle', 'rect'], ['rounded-rectangle', 'Rounded rectangle', 'rounded'],
    ['snip-single-corner', 'Snip single corner rectangle', 'snipped', 1],
    ['snip-same-side', 'Snip same-side corners rectangle', 'snipped', 2],
    ['snip-diagonal', 'Snip diagonal corners rectangle', 'snipped', 3],
    ['round-single-corner', 'Round single corner rectangle', 'rounded', 1],
    ['round-same-side', 'Round same-side corners rectangle', 'rounded', 2],
    ['round-diagonal', 'Round diagonal corners rectangle', 'rounded', 3],
    ['bevel-rectangle', 'Bevel rectangle', 'beveled'],
  ]),
  group('Basic Shapes', [
    ['text-box', 'Text box', 'text-box'], ['vertical-text-box', 'Vertical text box', 'vertical-text-box'],
    ['oval', 'Oval', 'ellipse'], ['triangle', 'Triangle', 'triangle'], ['right-triangle', 'Right triangle', 'right-triangle'],
    ['parallelogram', 'Parallelogram', 'parallelogram'], ['trapezoid', 'Trapezoid', 'trapezoid'],
    ['diamond', 'Diamond', 'polygon', 4], ['pentagon', 'Pentagon', 'polygon', 5], ['hexagon', 'Hexagon', 'polygon', 6],
    ['heptagon', 'Heptagon', 'polygon', 7], ['octagon', 'Octagon', 'polygon', 8], ['decagon', 'Decagon', 'polygon', 10],
    ['dodecagon', 'Dodecagon', 'polygon', 12], ['pie', 'Pie', 'pie'], ['pie-wedge', 'Pie wedge', 'pie-wedge'],
    ['frame', 'Frame', 'frame'], ['half-frame', 'Half frame', 'frame', 1], ['donut', 'Donut', 'donut'],
    ['no-symbol', 'No symbol', 'no-symbol'], ['arc', 'Arc', 'curve', 7], ['left-brace', 'Left brace', 'brace'],
    ['right-brace', 'Right brace', 'brace', 1], ['left-bracket', 'Left bracket', 'bracket'],
    ['right-bracket', 'Right bracket', 'bracket', 1], ['plus', 'Plus', 'plus'], ['cube', 'Cube', 'cube'],
    ['can', 'Can', 'can'], ['folded-corner', 'Folded corner', 'folded'], ['smiley-face', 'Smiley face', 'smiley'],
    ['heart', 'Heart', 'heart'], ['lightning-bolt', 'Lightning bolt', 'lightning'], ['sun', 'Sun', 'sun'],
    ['moon', 'Moon', 'moon'], ['cloud', 'Cloud', 'cloud'], ['left-right-brace', 'Left-right brace', 'brace', 2],
    ['left-right-bracket', 'Left-right bracket', 'bracket', 2],
  ]),
  group('Block Arrows', [
    ['right-arrow', 'Right arrow', 'arrow', 0], ['left-arrow', 'Left arrow', 'arrow', 1],
    ['up-arrow', 'Up arrow', 'arrow', 2], ['down-arrow', 'Down arrow', 'arrow', 3],
    ['left-right-arrow', 'Left-right arrow', 'arrow', 4], ['up-down-arrow', 'Up-down arrow', 'arrow', 5],
    ['quad-arrow', 'Quad arrow', 'arrow', 6], ['left-right-up-arrow', 'Left-right-up arrow', 'arrow', 7],
    ['bent-arrow', 'Bent arrow', 'bent-arrow'], ['u-turn-arrow', 'U-turn arrow', 'u-turn-arrow'],
    ['left-up-arrow', 'Left-up arrow', 'arrow', 8], ['curved-right-arrow', 'Curved right arrow', 'curved-arrow', 0],
    ['curved-left-arrow', 'Curved left arrow', 'curved-arrow', 1], ['curved-up-arrow', 'Curved up arrow', 'curved-arrow', 2],
    ['curved-down-arrow', 'Curved down arrow', 'curved-arrow', 3], ['notched-right-arrow', 'Notched right arrow', 'arrow', 9],
    ['pentagon-arrow', 'Pentagon arrow', 'arrow', 10], ['chevron', 'Chevron', 'chevron'],
    ['striped-right-arrow', 'Striped right arrow', 'arrow', 11], ['callout-right-arrow', 'Callout right arrow', 'arrow', 12],
    ['notched-left-arrow', 'Notched left arrow', 'arrow', 13], ['left-right-up-down-arrow', 'Four-way arrow', 'arrow', 14],
    ['down-left-arrow', 'Down-left arrow', 'arrow', 15], ['circular-arrow', 'Circular arrow', 'curved-arrow', 4],
    ['left-circular-arrow', 'Left circular arrow', 'curved-arrow', 5], ['swoosh-arrow', 'Swoosh arrow', 'curved-arrow', 6],
    ['right-angle-arrow', 'Right-angle arrow', 'bent-arrow', 1], ['left-right-circular-arrow', 'Left-right circular arrow', 'curved-arrow', 7],
  ]),
  group('Equation Shapes', [
    ['math-plus', 'Plus', 'equation', 0], ['math-minus', 'Minus', 'equation', 1],
    ['math-multiply', 'Multiply', 'equation', 2], ['math-divide', 'Divide', 'equation', 3],
    ['math-equal', 'Equal', 'equation', 4], ['math-not-equal', 'Not equal', 'equation', 5],
  ]),
  group('Flowchart', [
    ['flow-process', 'Process', 'flow-process'], ['flow-alternate-process', 'Alternate process', 'flow-terminator'],
    ['flow-decision', 'Decision', 'flow-decision'], ['flow-data', 'Data', 'flow-data'],
    ['flow-predefined-process', 'Predefined process', 'flow-predefined'], ['flow-internal-storage', 'Internal storage', 'flow-storage'],
    ['flow-document', 'Document', 'flow-document'], ['flow-multiple-documents', 'Multiple documents', 'flow-multi-document'],
    ['flow-stored-data', 'Stored data', 'flow-storage', 1], ['flow-manual-input', 'Manual input', 'flow-manual-input'],
    ['flow-preparation', 'Preparation', 'flow-preparation'], ['flow-display', 'Display', 'flow-display'],
    ['flow-delay', 'Delay', 'flow-delay'], ['flow-sequential-access', 'Sequential access storage', 'flow-storage', 2],
    ['flow-magnetic-disk', 'Magnetic disk', 'flow-storage', 3], ['flow-direct-access', 'Direct access storage', 'flow-storage', 4],
    ['flow-paper-tape', 'Paper tape', 'flow-tape'], ['flow-manual-operation', 'Manual operation', 'flow-preparation', 1],
    ['flow-connector', 'Connector', 'flow-connector'], ['flow-off-page-connector', 'Off-page connector', 'flow-off-page'],
    ['flow-card', 'Card', 'flow-card'], ['flow-punched-tape', 'Punched tape', 'flow-tape', 1],
    ['flow-summing-junction', 'Summing junction', 'flow-junction'], ['flow-or', 'Or', 'flow-junction', 1],
    ['flow-collate', 'Collate', 'flow-sort'], ['flow-sort', 'Sort', 'flow-sort', 1],
    ['flow-extract', 'Extract', 'flow-sort', 2], ['flow-merge', 'Merge', 'flow-sort', 3],
    ['flow-online-storage', 'Online storage', 'flow-storage', 5],
  ]),
  group('Stars and Banners', [
    ['irregular-star', 'Irregular star', 'explosion'], ['star-4', '4-point star', 'star', 4],
    ['star-5', '5-point star', 'star', 5], ['star-6', '6-point star', 'star', 6],
    ['star-8', '8-point star', 'star', 8], ['star-10', '10-point star', 'star', 10],
    ['star-12', '12-point star', 'star', 12], ['star-16', '16-point star', 'star', 16],
    ['star-24', '24-point star', 'star', 24], ['star-32', '32-point star', 'star', 32],
    ['vertical-scroll', 'Vertical scroll', 'scroll'], ['horizontal-scroll', 'Horizontal scroll', 'scroll', 1],
    ['double-vertical-scroll', 'Double vertical scroll', 'scroll', 2], ['double-horizontal-scroll', 'Double horizontal scroll', 'scroll', 3],
    ['wave', 'Wave', 'wave'], ['double-wave', 'Double wave', 'wave', 1],
    ['ribbon', 'Ribbon', 'ribbon'], ['ribbon-down', 'Down ribbon', 'ribbon', 1],
    ['curved-up-ribbon', 'Curved up ribbon', 'ribbon', 2], ['curved-down-ribbon', 'Curved down ribbon', 'ribbon', 3],
  ]),
  group('Callouts', [
    ['rectangular-callout', 'Rectangular callout', 'callout-rect'], ['rounded-rectangular-callout', 'Rounded rectangular callout', 'callout-round'],
    ['oval-callout', 'Oval callout', 'callout-oval'], ['cloud-callout', 'Cloud callout', 'callout-cloud'],
    ['line-callout-1', 'Line callout 1', 'callout-line', 1], ['line-callout-2', 'Line callout 2', 'callout-line', 2],
    ['line-callout-3', 'Line callout 3', 'callout-line', 3], ['line-callout-1-accent', 'Line callout 1 accent', 'callout-line', 4],
    ['line-callout-2-accent', 'Line callout 2 accent', 'callout-line', 5], ['line-callout-3-accent', 'Line callout 3 accent', 'callout-line', 6],
    ['line-callout-1-border', 'Line callout 1 border', 'callout-line', 7], ['line-callout-2-border', 'Line callout 2 border', 'callout-line', 8],
    ['line-callout-3-border', 'Line callout 3 border', 'callout-line', 9], ['line-callout-1-no-border', 'Line callout 1 no border', 'callout-line', 10],
    ['line-callout-2-no-border', 'Line callout 2 no border', 'callout-line', 11], ['line-callout-3-no-border', 'Line callout 3 no border', 'callout-line', 12],
  ]),
];

export const SHAPE_LIBRARY = SHAPE_GROUPS.flatMap((shapeGroup) => shapeGroup.shapes);
export const SHAPE_FILL_COLORS = ['#ffffff', '#111111', '#5f6874', '#4777ca', '#8aa5df', '#8a4eb7', '#d94e84', '#ed7a29', '#f0b429', '#4caa69', '#27ada7', '#6e52c8'];
export const SHAPE_OUTLINE_COLORS = ['#25212a', '#ffffff', '#1d4ed8', '#4777ca', '#8247ad', '#d43f77', '#e36a1d', '#d49a05', '#398a4c', '#168a84', '#5c4cb2', '#8c98aa'];

export interface ShapePresetStyle {
  id: string;
  label: string;
  fill: string;
  gradientEnd: string;
  fillMode: ShapeFillMode;
  outline: string;
  outlineWidth: number;
  outlineStyle: 'solid' | 'dashed';
  shadow: boolean;
}

export const SHAPE_PRESET_STYLES: ShapePresetStyle[] = [
  { id: 'outline', label: 'Outline', fill: '#ffffff', gradientEnd: '#ffffff', fillMode: 'none', outline: '#4777ca', outlineWidth: 2, outlineStyle: 'solid', shadow: false },
  { id: 'solid-blue', label: 'Solid blue', fill: '#4777ca', gradientEnd: '#4777ca', fillMode: 'solid', outline: '#315eaa', outlineWidth: 1, outlineStyle: 'solid', shadow: false },
  { id: 'blue-shadow', label: 'Blue shadow', fill: '#4777ca', gradientEnd: '#315eaa', fillMode: 'solid', outline: '#ffffff', outlineWidth: 2, outlineStyle: 'solid', shadow: true },
  { id: 'bright-blue', label: 'Bright blue', fill: '#376de0', gradientEnd: '#193f9f', fillMode: 'gradient', outline: '#244fa8', outlineWidth: 2, outlineStyle: 'solid', shadow: true },
  { id: 'teal-outline', label: 'Teal outline', fill: '#ffffff', gradientEnd: '#ffffff', fillMode: 'none', outline: '#20aaa3', outlineWidth: 2, outlineStyle: 'solid', shadow: false },
  { id: 'soft-blue', label: 'Soft blue', fill: '#8aa5df', gradientEnd: '#8aa5df', fillMode: 'solid', outline: '#6d8ccc', outlineWidth: 1, outlineStyle: 'solid', shadow: false },
  { id: 'blue-glass', label: 'Blue gradient', fill: '#6f93dc', gradientEnd: '#3d66bd', fillMode: 'gradient', outline: '#dbe7ff', outlineWidth: 2, outlineStyle: 'solid', shadow: true },
  { id: 'dashed', label: 'Dashed outline', fill: '#ffffff', gradientEnd: '#ffffff', fillMode: 'solid', outline: '#4777ca', outlineWidth: 2, outlineStyle: 'dashed', shadow: false },
  { id: 'teal-gradient', label: 'Teal gradient', fill: '#2bb9b5', gradientEnd: '#4777ca', fillMode: 'gradient', outline: '#248f9c', outlineWidth: 1, outlineStyle: 'solid', shadow: false },
  { id: 'lavender', label: 'Lavender', fill: '#a57bd5', gradientEnd: '#7448b8', fillMode: 'gradient', outline: '#66429b', outlineWidth: 1, outlineStyle: 'solid', shadow: true },
  { id: 'rose', label: 'Rose', fill: '#ed8daa', gradientEnd: '#cf4c78', fillMode: 'gradient', outline: '#a63e62', outlineWidth: 1, outlineStyle: 'solid', shadow: false },
  { id: 'soft-shadow', label: 'Soft shadow', fill: '#dfe8fb', gradientEnd: '#9ab5e8', fillMode: 'gradient', outline: '#4777ca', outlineWidth: 1, outlineStyle: 'solid', shadow: true },
];

function safeColor(value: unknown, fallback: string) {
  return typeof value === 'string' && /^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(value) ? value : fallback;
}

export function normalizeShapeAttrs(value: unknown): ShapeFigureAttrs {
  const attrs = value && typeof value === 'object' ? value as Partial<ShapeFigureAttrs> : {};
  const width = Number(attrs.width);
  const height = Number(attrs.height);
  return {
    shape: SHAPE_LIBRARY.some((definition) => definition.id === attrs.shape) ? attrs.shape! : 'rectangle',
    width: Number.isFinite(width) ? Math.max(80, Math.min(640, Math.round(width))) : 260,
    height: Number.isFinite(height) ? Math.max(60, Math.min(480, Math.round(height))) : 150,
    fill: safeColor(attrs.fill, '#4777ca'),
    gradientEnd: safeColor(attrs.gradientEnd, '#315eaa'),
    fillMode: attrs.fillMode === 'gradient' || attrs.fillMode === 'none' ? attrs.fillMode : 'solid',
    outline: safeColor(attrs.outline, '#315eaa'),
    outlineWidth: Number.isFinite(Number(attrs.outlineWidth)) ? Math.max(0, Math.min(8, Number(attrs.outlineWidth))) : 2,
    outlineStyle: attrs.outlineStyle === 'dashed' ? 'dashed' : 'solid',
    shadow: attrs.shadow === true,
    preset: typeof attrs.preset === 'string' ? attrs.preset : 'solid-blue',
    layout: attrs.layout === 'wrap-left' || attrs.layout === 'wrap-right' || attrs.layout === 'top-bottom' || attrs.layout === 'separate-page' ? attrs.layout : 'inline',
    offsetX: Number.isFinite(Number(attrs.offsetX)) ? Number(attrs.offsetX) : 0,
    offsetY: Number.isFinite(Number(attrs.offsetY)) ? Number(attrs.offsetY) : 0,
  };
}

export function createShapeAttrs(shape: string): ShapeFigureAttrs {
  return { ...normalizeShapeAttrs({ shape }), shape };
}

function polygonPath(points: Array<[number, number]>) {
  return points.map(([x, y], index) => `${index ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ') + ' Z';
}

function regularPolygon(sides: number, radiusX = 35, radiusY = 27, rotation = -Math.PI / 2, centerX = 50, centerY = 35) {
  return Array.from({ length: sides }, (_, index) => {
    const angle = rotation + index * Math.PI * 2 / sides;
    return [centerX + Math.cos(angle) * radiusX, centerY + Math.sin(angle) * radiusY] as [number, number];
  });
}

function starPolygon(points: number, outerX = 37, outerY = 28, innerRatio = .48) {
  return Array.from({ length: points * 2 }, (_, index) => {
    const angle = -Math.PI / 2 + index * Math.PI / points;
    const ratio = index % 2 ? innerRatio : 1;
    return [50 + Math.cos(angle) * outerX * ratio, 35 + Math.sin(angle) * outerY * ratio] as [number, number];
  });
}

function rect(x = 13, y = 10, w = 74, h = 50) {
  return `M${x} ${y} H${x + w} V${y + h} H${x} Z`;
}

function roundedRect(radius = 8) {
  return `M22 10 H78 Q${78 + radius} 10 ${78 + radius} ${10 + radius} V${60 - radius} Q${78 + radius} 60 78 60 H22 Q${22 - radius} 60 ${22 - radius} ${60 - radius} V${10 + radius} Q${22 - radius} 10 22 10 Z`;
}

function arrowPoints(direction: number, notched = false, tailWidth = 17): Array<[number, number]> {
  const right: Array<[number, number]> = notched
    ? [[10, 22], [55, 22], [55, 10], [90, 35], [55, 60], [55, 48], [10, 48], [18, 35]]
    : [[10, 23], [57, 23], [57, 10], [90, 35], [57, 60], [57, 47], [10, 47]];
  const rotatePoint = (point: [number, number]) => {
    const [x, y] = point;
    if (direction === 0) return [x, y] as [number, number];
    if (direction === 1) return [100 - x, y] as [number, number];
    if (direction === 2) return [y + 15, 100 - x] as [number, number];
    if (direction === 3) return [85 - y, x] as [number, number];
    return [x, y] as [number, number];
  };
  void tailWidth;
  return right.map(rotatePoint);
}

function flowPath(definition: ShapeDefinition) {
  switch (definition.kind) {
    case 'flow-process': return rect();
    case 'flow-terminator': return roundedRect(14);
    case 'flow-decision': return polygonPath([[50, 6], [88, 35], [50, 64], [12, 35]]);
    case 'flow-data': return polygonPath([[23, 10], [90, 10], [77, 60], [10, 60]]);
    case 'flow-predefined': return rect(15, 10, 70, 50) + ' M23 10 V60 M77 10 V60';
    case 'flow-storage': return definition.variant === 0
      ? rect(15, 10, 70, 50) + ' M20 22 H80 M20 42 H80'
      : `M22 16 C22 10 78 10 78 16 V54 C78 60 22 60 22 54 Z M22 16 C22 22 78 22 78 16`;
    case 'flow-document': return 'M14 10 H86 V52 Q68 45 50 58 Q31 46 14 58 Z';
    case 'flow-multi-document': return 'M23 17 H86 V57 Q68 49 52 62 Q38 51 23 60 Z M16 13 H78 M10 9 H70';
    case 'flow-manual-input': return 'M12 20 L88 10 V60 H12 Z';
    case 'flow-preparation': return polygonPath([[28, 10], [72, 10], [88, 35], [72, 60], [28, 60], [12, 35]]);
    case 'flow-display': return 'M18 10 H74 L90 35 L74 60 H18 L8 35 Z';
    case 'flow-delay': return 'M16 10 H50 A25 25 0 0 1 50 60 H16 Z';
    case 'flow-connector': return 'M50 6 A29 29 0 1 0 50 64 A29 29 0 1 0 50 6 Z';
    case 'flow-off-page': return polygonPath([[12, 10], [88, 10], [50, 64]]);
    case 'flow-card': return 'M20 10 H88 V50 L80 60 H12 V20 Z';
    case 'flow-tape': return 'M12 10 H88 V46 C72 59 28 59 12 46 Z';
    case 'flow-junction': return 'M50 7 A28 28 0 1 0 50 63 A28 28 0 1 0 50 7 Z M50 20 V50 M35 35 H65';
    case 'flow-sort': return definition.variant === 0
      ? polygonPath([[10, 10], [90, 10], [50, 60]])
      : definition.variant === 1
        ? 'M18 12 H82 M18 24 H70 M18 36 H58 M18 48 H46 M18 60 H34'
        : polygonPath([[14, 10], [86, 10], [70, 60], [30, 60]]);
    default: return rect();
  }
}

function shapeParts(definition: ShapeDefinition): Array<{ d: string; fill?: string }> {
  const v = definition.variant ?? 0;
  switch (definition.kind) {
    case 'line': {
      if (v === 2) return [{ d: 'M14 35 H86 M14 35 L25 24 M14 35 L25 46 M86 35 L75 24 M86 35 L75 46', fill: 'none' }];
      if (v === 1) return [{ d: 'M14 52 L77 18 M77 18 L63 18 M77 18 L74 32', fill: 'none' }];
      return [{ d: 'M14 52 L86 18', fill: 'none' }];
    }
    case 'elbow': return [{ d: v === 2 ? 'M12 14 H42 V35 H86 M12 14 L22 7 M12 14 L22 21 M86 35 L76 28 M86 35 L76 42' : v === 1 ? 'M14 12 V52 H78 M78 52 L67 44 M78 52 L68 60' : 'M14 12 V52 H86', fill: 'none' }];
    case 'curve': {
      const paths = ['M14 52 C30 8 70 8 86 52', 'M14 52 C30 8 70 8 83 43 M83 43 L72 35 M83 43 L85 29', 'M14 52 C30 8 70 8 83 43 M83 43 L72 35 M83 43 L85 29', 'M15 14 C10 53 45 62 77 50 M77 50 L65 45 M77 50 L70 61', 'M14 52 C30 8 70 8 83 43 M83 43 L72 35 M83 43 L85 29', 'M12 50 C35 14 52 60 86 18', 'M12 50 C35 14 52 60 86 18', 'M13 51 C37 11 65 17 86 50'];
      const selected = paths[Math.min(v, paths.length - 1)];
      return [{ d: selected, fill: 'none' }];
    }
    case 'rect': return [{ d: rect() }];
    case 'rounded': return [{ d: v === 0 ? roundedRect(8) : v === 1 ? 'M20 10 H80 Q90 10 90 20 V50 Q90 60 80 60 H20 Q10 60 10 50 V20 Q10 10 20 10 Z' : 'M10 22 Q10 10 22 10 H78 Q90 10 90 22 V48 Q90 60 78 60 H22 Q10 60 10 48 Z' }];
    case 'snipped': return [{ d: v === 1 ? 'M25 10 H90 V50 L80 60 H10 V20 Z' : v === 2 ? 'M25 10 H75 L90 25 V60 H25 L10 45 V10 Z' : 'M25 10 H75 L90 25 V60 H10 V25 Z' }];
    case 'beveled': return [{ d: 'M23 10 H77 L90 23 V47 L77 60 H23 L10 47 V23 Z' }];
    case 'text-box': return [{ d: rect(10, 8, 80, 54) }, { d: 'M20 25 H50 M20 36 H70 M20 47 H58', fill: 'none' }];
    case 'vertical-text-box': return [{ d: rect(25, 5, 50, 60) }, { d: 'M40 15 V55 M50 15 V55 M60 15 V55', fill: 'none' }];
    case 'ellipse': return [{ d: 'M50 7 A39 28 0 1 0 50 63 A39 28 0 1 0 50 7 Z' }];
    case 'triangle': return [{ d: polygonPath([[50, 6], [92, 62], [8, 62]]) }];
    case 'right-triangle': return [{ d: polygonPath([[12, 10], [12, 60], [88, 60]]) }];
    case 'parallelogram': return [{ d: polygonPath([[28, 10], [90, 10], [72, 60], [10, 60]]) }];
    case 'trapezoid': return [{ d: polygonPath([[25, 10], [75, 10], [90, 60], [10, 60]]) }];
    case 'polygon': return [{ d: polygonPath(regularPolygon(v >= 3 ? v : 6)) }];
    case 'pie': return [{ d: 'M50 35 L50 7 A28 28 0 1 1 25 50 Z' }];
    case 'pie-wedge': return [{ d: 'M50 35 L50 7 A28 28 0 0 1 78 35 Z' }];
    case 'frame': return [{ d: v === 1 ? 'M12 10 H88 V60 H12 Z M50 10 V60' : 'M10 10 H90 V60 H10 Z M22 22 H78 V48 H22 Z' }];
    case 'donut': return [{ d: 'M50 6 A30 29 0 1 0 50 64 A30 29 0 1 0 50 6 Z M50 23 A13 12 0 1 1 50 47 A13 12 0 1 1 50 23 Z' }];
    case 'no-symbol': return [{ d: 'M50 6 A29 29 0 1 0 50 64 A29 29 0 1 0 50 6 Z M29 15 L71 55', fill: 'none' }];
    case 'brace': return [{ d: v === 1 ? 'M58 8 C42 8 56 27 43 34 C56 41 42 62 58 62 M42 8 C58 8 44 27 57 34 C44 41 58 62 42 62' : v === 2 ? 'M30 8 C45 8 34 27 50 34 C34 41 45 62 30 62 M70 8 C55 8 66 27 50 34 C66 41 55 62 70 62' : 'M58 8 C42 8 56 27 43 34 C56 41 42 62 58 62', fill: 'none' }];
    case 'bracket': return [{ d: v === 1 ? 'M40 10 H62 M50 10 V60 M40 60 H62' : v === 2 ? 'M35 10 H50 V60 H35 M65 10 H50 V60 H65' : 'M60 10 H40 V60 H60', fill: 'none' }];
    case 'plus': return [{ d: 'M41 8 H59 V26 H78 V44 H59 V62 H41 V44 H22 V26 H41 Z' }];
    case 'cube': return [{ d: 'M50 9 L82 25 V51 L50 66 L18 51 V25 Z M18 25 L50 41 L82 25 M50 41 V66 M32 17 L64 33 V58', fill: 'none' }];
    case 'can': return [{ d: 'M20 17 C20 8 80 8 80 17 V53 C80 62 20 62 20 53 Z M20 17 C20 26 80 26 80 17', fill: 'none' }];
    case 'folded': return [{ d: 'M14 10 H68 L88 30 V60 H14 Z M68 10 V30 H88', fill: 'none' }];
    case 'smiley': return [{ d: 'M50 6 A29 29 0 1 0 50 64 A29 29 0 1 0 50 6 Z M38 28 V31 M62 28 V31 M35 43 C42 57 58 57 65 43', fill: 'none' }];
    case 'heart': return [{ d: 'M50 61 C43 54 14 35 14 22 C14 6 35 5 50 21 C65 5 86 6 86 22 C86 35 57 54 50 61 Z' }];
    case 'lightning': return [{ d: polygonPath([[55, 5], [22, 38], [43, 38], [36, 65], [78, 28], [55, 28]]) }];
    case 'sun': return [{ d: 'M50 20 A15 15 0 1 0 50 50 A15 15 0 1 0 50 20 Z M50 5 V14 M50 56 V65 M20 35 H10 M90 35 H80 M28 14 L22 8 M78 62 L72 56 M72 14 L78 8 M22 62 L28 56 M30 19 L24 13 M70 51 L76 57', fill: 'none' }];
    case 'moon': return [{ d: 'M67 10 A28 28 0 1 0 84 52 A24 24 0 0 1 67 10 Z' }];
    case 'cloud': return [{ d: 'M22 55 C8 55 7 35 22 31 C25 13 48 10 57 25 C73 15 91 27 86 42 C98 52 85 62 73 60 H24 Z' }];
    case 'arrow': {
      if (v === 4) return [{ d: polygonPath([[10, 24], [42, 24], [42, 10], [58, 10], [58, 24], [90, 24], [90, 46], [58, 46], [58, 60], [42, 60], [42, 46], [10, 46]]) }];
      if (v === 5) return [{ d: polygonPath([[40, 8], [60, 8], [60, 26], [78, 26], [78, 44], [60, 44], [60, 62], [40, 62], [40, 44], [22, 44], [22, 26], [40, 26]]) }];
      if (v === 6) return [{ d: 'M50 5 L62 24 H73 V14 L93 34 L73 54 V44 H62 L50 64 L38 44 H27 V54 L7 34 L27 14 V24 H38 Z' }];
      if (v >= 8 && v <= 13) return [{ d: polygonPath(arrowPoints(v === 8 ? 2 : v === 13 ? 1 : 0, true)) }];
      if (v === 14) return [{ d: 'M50 5 L62 22 H57 V30 H73 V25 L91 37 L73 49 V44 H57 V52 H62 L50 65 L38 52 H43 V44 H27 V49 L9 37 L27 25 V30 H43 V22 H38 Z' }];
      if (v === 15) return [{ d: polygonPath([[14, 12], [55, 36], [68, 23], [88, 58], [48, 56], [59, 45], [14, 20]]) }];
      return [{ d: polygonPath(arrowPoints(v % 4, v === 9)) }];
    }
    case 'chevron': return [{ d: polygonPath([[10, 10], [52, 10], [90, 35], [52, 60], [10, 60], [48, 35]]) }];
    case 'bent-arrow': return [{ d: v === 1 ? 'M20 58 V30 H58 V14 L88 34 L58 54 V42 H38 V58 Z' : 'M12 50 H45 V22 H63 V10 L90 32 L63 54 V42 H58 V60 H12 Z' }];
    case 'u-turn-arrow': return [{ d: 'M18 58 V30 Q18 12 38 12 H64 V4 L88 22 L64 40 V32 H42 Q34 32 34 40 V58 Z' }];
    case 'curved-arrow': return [{ d: v % 2 ? 'M20 54 C8 24 34 9 58 16 L64 7 L86 25 L59 34 L61 25 C43 20 30 30 39 47 Z' : 'M20 52 C32 62 68 60 70 34 L60 34 L80 8 L92 36 L82 36 C82 68 42 72 20 62 Z' }];
    case 'equation': {
      const paths = ['M45 12 H55 V29 H72 V39 H55 V56 H45 V39 H28 V29 H45 Z', 'M28 29 H72 V39 H28 Z', 'M31 16 L38 9 L50 21 L62 9 L69 16 L57 28 L69 40 L62 47 L50 35 L38 47 L31 40 L43 28 Z', 'M27 29 H73 M50 15 A4 4 0 1 0 50 23 A4 4 0 1 0 50 15 M50 43 A4 4 0 1 0 50 51 A4 4 0 1 0 50 43', 'M25 23 H75 M25 42 H75', 'M25 23 H75 M25 42 H75 M31 54 L69 10'];
      return [{ d: paths[v] ?? paths[0] }];
    }
    case 'flow-process': case 'flow-terminator': case 'flow-decision': case 'flow-data': case 'flow-predefined': case 'flow-storage': case 'flow-document': case 'flow-multi-document': case 'flow-manual-input': case 'flow-preparation': case 'flow-display': case 'flow-delay': case 'flow-connector': case 'flow-off-page': case 'flow-card': case 'flow-tape': case 'flow-junction': case 'flow-sort':
      return [{ d: flowPath(definition), fill: definition.kind === 'flow-connector' ? 'none' : undefined }];
    case 'star': return [{ d: polygonPath(starPolygon(v || 5)) }];
    case 'explosion': return [{ d: polygonPath(starPolygon(16, 39, 29, .7)) }];
    case 'scroll': return [{ d: v % 2 ? 'M17 11 Q8 11 8 20 V50 Q8 59 17 59 H83 Q92 59 92 50 V20 Q92 11 83 11 H17 Z M8 20 Q17 20 17 11 M83 59 Q92 50 92 40' : 'M22 8 H78 V62 H22 Q13 62 13 53 V17 Q13 8 22 8 Z M22 8 Q31 8 31 17 V53 Q31 62 22 62 M78 8 Q69 8 69 17 V53 Q69 62 78 62', fill: 'none' }];
    case 'ribbon': return [{ d: v === 1 ? 'M12 10 H88 V60 L72 50 L58 60 V10 Z' : v === 2 ? 'M10 14 Q50 4 90 14 L77 28 V60 H23 V28 Z' : v === 3 ? 'M10 56 Q50 66 90 56 L77 42 V10 H23 V42 Z' : 'M12 10 H88 V60 L74 48 L60 60 L50 48 L40 60 L26 48 L12 60 Z' }];
    case 'wave': return [{ d: v === 1 ? 'M10 20 C28 2 43 38 60 20 S90 38 90 20 V51 C72 69 57 33 40 51 S10 33 10 51 Z' : 'M10 26 C28 10 43 42 60 26 S90 42 90 26 V52 C72 68 57 36 40 52 S10 36 10 52 Z' }];
    case 'callout-rect': return [{ d: 'M12 10 H88 V46 H46 L28 62 V46 H12 Z' }];
    case 'callout-round': return [{ d: 'M24 10 H76 Q88 10 88 22 V40 Q88 50 76 50 H48 L31 63 V50 H24 Q12 50 12 40 V22 Q12 10 24 10 Z' }];
    case 'callout-oval': return [{ d: 'M50 9 C75 9 89 20 89 34 C89 46 79 54 62 57 L48 65 L46 57 C25 56 11 47 11 34 C11 20 25 9 50 9 Z' }];
    case 'callout-cloud': return [{ d: 'M22 50 C8 50 9 33 20 29 C18 17 33 12 42 20 C51 7 69 12 70 24 C84 18 94 32 85 42 C88 56 70 59 60 52 C50 62 35 57 34 51 Z' }];
    case 'callout-line': return [{ d: v % 3 === 0 ? 'M12 10 H88 V38 H51 L30 61 L38 38 H12 Z' : v % 3 === 1 ? 'M12 10 H88 V38 H62 L40 61 L49 38 H12 Z' : 'M12 10 H88 V38 H72 L52 61 L59 38 H12 Z' }];
    default: return [{ d: rect() }];
  }
}

export function shapeSvgMarkup(shapeId: string, raw: Partial<ShapeFigureAttrs> = {}, width = 260, height = 150, preserveAspectRatio: 'none' | 'xMidYMid meet' = 'none') {
  const attrs = normalizeShapeAttrs({ ...raw, shape: shapeId });
  const definition = SHAPE_LIBRARY.find((entry) => entry.id === attrs.shape) ?? SHAPE_LIBRARY[0];
  const label = definition.label.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[character] ?? character);
  const fill = attrs.fillMode === 'none' ? 'none' : attrs.fillMode === 'gradient' ? 'url(#shape-fill)' : attrs.fill;
  const dash = attrs.outlineStyle === 'dashed' ? ' stroke-dasharray="6 4"' : '';
  const paths = shapeParts(definition).map((part) => `<path d="${part.d}" fill="${part.fill ?? fill}" stroke="${attrs.outline}" stroke-width="${attrs.outlineWidth}" stroke-linejoin="round" stroke-linecap="round"${dash}/>`).join('');
  const filter = attrs.shadow ? ' filter="url(#shape-shadow)"' : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 70" width="${Math.round(width)}" height="${Math.round(height)}" preserveAspectRatio="${preserveAspectRatio}" role="img" aria-label="${label}"><title>${label}</title><defs><linearGradient id="shape-fill" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${attrs.fill}"/><stop offset="100%" stop-color="${attrs.gradientEnd}"/></linearGradient><filter id="shape-shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#171020" flood-opacity=".28"/></filter></defs><g${filter}>${paths}</g></svg>`;
}

export function shapeSvgDomSpec(shapeId: string, raw: Partial<ShapeFigureAttrs> = {}) {
  const attrs = normalizeShapeAttrs({ ...raw, shape: shapeId });
  const definition = SHAPE_LIBRARY.find((entry) => entry.id === attrs.shape) ?? SHAPE_LIBRARY[0];
  const fill = attrs.fillMode === 'none' ? 'none' : attrs.fill;
  const dash = attrs.outlineStyle === 'dashed' ? '6 4' : null;
  const children = shapeParts(definition).map((part) => ['path', {
    d: part.d,
    fill: part.fill ?? fill,
    stroke: attrs.outline,
    'stroke-width': attrs.outlineWidth,
    'stroke-linejoin': 'round',
    'stroke-linecap': 'round',
    ...(dash ? { 'stroke-dasharray': dash } : {}),
  }]);
  return ['svg', { xmlns: 'http://www.w3.org/2000/svg', viewBox: '0 0 100 70', width: attrs.width, height: attrs.height, preserveAspectRatio: 'none', role: 'img', 'aria-label': definition.label }, ['title', definition.label], ...children] as const;
}
