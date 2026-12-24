import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface TooltipProps {
  /** Where to point, in pixels from the top left of the chart. */
  x: number;
  y: number;
  chartWidth: number;
  children: ReactNode;
}

const EDGE = 84;

/** A small box above a point of the chart. Near the edges it moves inwards to stay readable. */
export function Tooltip({ x, y, chartWidth, children }: TooltipProps) {
  const middle = Math.min(Math.max(x, EDGE), Math.max(EDGE, chartWidth - EDGE));
  return (
    <div
      className={cn(
        'figures pointer-events-none absolute z-10 w-max -translate-x-1/2 -translate-y-[calc(100%+0.75rem)] rounded-2xl bg-ink px-3.5 py-2 text-sm text-white shadow-lg shadow-black/20',
      )}
      style={{ left: middle, top: y }}
    >
      {children}
    </div>
  );
}
