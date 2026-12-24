'use client';

import type { FixtureTeam } from '@krikbuzz/shared';
import { Card, CardHead } from '@/components/ui/card';
import { Crest } from '@/components/ui/crest';
import { useLive, useMatch } from '@/features/live/store';
import { cn } from '@/lib/cn';
import { cheer, useMySide } from './cheering';
import { EmojiBar } from './emoji-bar';

/** Counts as this many cheers for each side, so that the very first one does not win everything. */
const HEAD_START = 6;

interface SideProps {
  team: FixtureTeam;
  side: 0 | 1;
  count: number;
}

function CheerButton({ team, side, count }: SideProps) {
  const mine = useMySide((s) => (s.side === side ? s.taps : 0));
  return (
    <button
      type="button"
      onClick={() => cheer(side)}
      className={cn(
        'group flex min-w-0 items-center gap-2.5 rounded-full text-left transition-transform active:scale-95',
        side === 1 && 'flex-row-reverse text-right',
      )}
    >
      <span
        key={mine}
        className={cn('origin-bottom', mine > 0 && 'animate-[jump_0.45s_var(--ease-soft)]')}
      >
        <Crest team={team} className="size-13 transition-transform group-hover:scale-105" />
      </span>
      <span className="min-w-0">
        <span className="block truncate font-medium">
          <span className="sr-only">Cheer for </span>
          {team.city}
        </span>
        <span className="figures block text-sm text-muted">
          {count.toLocaleString()} cheer{count === 1 ? '' : 's'}
        </span>
      </span>
    </button>
  );
}

/** A tug of war between both sets of fans, and emoji for the ball that has just been bowled. */
export function CrowdCard({ className }: { className?: string }) {
  const match = useMatch();
  const cheers = useLive((s) => s.data?.cheers);
  if (!match || !cheers) return null;
  const [first, second] = match.fixture.teams;
  const share = (cheers[0] + HEAD_START) / (cheers[0] + cheers[1] + 2 * HEAD_START);

  return (
    <Card className={cn('grid content-between gap-3.5', className)}>
      <CardHead title="Who is louder?" />
      <div className="grid gap-3">
        <div className="flex items-center justify-between gap-3">
          <CheerButton team={first} side={0} count={cheers[0]} />
          <CheerButton team={second} side={1} count={cheers[1]} />
        </div>
        <div aria-hidden className="relative flex h-4 gap-1">
          <span
            data-team={first.colour}
            className="rounded-l-full rounded-r-md bg-team transition-[width] duration-700 ease-soft"
            style={{ width: `${share * 100}%` }}
          />
          <span
            data-team={second.colour}
            className="flex-1 rounded-l-md rounded-r-full bg-team stripes text-ink"
          />
        </div>
      </div>
      <EmojiBar />
    </Card>
  );
}
