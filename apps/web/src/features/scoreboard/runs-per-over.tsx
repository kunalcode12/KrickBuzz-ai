'use client';

import { OVERS_PER_SIDE, type InningsState } from '@krikbuzz/shared';
import { useId } from 'react';
import { Tooltip } from '@/components/chart/tooltip';
import { useCursor } from '@/components/chart/use-cursor';
import { cn } from '@/lib/cn';
import { useSize } from '@/lib/hooks';
import { expectedRate } from './situation';

const AXIS = 22;
const TOP = 12;
const ROUND = 5;
const NUMBERED = [1, 5, 10, 15, 20];

/** A bar with its two top corners rounded, standing on the baseline. */
const barPath = (x: number, top: number, width: number, base: number) => {
  const r = Math.min(ROUND, width / 2, Math.max(0, base - top));
  return `M${x} ${base}V${top + r}q0-${r} ${r}-${r}h${width - 2 * r}q${r} 0 ${r} ${r}V${base}z`;
};

/** Runs in each over as bars, with stripes for the overs still to come. Sits on the team colour. */
export function RunsPerOver({ innings, className }: { innings: InningsState; className?: string }) {
  const [box, width, height] = useSize<HTMLDivElement>();
  const pattern = useId();
  const step = width / OVERS_PER_SIDE;
  const { index, handlers } = useCursor(OVERS_PER_SIDE, (x) => Math.floor(x / step));

  const expected = expectedRate(innings);
  const { overs, target, closed } = innings;
  const highest = Math.max(12, expected ?? 0, ...overs.map((over) => over.runs));
  const base = height - AXIS;
  const y = (runs: number) => base - (runs / highest) * (base - TOP);
  const barWidth = Math.min(26, step - Math.max(3, step * 0.2));

  const label =
    expected === null || closed
      ? null
      : target === null
        ? `Striped: ${expected.toFixed(1)} an over so far`
        : `Striped: ${expected.toFixed(1)} an over needed`;
  const over = index === null ? undefined : overs[index];

  return (
    <figure className={cn('grid min-h-0 grid-rows-[auto_1fr] gap-1', className)}>
      <figcaption className="flex justify-between gap-4 font-medium">
        <span>Runs in each over</span>
        {label && <span>{label}</span>}
      </figcaption>
      <div ref={box} className="relative min-h-0">
        {width > 0 && (
          <svg
            width={width}
            height={height}
            role="img"
            tabIndex={0}
            aria-label={`Runs in each over for ${innings.batting.city}: ${overs.map((o) => o.runs).join(', ')}`}
            className="absolute inset-0 block touch-pan-y rounded-lg"
            {...handlers}
          >
            <defs>
              <pattern
                id={pattern}
                width="7"
                height="7"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <rect width="1.6" height="7" className="fill-ink/50" />
              </pattern>
            </defs>
            {Array.from({ length: OVERS_PER_SIDE }, (_, i) => {
              const bowled = overs[i];
              const x = i * step + (step - barWidth) / 2;
              const runs = bowled ? bowled.runs : closed ? null : expected;
              const top = runs === null ? base : Math.min(y(runs), base - 2);
              return (
                <g
                  key={i}
                  className={cn(
                    index !== null && index !== i && 'opacity-45',
                    'transition-opacity',
                  )}
                >
                  {runs !== null && (
                    <path
                      d={barPath(x, top, barWidth, base)}
                      className={bowled && 'fill-ink'}
                      fill={bowled ? undefined : `url(#${pattern})`}
                    />
                  )}
                  {Array.from({ length: bowled?.wickets ?? 0 }, (_unused, n) => (
                    <circle
                      key={n}
                      cx={x + barWidth / 2}
                      cy={base - top > 24 ? top + 12 + n * 11 : top - 9 - n * 11}
                      r="4.5"
                      className="fill-white stroke-ink"
                      strokeWidth="1.5"
                    />
                  ))}
                  {NUMBERED.includes(i + 1) && (
                    <text
                      x={x + barWidth / 2}
                      y={height - 4}
                      textAnchor="middle"
                      className="figures fill-ink text-[0.8rem]"
                    >
                      {i + 1}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        )}
        {over && (
          <Tooltip x={(index! + 0.5) * step} y={Math.max(y(over.runs), 46)} chartWidth={width}>
            <b className="font-semibold">
              {over.runs} run{over.runs === 1 ? '' : 's'}
              {over.wickets > 0 && `, ${over.wickets} wicket${over.wickets === 1 ? '' : 's'}`}
            </b>
            <br />
            Over {over.over + 1}, {over.bowler}
          </Tooltip>
        )}
      </div>
    </figure>
  );
}
