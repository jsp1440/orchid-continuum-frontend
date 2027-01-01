import { useCallback, useEffect, useRef, useState } from 'react';

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 8;
export interface View { scale: number; x: number; y: number }
export const HOME: View = { scale: 1, x: 0, y: 0 };

/** Keeps the picture covering its frame, so it can never be dragged out of sight. */
export function clampView(view: View, width: number, height: number): View {
  const scale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.scale));
  return {
    scale,
    x: Math.min(0, Math.max(width * (1 - scale), view.x)),
    y: Math.min(0, Math.max(height * (1 - scale), view.y)),
  };
}

/** Zooms while the point (px, py) stays under the finger. */
export function zoomAt(view: View, factor: number, px: number, py: number, width: number, height: number): View {
  const scale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.scale * factor));
  const ratio = scale / view.scale;
  return clampView({ scale, x: px - (px - view.x) * ratio, y: py - (py - view.y) * ratio }, width, height);
}

/** Pinch, drag, double-tap, trackpad and button zoom for one framed picture. */
export function usePanZoom(resetKey: string) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>(HOME);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const lastTap = useRef({ time: 0, x: 0, y: 0 });
  const moved = useRef(false);

  useEffect(() => { setView(HOME); pointers.current.clear(); }, [resetKey]);

  const size = () => {
    const rect = frameRef.current?.getBoundingClientRect();
    return { left: rect?.left ?? 0, top: rect?.top ?? 0, width: rect?.width ?? 1, height: rect?.height ?? 1 };
  };

  const zoomBy = useCallback((factor: number) => {
    const { width, height } = size();
    setView((current) => zoomAt(current, factor, width / 2, height / 2, width, height));
  }, []);

  /** Centres a point given as a fraction of the picture. */
  const zoomTo = useCallback((fx: number, fy: number, scale: number) => {
    const { width, height } = size();
    setView(clampView({ scale, x: width / 2 - fx * width * scale, y: height / 2 - fy * height * scale }, width, height));
  }, []);

  const panBy = useCallback((dx: number, dy: number) => {
    const { width, height } = size();
    setView((current) => clampView({ ...current, x: current.x + dx, y: current.y + dy }, width, height));
  }, []);

  // React attaches wheel listeners as passive; zooming must be able to stop the page scrolling.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return undefined;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const { left, top, width, height } = size();
      setView((current) => zoomAt(current, Math.exp(-event.deltaY * 0.01), event.clientX - left, event.clientY - top, width, height));
    };
    frame.addEventListener('wheel', onWheel, { passive: false });
    return () => frame.removeEventListener('wheel', onWheel);
  }, []);

  const onPointerDown = (event: React.PointerEvent) => {
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 1) moved.current = false;
  };

  const onPointerMove = (event: React.PointerEvent) => {
    const previous = pointers.current.get(event.pointerId);
    if (!previous) return;
    const next = { x: event.clientX, y: event.clientY };
    const { left, top, width, height } = size();
    if (pointers.current.size === 1) {
      if (Math.hypot(next.x - previous.x, next.y - previous.y) < 4 && !moved.current) return;
      moved.current = true;
      setView((current) => clampView({ ...current, x: current.x + next.x - previous.x, y: current.y + next.y - previous.y }, width, height));
    } else {
      moved.current = true;
      const other = [...pointers.current.entries()].find(([id]) => id !== event.pointerId)?.[1];
      if (other) {
        const before = Math.hypot(previous.x - other.x, previous.y - other.y) || 1;
        const after = Math.hypot(next.x - other.x, next.y - other.y) || 1;
        const midX = (next.x + other.x) / 2 - left;
        const midY = (next.y + other.y) / 2 - top;
        const shiftX = (next.x - previous.x) / 2;
        const shiftY = (next.y - previous.y) / 2;
        setView((current) => {
          const zoomed = zoomAt(current, after / before, midX, midY, width, height);
          return clampView({ ...zoomed, x: zoomed.x + shiftX, y: zoomed.y + shiftY }, width, height);
        });
      }
    }
    pointers.current.set(event.pointerId, next);
  };

  const onPointerEnd = (event: React.PointerEvent) => {
    if (!pointers.current.delete(event.pointerId) || event.type !== 'pointerup' || moved.current) return;
    if ((event.target as Element).closest('button')) return;
    const now = event.timeStamp;
    const { left, top, width, height } = size();
    const near = Math.hypot(event.clientX - lastTap.current.x, event.clientY - lastTap.current.y) < 30;
    if (near && now - lastTap.current.time < 320) {
      setView((current) => current.scale > 1.05 ? HOME : zoomAt(current, 2.5, event.clientX - left, event.clientY - top, width, height));
      lastTap.current = { time: 0, x: 0, y: 0 };
    } else {
      lastTap.current = { time: now, x: event.clientX, y: event.clientY };
    }
  };

  return {
    frameRef, view, zoomBy, zoomTo, panBy, reset: () => setView(HOME), wasDragged: () => moved.current,
    handlers: { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd, onPointerLeave: onPointerEnd },
  };
}
