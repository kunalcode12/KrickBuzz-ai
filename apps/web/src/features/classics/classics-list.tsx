'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { PillTabs } from '@/components/ui/tabs';
import { errorText } from '@/lib/api';
import { useClassics } from './classics';
import { Poster, PosterSkeleton } from './poster';

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'ipl', label: 'IPL' },
  { value: 'worldcup', label: 'World Cup' },
] as const;

const GRID = 'grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4';

/** Every real match, to be picked by hand. */
export function ClassicsList() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['value']>('all');
  const { data, error, refetch } = useClassics();
  const shown = data?.filter((c) => filter === 'all' || c.competition === filter);

  return (
    <section aria-labelledby="classics-title" className="grid gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="classics-title" className="px-1 text-xl">
          Relive a real match
        </h2>
        <PillTabs label="Which ones" options={FILTERS} value={filter} onChange={setFilter} />
      </div>
      {!data && error ? (
        <Notice
          mood="hurt"
          title="These didn't load"
          action={<Button onClick={() => void refetch()}>Try again</Button>}
        >
          {errorText(error)}
        </Notice>
      ) : (
        <div className={GRID} aria-busy={!data}>
          {shown
            ? shown.map((classic) => <Poster key={classic.id} classic={classic} />)
            : [0, 1, 2, 3, 4, 5, 6, 7].map((i) => <PosterSkeleton key={i} />)}
        </div>
      )}
    </section>
  );
}
