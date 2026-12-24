'use client';

import {
  OVERS_PER_SIDE,
  type ClassicStory,
  type InningsState,
  type MatchState,
} from '@krikbuzz/shared';
import { Tooltip } from '@/components/chart/tooltip';
import { useCursor } from '@/components/chart/use-cursor';
import { useStory, yearOf } from '@/features/classics/classics';
import { cn } from '@/lib/cn';
import { useSize } from '@/lib/hooks';
import { onCourseFor } from './situation';

const LEFT = 34;
const RIGHT = 16;
const TOP = 20;
const BOTTOM = 24;
const EVERY = 50;

interface Point {
  overs: number;
  runs: number;
  /** Not known for the line of a match from years ago. */
  wickets?: number;
}

/** The score after every over, and after the last ball of an unfinished one. */
const pointsOf = (innings: InningsState): Point[] => [
  { overs: 0, runs: 0, wickets: 0 },
  ...innings.overs.map((over) => ({
    overs: over.complete ? over.over + 1 : innings.legalBalls / 6,
    ...over.total,
  })),
];

/** How the same side did on the day this match is taken from. */
function pointsThen(story: ClassicStory, code: string): Point[] {
  const innings = story.teams.indexOf(code) === 0 ? 0 : 1;
  const worm = story.worms[innings];
  const end = story.scores[innings].legalBalls / 6;
  return [
    { overs: 0, runs: 0 },
    ...worm.map((runs, over) => ({ overs: Math.min(over + 1, end), runs })),
  ];
}

/** Drawn like the lines themselves, so nobody has to go by the colour alone. */
const KEYS = {
  batting:
    'relative h-[3px] rounded-full bg-team-mark after:absolute after:top-1/2 after:right-0 after:size-2 after:-translate-y-1/2 after:rounded-full after:bg-team-mark',
  other: 'h-0.5 rounded-full bg-muted',
  then: 'border-t-2 border-dotted border-team-mark',
} as const;

function Key({ name, line }: { name: string; line: keyof typeof KEYS }) {
  return (
    <span className="flex items-center gap-2 text-muted">
      <span aria-hidden className={cn('w-4.5', KEYS[line])} />
      {name}
    </span>
  );
}

/**
 * Both innings on the same scale. The side batting now has its team colour, and its line is thicker
 * and ends in a dot. The other one is thin and grey, so the two stay apart for every pair of teams
 * and for people who see colours differently.
 * When real teams play for a new ending, a dotted line shows how the side batting did back then.
 */
