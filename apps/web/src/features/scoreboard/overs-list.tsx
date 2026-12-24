'use client';

import type { InningsState } from '@krikbuzz/shared';
import { surname } from '@krikbuzz/shared';
import { BallDot } from '@/components/ui/ball';
import { Card, CardHead } from '@/components/ui/card';

/** Every over of an innings, newest first, ball by ball. */
export function OversList({ innings }: { innings: InningsState }) {
  return (
    <Card>
      <CardHead title={`${innings.batting.city}, over by over`} />
      {innings.overs.length === 0 && (
        <p className="mt-2 text-muted">The first over is about to start.</p>
      )}
      <ol className="mt-2 divide-y divide-line">
        {innings.overs.toReversed().map((over) => (
          <li key={over.over} className="grid grid-cols-[2.75rem_1fr_auto] items-center gap-3 py-3">
            <span className="display figures text-2xl text-muted">{over.over + 1}</span>
            <div className="min-w-0">
              <div className="flex flex-wrap gap-1.5">
                {over.balls.map((mark, i) => (
                  <BallDot key={i} mark={mark} className="size-7.5 text-sm" />
                ))}
              </div>
              <p className="mt-1.5 truncate text-sm text-muted">{surname(over.bowler)} bowling</p>
            </div>
            <p className="figures text-right">
              <span className="display block text-xl leading-tight">
                {over.runs} run{over.runs === 1 ? '' : 's'}
              </span>
              <span className="text-sm text-muted">
                {over.total.runs}/{over.total.wickets}
              </span>
            </p>
          </li>
        ))}
      </ol>
    </Card>
  );
}
