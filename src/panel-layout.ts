import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';

const storageKey = 'elmali-panel-ratio';
const defaultRatio = 36;
const minPanel = 280;
const railWidth = 20;
function savedRatio() {
  try {
    const value = Number(localStorage.getItem(storageKey) ?? defaultRatio);
    return Number.isFinite(value) && value >= 0 && value <= 100 ? value : defaultRatio;
  } catch { return defaultRatio; }
}

export function usePanelLayout() {
  const workspace = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; width: number } | null>(null);
  const [ratio, setRatio] = useState(savedRatio);
  const [available, setAvailable] = useState(0);
  const [dragging, setDragging] = useState(false);
  const minimum = available > minPanel * 2 ? minPanel / available * 100 : 50;
  const maximum = 100 - minimum;
  const actual = Math.max(minimum, Math.min(maximum, ratio));
  const width = available * actual / 100;

  useEffect(() => {
    const element = workspace.current!;
    const observer = new ResizeObserver(() => {
      const style = getComputedStyle(element);
      setAvailable(Math.max(0, element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - railWidth));
      drag.current = null;
      setDragging(false);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  function update(value: number) {
    const next = Math.max(minimum, Math.min(maximum, value));
    setRatio(next);
    try { localStorage.setItem(storageKey, String(next)); } catch { /* Session resizing still works. */ }
  }
  function reset() {
    setRatio(defaultRatio);
    try { localStorage.removeItem(storageKey); } catch { /* Session reset still works. */ }
  }
  function finish(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }
  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    update(event.key === 'Home' ? minimum : event.key === 'End' ? maximum : actual + (event.key === 'ArrowRight' ? 1 : -1) * (event.shiftKey ? 5 : 1));
  }
  return {
    workspace, width: available ? `${width}px` : '36%', dragging, reset,
    separator: {
      role: 'separator' as const, tabIndex: 0,
      'aria-label': 'Panel genişliği', 'aria-orientation': 'vertical' as const,
      'aria-controls': 'chat-panel code-panel',
      'aria-valuemin': minimum, 'aria-valuemax': maximum, 'aria-valuenow': actual,
      'aria-valuetext': `Sohbet yüzde ${Math.round(actual)}, kod yüzde ${Math.round(100 - actual)}`,
      onKeyDown: keyDown, onDoubleClick: reset,
      onPointerDown(event: PointerEvent<HTMLDivElement>) {
        if (event.button !== 0 || !event.isPrimary) return;
        event.preventDefault();
        event.currentTarget.focus();
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { id: event.pointerId, x: event.clientX, width };
        setDragging(true);
      },
      onPointerMove(event: PointerEvent<HTMLDivElement>) {
        const start = drag.current;
        if (!start || start.id !== event.pointerId || !available) return;
        update((start.width + event.clientX - start.x) / available * 100);
      },
      onPointerUp: finish, onPointerCancel: finish,
      onLostPointerCapture() { drag.current = null; setDragging(false); },
    },
  };
}
