import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { NodeViewWrapper } from '@tiptap/react';
import type { ReactNodeViewProps } from '@tiptap/react';
import { beginNodeViewDrag } from '../editor/nodeViewDrag';
import { SHAPE_FILL_COLORS, SHAPE_OUTLINE_COLORS, SHAPE_PRESET_STYLES, normalizeShapeAttrs, shapeSvgMarkup } from '../editor/shapes';
import type { ShapeFigureAttrs, ShapeLayout } from '../types/studio';

const resizeHandles = ['top-left', 'top', 'top-right', 'right', 'bottom-right', 'bottom', 'bottom-left', 'left'] as const;

function stopSelection(event: MouseEvent | ReactPointerEvent) {
  event.stopPropagation();
}

export function ShapeFigureView({ node, selected, editor, getPos, updateAttributes, deleteNode }: ReactNodeViewProps) {
  const attrs = normalizeShapeAttrs(node.attrs as Partial<ShapeFigureAttrs>);
  const canEdit = editor.isEditable;
  const [draftSize, setDraftSize] = useState<{ width: number; height: number } | null>(null);
  const [toolsSide, setToolsSide] = useState<'above' | 'below'>('below');
  const [toolsMaxHeight, setToolsMaxHeight] = useState(360);
  const [isDragging, setIsDragging] = useState(false);
  const wrapperRef = useRef<HTMLElement | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const size = draftSize ?? { width: attrs.width, height: attrs.height };

  useEffect(() => () => cleanupRef.current?.(), []);
  useLayoutEffect(() => {
    if (!selected || !canEdit) return;
    const updatePosition = () => {
      const bounds = wrapperRef.current?.getBoundingClientRect();
      if (!bounds) return;
      const below = Math.max(160, window.innerHeight - bounds.bottom - 24);
      const above = Math.max(160, bounds.top - 24);
      const side = below < 340 && above > below ? 'above' : 'below';
      setToolsSide(side);
      setToolsMaxHeight(Math.min(360, side === 'above' ? above : below));
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [selected, canEdit, size.width, size.height]);

  const beginResize = (handle: string) => (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    cleanupRef.current?.();
    const startX = event.clientX;
    const startY = event.clientY;
    const startWidth = attrs.width;
    const startHeight = attrs.height;
    let nextSize = { width: startWidth, height: startHeight };

    const move = (pointerEvent: PointerEvent) => {
      if (pointerEvent.pointerId !== event.pointerId) return;
      const dx = pointerEvent.clientX - startX;
      const dy = pointerEvent.clientY - startY;
      const widthDelta = handle.includes('right') ? dx : handle.includes('left') ? -dx : 0;
      const heightDelta = handle.includes('bottom') ? dy : handle.includes('top') ? -dy : 0;
      nextSize = {
        width: Math.max(80, Math.min(640, Math.round(startWidth + widthDelta))),
        height: Math.max(60, Math.min(480, Math.round(startHeight + heightDelta))),
      };
      setDraftSize(nextSize);
    };
    const finish = (pointerEvent: PointerEvent) => {
      if (pointerEvent.pointerId !== event.pointerId) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      cleanupRef.current = null;
      updateAttributes(nextSize);
      setDraftSize(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
    cleanupRef.current = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
    };
  };

  const applyPreset = (presetId: string) => {
    const preset = SHAPE_PRESET_STYLES.find((item) => item.id === presetId);
    if (preset) updateAttributes({ ...preset });
  };
  const updateFill = (fill: string) => updateAttributes({ fill, fillMode: 'solid', preset: 'custom' });
  const updateGradientEnd = (gradientEnd: string) => updateAttributes({ gradientEnd, fillMode: 'gradient', preset: 'custom' });
  const updateOutline = (outline: string) => updateAttributes({ outline, preset: 'custom' });

  return (
    <NodeViewWrapper
      as="figure"
      ref={wrapperRef}
      className={`shape-figure-node ${selected ? 'is-selected' : ''} ${isDragging ? 'is-dragging' : ''}`}
      onPointerDown={(event: ReactPointerEvent<HTMLElement>) => {
        if (event.target instanceof Element && event.target.closest('.shape-figure-tools, .shape-resize-handle, button, input, select, textarea')) return;
        beginNodeViewDrag(
          event,
          editor,
          getPos,
          setIsDragging,
          { offsetX: attrs.offsetX, offsetY: attrs.offsetY },
          (offset) => updateAttributes(offset),
        );
      }}
      data-shape-figure
      data-shape={attrs.shape}
      data-layout={attrs.layout}
      data-offset-x={attrs.offsetX}
      data-offset-y={attrs.offsetY}
      data-tools-side={toolsSide}
      aria-label={`Shape: ${attrs.shape.replace(/-/g, ' ')}`}
      style={{ width: `${size.width}px`, maxWidth: '100%', transform: `translate3d(${attrs.offsetX}px, ${attrs.offsetY}px, 0)` }}
    >
      <div className="shape-figure-art" style={{ width: '100%', height: `${size.height}px` }} dangerouslySetInnerHTML={{ __html: shapeSvgMarkup(attrs.shape, attrs, size.width, size.height) }} />
      {selected && canEdit && !isDragging && resizeHandles.map((handle) => (
        <button key={handle} className={`shape-resize-handle shape-resize-${handle}`} type="button" aria-label={`Resize shape from ${handle.replace('-', ' ')}`} title={`Resize from ${handle.replace('-', ' ')}`} onPointerDown={beginResize(handle)} />
      ))}
      {selected && canEdit && !isDragging && (
        <div className="shape-figure-tools" contentEditable={false} onMouseDown={stopSelection} style={{ '--shape-tools-max-height': `${toolsMaxHeight}px` } as CSSProperties}>
          <div className="shape-tools-topline">
            <label>Layout
              <select aria-label="Shape layout" value={attrs.layout} onChange={(event) => updateAttributes({ layout: event.currentTarget.value as ShapeLayout })}>
                <option value="inline">In line with text</option>
                <option value="wrap-left">Wrap text left</option>
                <option value="wrap-right">Wrap text right</option>
                <option value="top-bottom">Top and bottom</option>
                <option value="separate-page">Separate page</option>
              </select>
            </label>
            <span className="shape-size-readout">{size.width} × {size.height} px</span>
            <button type="button" className="shape-delete-button" aria-label="Delete shape" title="Delete shape" onClick={deleteNode}>Delete</button>
          </div>
          <div className="shape-tool-section">
            <strong>Preset styles</strong>
            <div className="shape-preset-grid">
              {SHAPE_PRESET_STYLES.map((preset) => (
                <button key={preset.id} type="button" className={attrs.preset === preset.id ? 'active' : ''} aria-label={preset.label} title={preset.label} onClick={() => applyPreset(preset.id)}>
                  <span className="shape-preset-preview" style={{ background: preset.fillMode === 'none' ? 'transparent' : preset.fillMode === 'gradient' ? `linear-gradient(135deg, ${preset.fill}, ${preset.gradientEnd})` : preset.fill, border: `${preset.outlineWidth}px ${preset.outlineStyle} ${preset.outline}`, boxShadow: preset.shadow ? '0 3px 7px #0005' : 'none' }}>Abc</span>
                </button>
              ))}
            </div>
          </div>
          <div className="shape-color-columns">
            <div className="shape-tool-section">
              <strong>Fill color</strong>
              <div className="shape-fill-modes" role="group" aria-label="Shape fill mode">
                <button type="button" className={attrs.fillMode === 'none' ? 'active' : ''} aria-pressed={attrs.fillMode === 'none'} onClick={() => updateAttributes({ fillMode: 'none', preset: 'custom' })}>No fill</button>
                <button type="button" className={attrs.fillMode === 'solid' ? 'active' : ''} aria-pressed={attrs.fillMode === 'solid'} onClick={() => updateAttributes({ fillMode: 'solid', preset: 'custom' })}>Solid</button>
                <button type="button" className={attrs.fillMode === 'gradient' ? 'active' : ''} aria-pressed={attrs.fillMode === 'gradient'} onClick={() => updateAttributes({ fillMode: 'gradient', preset: 'custom' })}>Gradient</button>
              </div>
              <div className="shape-color-grid">
                {SHAPE_FILL_COLORS.map((color) => <button key={color} type="button" className={attrs.fill.toLowerCase() === color.toLowerCase() ? 'active' : ''} aria-label={`Fill ${color}`} title={`Fill ${color}`} style={{ backgroundColor: color }} onClick={() => updateFill(color)} />)}
                <label className="shape-custom-color" title="Custom fill color">+
                  <input aria-label="Custom fill color" type="color" value={attrs.fill} onChange={(event) => updateFill(event.currentTarget.value)} />
                </label>
              </div>
              {attrs.fillMode === 'gradient' && <div className="shape-gradient-end-row"><span>Gradient end</span><div className="shape-color-grid">{SHAPE_FILL_COLORS.slice(2, 9).map((color) => <button key={color} type="button" className={attrs.gradientEnd.toLowerCase() === color.toLowerCase() ? 'active' : ''} aria-label={`Gradient end ${color}`} title={`Gradient end ${color}`} style={{ backgroundColor: color }} onClick={() => updateGradientEnd(color)} />)}<label className="shape-custom-color" title="Custom gradient end">+<input aria-label="Custom gradient end" type="color" value={attrs.gradientEnd} onChange={(event) => updateGradientEnd(event.currentTarget.value)} /></label></div></div>}
            </div>
            <div className="shape-tool-section">
              <strong>Outline color</strong>
              <div className="shape-color-grid">
                {SHAPE_OUTLINE_COLORS.map((color) => <button key={color} type="button" className={attrs.outline.toLowerCase() === color.toLowerCase() ? 'active' : ''} aria-label={`Outline ${color}`} title={`Outline ${color}`} style={{ backgroundColor: color }} onClick={() => updateOutline(color)} />)}
                <label className="shape-custom-color" title="Custom outline color">+
                  <input aria-label="Custom outline color" type="color" value={attrs.outline} onChange={(event) => updateOutline(event.currentTarget.value)} />
                </label>
              </div>
            </div>
          </div>
          <label className="shape-outline-width">Outline width
            <select aria-label="Shape outline width" value={attrs.outlineWidth} onChange={(event) => updateAttributes({ outlineWidth: Number(event.currentTarget.value), preset: 'custom' })}>
              {[0, 1, 2, 3, 4, 6, 8].map((value) => <option value={value} key={value}>{value}px</option>)}
            </select>
          </label>
        </div>
      )}
    </NodeViewWrapper>
  );
}
