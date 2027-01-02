import type { Editor } from '@tiptap/core';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import type { PointerEvent as ReactPointerEvent } from 'react';

export interface NodeViewOffset {
  offsetX: number;
  offsetY: number;
}

/** Free-position an atomic node by the exact pointer delta, without text-block snapping. */
export function beginNodeViewDrag(
  event: ReactPointerEvent<HTMLElement>,
  editor: Editor,
  getPos: () => number | undefined,
  setDragging: (dragging: boolean) => void,
  currentOffset: NodeViewOffset,
  updateOffset: (offset: NodeViewOffset) => void,
) {
  if (!editor.isEditable || event.button !== 0) return;

  event.preventDefault();
  event.stopPropagation();

  const pointerId = event.pointerId;
  const startX = event.clientX;
  const startY = event.clientY;
  const source = event.currentTarget;
  const visual = source.querySelector<HTMLElement>('.shape-figure-art, img');
  const visualBounds = (visual ?? source).getBoundingClientRect();
  const offsetX = Math.max(0, Math.min(visualBounds.width, startX - visualBounds.left));
  const offsetY = Math.max(0, Math.min(visualBounds.height, startY - visualBounds.top));
  const ghost = document.createElement('div');
  ghost.className = 'studio-media-drag-ghost';
  ghost.setAttribute('aria-hidden', 'true');
  ghost.style.width = `${visualBounds.width}px`;
  ghost.style.height = `${visualBounds.height}px`;
  if (visual) {
    const preview = visual.cloneNode(true) as HTMLElement;
    preview.style.width = '100%';
    preview.style.height = '100%';
    preview.style.maxWidth = 'none';
    preview.style.margin = '0';
    ghost.append(preview);
  }
  let moved = false;
  let finished = false;
  setDragging(true);

  const cleanup = () => {
    if (finished) return;
    finished = true;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp, true);
    window.removeEventListener('mouseup', onUp, true);
    window.removeEventListener('pointercancel', cleanup);
    window.removeEventListener('blur', cleanup);
    ghost.remove();
    setDragging(false);
  };

  const onMove = (moveEvent: PointerEvent) => {
    if (moveEvent.pointerId !== pointerId) return;
    if (!moved && Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) >= 0.5) {
      moved = true;
      ghost.style.left = `${moveEvent.clientX - offsetX}px`;
      ghost.style.top = `${moveEvent.clientY - offsetY}px`;
      document.body.append(ghost);
      requestAnimationFrame(() => {
        if (ghost.isConnected) ghost.style.opacity = '0.58';
      });
    }
    if (moved) {
      ghost.style.left = `${moveEvent.clientX - offsetX}px`;
      ghost.style.top = `${moveEvent.clientY - offsetY}px`;
    }
  };

  const onUp = (upEvent: Event) => {
    if (editor.isDestroyed) {
      cleanup();
      return;
    }
    let nodePos: number | undefined;
    try {
      nodePos = getPos();
    } catch {
      cleanup();
      return;
    }
    if (typeof nodePos !== 'number') {
      cleanup();
      return;
    }
    const view = editor.view;
    const node = view.state.doc.nodeAt(nodePos);
    if (!node) {
      cleanup();
      return;
    }
    if (!moved) {
      view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, nodePos)));
      cleanup();
      view.focus();
      return;
    }
    const pointer = upEvent as MouseEvent;
    updateOffset({
      offsetX: currentOffset.offsetX + pointer.clientX - startX,
      offsetY: currentOffset.offsetY + pointer.clientY - startY,
    });
    const afterNode = view.state.doc.resolve(Math.min(nodePos + node.nodeSize, view.state.doc.content.size));
    view.dispatch(view.state.tr.setSelection(TextSelection.near(afterNode, 1)));
    cleanup();
    view.focus();
  };

  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp, true);
  window.addEventListener('mouseup', onUp, true);
  window.addEventListener('pointercancel', cleanup);
  window.addEventListener('blur', cleanup);
}
