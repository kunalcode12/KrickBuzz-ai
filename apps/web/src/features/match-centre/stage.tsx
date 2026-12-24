'use client';

import dynamic from 'next/dynamic';
import { Segmented } from '@/components/ui/tabs';
import { FloatingEmoji } from '@/features/cheering/floating';
import { ClassicNote } from '@/features/classics/classic-note';
import { useLive, useMatch } from '@/features/live/store';
import { Hero } from '@/features/scoreboard/hero';
import { LastResult } from '@/features/scoreboard/last-result';
import { Scoreboard } from '@/features/scoreboard/scoreboard';
import { cn } from '@/lib/cn';
import { setView, useView, type View } from './view';

const STADIUM_SIZE = 'h-[min(34rem,66dvh)] rounded-[2rem] lg:h-[34rem]';

/** Three.js is the biggest file of the whole website, so it only loads for those who want it. */
const Stadium = dynamic(() => import('@/features/stadium/stadium').then((m) => m.Stadium), {
  ssr: false,
  loading: () => <div className={cn('skeleton', STADIUM_SIZE)} />,
});

const VIEWS = [
  { value: 'score', label: 'Scoreboard' },
  { value: 'stadium', label: 'Stadium' },
] as const;

/** The match itself, as numbers or as a game in a stadium, and the switch between the two. */
export function Stage({ wide = false }: { wide?: boolean }) {
  const view = useView((s) => s.view);
  const isLive = useLive((s) => s.kind === 'live');
  const teams = useMatch()?.fixture.teams;
  const switcher = (
    <Segmented<View>
      tone="page"
      label="How to watch"
      options={VIEWS}
      value={view}
      onChange={setView}
      className={wide ? 'w-64 shrink-0' : undefined}
    />
  );

  return (
    <div className="grid gap-3 *:min-w-0">
      {wide ? (
        <div className="flex items-end justify-between gap-4 px-1">
          <div className="min-w-0">
            <h2 className="truncate text-2xl xl:text-3xl">
              {teams?.[0].name} v {teams?.[1].name}
            </h2>
            {isLive && <ClassicNote className="mt-1" />}
          </div>
          {switcher}
        </div>
      ) : (
        switcher
      )}
      <div>
        {isLive && <LastResult />}
        <div className="relative">
          {view === 'stadium' ? (
            <Stadium className={STADIUM_SIZE} />
          ) : wide ? (
            <Hero />
          ) : (
            <Scoreboard />
          )}
          {isLive && view === 'score' && <FloatingEmoji className="rounded-[2rem]" />}
        </div>
      </div>
    </div>
  );
}