export function RunRace({ match, className }: { match: MatchState; className?: string }) {
  const [box, width, height] = useSize<HTMLDivElement>();
  const current = match.innings.at(-1)!;
  const other = match.innings.length > 1 ? match.innings[0]! : null;
  const { classic } = match.fixture;
  // Not while a match is shown as it was. The line would give away what comes next.
  const { data: story } = useStory(classic?.mode === 'again' ? classic.id : undefined);
  const year = classic ? yearOf(classic.date) : '';

  const mine = pointsOf(current);
  const theirs = other ? pointsOf(other) : [];
  const then = story ? pointsThen(story, current.batting.code) : [];
  const goal = then.at(-1);
  const projected = other || goal ? null : onCourseFor(current);
  const highest =
    Math.max(100, current.target ?? 0, current.runs, projected ?? 0, goal?.runs ?? 0) * 1.08;
  const x = (overs: number) => LEFT + (overs / OVERS_PER_SIDE) * (width - LEFT - RIGHT);
  const y = (runs: number) => height - BOTTOM - (runs / highest) * (height - BOTTOM - TOP);
  const path = (points: Point[]) =>
    points
      .map((p, i) => `${i ? 'L' : 'M'}${x(p.overs).toFixed(1)} ${y(p.runs).toFixed(1)}`)
      .join('');

  const { index, handlers } = useCursor(OVERS_PER_SIDE + 1, (px) =>
    Math.round(((px - LEFT) / (width - LEFT - RIGHT)) * OVERS_PER_SIDE),
  );
  const rows = [
    { city: current.batting.city, points: mine },
    { city: other?.batting.city ?? '', points: theirs },
    { city: `In ${year}`, points: then },
  ].flatMap(({ city, points }) => {
    const point = points.find((p) => p.overs === index);
    return point ? [{ city, ...point }] : [];
  });
  const last = mine.at(-1)!;
  const gridLines = Array.from({ length: Math.floor(highest / EVERY) + 1 }, (_, i) => i * EVERY);

  return (
    <figure
      data-team={current.batting.colour}
      className={cn('grid min-h-0 grid-rows-[auto_1fr] gap-2', className)}
    >
      <figcaption className="flex flex-wrap items-center justify-between gap-x-4">
        <h2 className="text-xl">Run race</h2>
        <span className="flex gap-4 text-sm">
          <Key name={current.batting.city} line="batting" />
          {goal && <Key name={`In ${year}`} line="then" />}
          {other && <Key name={other.batting.city} line="other" />}
        </span>
      </figcaption>
      <div ref={box} className="relative min-h-0">
        {width > 0 && (
          <svg
            width={width}
            height={height}
            role="img"
            tabIndex={0}
            aria-label={`Runs over time. ${current.batting.city} have ${last.runs} after ${last.overs.toFixed(1)} overs.${goal ? ` In ${year} they made ${goal.runs}.` : ''}${other ? ` ${other.batting.city} made ${other.runs}.` : ''}`}
            className="absolute inset-0 block touch-pan-y rounded-lg text-xs"
            {...handlers}
          >
            {gridLines.map((runs) => (
              <g key={runs}>
                <line
                  x1={LEFT}
                  x2={width - RIGHT}
                  y1={y(runs)}
                  y2={y(runs)}
                  className="stroke-line"
                />
                <text
                  x={LEFT - 8}
                  y={y(runs)}
                  textAnchor="end"
                  dominantBaseline="central"
                  className="figures fill-muted"
                >
                  {runs}
                </text>
              </g>
            ))}
            {[5, 10, 15, 20].map((overs) => (
              <text
                key={overs}
                x={x(overs)}
                y={height - 5}
                textAnchor="middle"
                className="figures fill-muted"
              >
                {overs}
              </text>
            ))}

            {current.target !== null && (
              <g>
                <line
                  x1={LEFT}
                  x2={width - RIGHT}
                  y1={y(current.target)}
                  y2={y(current.target)}
                  className="stroke-muted"
                  strokeWidth="1.5"
                  strokeDasharray="6 4"
                />
                <text x={LEFT + 6} y={y(current.target) - 7} className="figures fill-muted">
                  Target {current.target}
                </text>
              </g>
            )}
            {projected !== null && (
              <g>
                <line
                  x1={x(last.overs)}
                  y1={y(last.runs)}
                  x2={x(OVERS_PER_SIDE)}
                  y2={y(projected)}
                  className="stroke-team-mark"
                  strokeWidth="2"
                  strokeDasharray="2 6"
                  strokeLinecap="round"
                />
                <text
                  x={width - RIGHT}
                  y={y(projected) - 9}
                  textAnchor="end"
                  className="figures fill-muted"
                >
                  On course for {projected}
                </text>
              </g>
            )}

            <g fill="none" strokeLinejoin="round" strokeLinecap="round">
              {other && <path d={path(theirs)} className="stroke-muted" strokeWidth="2" />}
              <path
                d={path(then)}
                className="stroke-team-mark"
                strokeWidth="2"
                strokeDasharray="0.5 5"
              />
              <path d={path(mine)} className="stroke-team-mark" strokeWidth="3" />
            </g>
            {current.falls.map((fall) => {
              const [overs, balls] = fall.overs.split('.').map(Number) as [number, number];
              return (
                <circle
                  key={fall.wicket}
                  cx={x(overs + balls / 6)}
                  cy={y(fall.runs)}
                  r="3.5"
                  className="fill-card stroke-team-mark"
                  strokeWidth="2"
                />
              );
            })}
            <circle
              cx={x(last.overs)}
              cy={y(last.runs)}
              r="6"
              className="fill-team-mark stroke-card"
              strokeWidth="2.5"
            />
            {index !== null && (
              <line
                x1={x(index)}
                x2={x(index)}
                y1={TOP}
                y2={height - BOTTOM}
                className="stroke-muted"
              />
            )}
          </svg>
        )}
        {index !== null && rows.length > 0 && (
          <Tooltip
            x={x(index)}
            y={Math.max(76, y(Math.max(...rows.map((row) => row.runs))))}
            chartWidth={width}
          >
            <span className="text-white/70">
              After {index} over{index === 1 ? '' : 's'}
            </span>
            {rows.map((row) => (
              <span key={row.city} className="flex justify-between gap-5">
                {row.city}
                <b className="font-semibold">
                  {row.runs}
                  {row.wickets !== undefined && `/${row.wickets}`}
                </b>
              </span>
            ))}
          </Tooltip>
        )}
      </div>
    </figure>
  );
}
