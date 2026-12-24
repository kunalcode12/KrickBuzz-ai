'use client';

import Link from 'next/link';
import { Card, CardHead } from '@/components/ui/card';
import { useSize } from '@/lib/hooks';
import { cn } from '@/lib/cn';
import { Board } from './board';
import { useLeaderboard } from './leaderboard';

/** The height of one row of the board and the gap below it, in pixels. */
const ROW = 46;

/** The best of this match, with as many rows as the card has room for. */
export function TopPredictors({ className }: { className?: string }) {
  const { rows, me } = useLeaderboard('match');
  const [box, , height] = useSize<HTMLDivElement>();
  const room = Math.max(3, Math.floor((height + 2) / ROW));
  // Fans always see their own row. If they are further down, it takes the last place.
  const isListed = rows?.slice(0, room).some((row) => row.userId === me?.userId);
  const top = me && !isListed ? room - 1 : room;

  return (
    <Card className={cn('grid min-h-0 grid-rows-[auto_1fr] gap-2 overflow-hidden', className)}>
      <CardHead title="Top predictors">
        <Link href="/fans" className="text-muted underline-offset-4 hover:underline">
          This match
        </Link>
      </CardHead>
      <div ref={box} className="grid min-h-0 content-start overflow-hidden">
        {rows?.length === 0 ? (
          <p className="px-2 pt-6 text-center text-balance text-muted">
            Nobody has points yet. Predict the next over and be the first.
          </p>
        ) : (
          <Board rows={rows} me={me} top={top} />
        )}
      </div>
    </Card>
  );
}
