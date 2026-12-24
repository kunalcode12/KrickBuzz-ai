'use client';

import { ArrowRight, Repeat2 } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useMatch } from '@/features/live/store';
import { cn } from '@/lib/cn';

/** Says that the teams are real, that this match is not, and where to see how it really went. */
export function ClassicNote({ className }: { className?: string }) {
  const classic = useMatch()?.fixture.classic;
  if (!classic) return null;
  return (
    <Link
      href={`/classics/${classic.id}` as Route}
      className={cn(
        'group flex min-w-0 items-center gap-2 text-muted transition-colors hover:text-text',
        className,
      )}
    >
      <Repeat2 className="size-4.5 shrink-0" aria-hidden />
      <span className="truncate">{classic.title}, played again with a new ending</span>
      <ArrowRight
        className="size-4 shrink-0 transition-transform duration-300 group-hover:translate-x-1"
        aria-hidden
      />
    </Link>
  );
}
