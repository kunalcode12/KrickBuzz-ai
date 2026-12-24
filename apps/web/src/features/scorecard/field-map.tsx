'use client';

import { surname, type Ball, type InningsState } from '@krikbuzz/shared';
import { useMemo, useState } from 'react';
import { Card, CardHead } from '@/components/ui/card';
import { DIRECTIONS, scatter } from '@/features/scoreboard/regions';
import { cn } from '@/lib/cn';

const CENTRE = { x: 150, y: 158 };
const ROPE = 128;
/** How far the ball went for one, two, three, four and six, compared to the rope. */
const REACH: Record<number, number> = { 1: 0.52, 2: 0.7, 3: 0.86, 4: 1, 6: 1.12 };

interface Hit {
  seq: number;
  runs: number;
  region: string;
  x: number;
  y: number;
}

function toHit(ball: Ball): Hit | null {
  const direction = DIRECTIONS[ball.detail.region];
  const reach = REACH[ball.batRuns];
  if (direction === undefined || reach === undefined) return null;
  const angle = ((direction + scatter(ball.seq)) * Math.PI) / 180;
  return {
    seq: ball.seq,
    runs: ball.batRuns,
    region: ball.detail.region,
    x: CENTRE.x + Math.sin(angle) * ROPE * reach,
    y: CENTRE.y - Math.cos(angle) * ROPE * reach,
  };
}

function bestRegion(hits: Hit[]): { region: string; runs: number } | null {
  const totals = new Map<string, number>();
  for (const { region, runs } of hits) totals.set(region, (totals.get(region) ?? 0) + runs);
  const [best] = [...totals].sort((a, b) => b[1] - a[1]);
  return best ? { region: best[0], runs: best[1] } : null;
}

const LINE: Record<string, string> = {
  six: 'stroke-text stroke-[2.5]',
  four: 'stroke-team-mark stroke-2',
  run: 'stroke-muted/50 stroke-[1.25]',
};
const kindOf = (runs: number) => (runs === 6 ? 'six' : runs === 4 ? 'four' : 'run');

function Count({ kind, label, count }: { kind: string; label: string; count: number }) {
  return (
    <span className="flex items-center gap-2">
      <svg viewBox="0 0 20 8" className="h-2 w-5" aria-hidden>
        <path d="M1 4h18" className={cn('fill-none', LINE[kind])} strokeLinecap="round" />
      </svg>
      <span className="text-muted">
        <b className="figures font-semibold text-text">{count}</b> {label}
      </span>
    </span>
  );
}

/** Where the runs went: one line from the bat for every scoring shot. */
export function FieldMap({ innings, balls }: { innings: InningsState; balls: Ball[] }) {
  const [batter, setBatter] = useState('');
  const hits = useMemo(
    () =>
      balls
        .filter((ball) => ball.innings === innings.number && (!batter || ball.batter === batter))
        .map(toHit)
        .filter((hit) => hit !== null)
        // Big hits go last, so they are drawn on top.
        .sort((a, b) => a.runs - b.runs),
    [balls, innings.number, batter],
  );
  const best = bestRegion(hits);
  const count = (runs: (n: number) => boolean) => hits.filter((hit) => runs(hit.runs)).length;

  return (
    <Card data-team={innings.batting.colour}>
      <CardHead title="Where the runs went">
        <select
          value={batter}
          onChange={(event) => setBatter(event.target.value)}
          aria-label="Show one batter"
          className="min-h-10 max-w-44 rounded-full bg-sunken px-3.5 font-medium outline-offset-2"
        >
          <option value="">All batters</option>
          {innings.batters
            .filter((line) => line.balls > 0)
            .map((line) => (
              <option key={line.name} value={line.name}>
                {surname(line.name)}
              </option>
            ))}
        </select>
      </CardHead>
      <svg
        viewBox="0 0 300 312"
        role="img"
        aria-label={
          best
            ? `${batter || innings.batting.city} scored most towards ${best.region}: ${best.runs} runs`
            : 'No runs off the bat yet'
        }
        className="mx-auto mt-2 w-full max-w-90"
      >
        <circle
          cx={CENTRE.x}
          cy={CENTRE.y}
          r={ROPE}
          className="fill-sunken stroke-line"
          strokeWidth="3"
        />
        <circle
          cx={CENTRE.x}
          cy={CENTRE.y - 14}
          r="58"
          className="fill-none stroke-muted/35"
          strokeDasharray="3 5"
        />
        <rect
          x={CENTRE.x - 6}
          y={CENTRE.y - 34}
          width="12"
          height="40"
          rx="3"
          className="fill-butter"
        />
        <g key={batter} strokeLinecap="round" className="animate-fade">
          {hits.map((hit) => (
            <g key={hit.seq}>
              <line
                x1={CENTRE.x}
                y1={CENTRE.y}
                x2={hit.x}
                y2={hit.y}
                className={LINE[kindOf(hit.runs)]}
              />
              {hit.runs === 6 && <circle cx={hit.x} cy={hit.y} r="4" className="fill-text" />}
              {hit.runs === 4 && (
                <circle
                  cx={hit.x}
                  cy={hit.y}
                  r="3.5"
                  className="fill-card stroke-team-mark stroke-2"
                />
              )}
            </g>
          ))}
        </g>
        <g className="fill-muted text-[11px]" textAnchor="middle">
          <text x={CENTRE.x} y="16">
            Straight
          </text>
          <text x="22" y={CENTRE.y + 4}>
            Leg
          </text>
          <text x="280" y={CENTRE.y + 4}>
            Off
          </text>
        </g>
      </svg>
      <div className="mt-2 flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm">
        <Count kind="six" label="sixes" count={count((runs) => runs === 6)} />
        <Count kind="four" label="fours" count={count((runs) => runs === 4)} />
        <Count kind="run" label="ones, twos and threes" count={count((runs) => runs < 4)} />
      </div>
      {best && (
        <p className="mt-3 text-center text-sm text-muted">
          Most of them towards {best.region}: {best.runs} runs
        </p>
      )}
    </Card>
  );
}
