'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useRef } from 'react';
import { IconButton } from '@/components/ui/button';
import { useClassics } from './classics';
import { Poster, PosterSkeleton } from './poster';

/** The real matches as posters to swipe through. */
export function ClassicsStrip() {
  const { data, error } = useClassics();
  const strip = useRef<HTMLDivElement>(null);
  if (error) return null;
  const turn = (pages: number) =>
    strip.current?.scrollBy({ left: strip.current.clientWidth * pages * 0.9, behavior: 'smooth' });

  return (
    <section aria-labelledby="classics-title" className="grid min-w-0 gap-3 pt-2">
      <div className="flex items-end justify-between gap-3 px-1">
        <div>
          <h2 id="classics-title" className="text-2xl">
            Relive a real match
          </h2>
          <p className="text-muted">As it happened, or with a new ending every time.</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Link href="/matches" className="text-muted underline-offset-4 hover:underline">
            See all
          </Link>
          <IconButton label="Back" className="hidden lg:inline-flex" onClick={() => turn(-1)}>
            <ChevronLeft className="size-5" />
          </IconButton>
          <IconButton label="More" className="hidden lg:inline-flex" onClick={() => turn(1)}>
            <ChevronRight className="size-5" />
          </IconButton>
        </div>
      </div>
      <div
        ref={strip}
        className="no-scrollbar -mx-3.5 flex snap-x snap-mandatory scroll-px-3.5 gap-3 overflow-x-auto px-3.5 pt-1 pb-2 sm:-mx-5 sm:scroll-px-5 sm:px-5 lg:mx-0 lg:scroll-px-0 lg:px-0"
      >
        {data
          ? data.map((classic) => (
              <Poster
                key={classic.id}
                classic={classic}
                className="w-[78%] max-w-72 shrink-0 snap-start"
              />
            ))
          : [0, 1, 2, 3].map((i) => (
              <PosterSkeleton key={i} className="w-[78%] max-w-72 shrink-0" />
            ))}
      </div>
    </section>
  );
}
