import { useState, type KeyboardEvent, type PointerEvent } from 'react';

/**
 * Follows the mouse, a finger or the arrow keys over a chart with `count` positions, and says which
 * one is being looked at. `positionAt` turns pixels from the left edge into a position.
 */
export function useCursor(count: number, positionAt: (x: number) => number) {
  const [index, setIndex] = useState<number | null>(null);
  const clamp = (i: number) => Math.max(0, Math.min(count - 1, i));

  const handlers = {
    onPointerMove: (event: PointerEvent<SVGSVGElement>) => {
      const { left } = event.currentTarget.getBoundingClientRect();
      setIndex(clamp(positionAt(event.clientX - left)));
    },
    onPointerLeave: () => setIndex(null),
    onBlur: () => setIndex(null),
    onKeyDown: (event: KeyboardEvent<SVGSVGElement>) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (event.key === 'Escape') setIndex(null);
      if (!step) return;
      event.preventDefault();
      setIndex(clamp(index === null ? count - 1 : index + step));
    },
  };
  return { index, handlers };
}
