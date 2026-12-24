'use client';

import type { LeaderboardRow } from '@krikbuzz/shared';
import { useLayoutEffect, useRef } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { RollingNumber } from '@/components/ui/rolling-number';
import { Skeleton } from '@/components/ui/card';
import { cn } from '@/lib/cn';

const GLIDE = { duration: 550, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' };

/** Lets rows glide to their new place when the order changes, instead of jumping there. */
function useGlide(order: string) {
  const list = useRef<HTMLOListElement>(null);
  const tops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const row of list.current?.children ?? []) {
      const { offsetTop: top, dataset } = row as HTMLElement;
      const before = tops.current.get(dataset.id!);
      if (before !== undefined && before !== top && !calm) {
        row.animate([{ translate: `0 ${before - top}px` }, { translate: '0 0' }], GLIDE);
      }
      tops.current.set(dataset.id!, top);
    }
  }, [order]);
  return list;
}

function Row({ row, isMe, detailed }: { row: LeaderboardRow; isMe: boolean; detailed: boolean }) {
  return (
    <li
      data-id={row.userId}
      className={cn(
        'figures grid grid-cols-[1.75rem_auto_1fr_auto] items-center gap-2.5 rounded-2xl px-2.5 py-1.5',
        isMe && 'bg-butter font-semibold text-ink',
      )}
    >
      <span className={cn('text-center', !isMe && 'text-muted')}>{row.rank}</span>
      <Avatar id={row.userId} name={row.name} picture={row.picture} className="size-8 text-xs" />
      <span className="min-w-0">
        <span className="block truncate">{isMe ? 'You' : row.name}</span>
        {detailed && (
          <span className={cn('block text-sm', isMe ? 'font-medium' : 'text-muted')}>
            {row.exact} spot on from {row.predictions}
          </span>
        )}
      </span>
      <RollingNumber value={row.points} className="display text-xl" />
    </li>
  );
}

interface BoardProps {
  rows: LeaderboardRow[] | undefined;
  me: LeaderboardRow | null;
  /** How many to show. Someone further down still sees their own row at the end. */
  top: number;
  detailed?: boolean;
}

export function Board({ rows, me, top, detailed = false }: BoardProps) {
  const visible = rows?.slice(0, top) ?? [];
  const list = useGlide(visible.map((row) => row.userId).join());
  if (!rows) {
    return (
      <div className="grid gap-2.5 pt-1">
        {Array.from({ length: Math.min(top, 6) }, (_, i) => (
          <Skeleton key={i} className="h-9 rounded-2xl" />
        ))}
      </div>
    );
  }

  const isListed = visible.some((row) => row.userId === me?.userId);
  return (
    <ol ref={list} className="relative grid gap-0.5">
      {visible.map((row) => (
        <Row key={row.userId} row={row} isMe={row.userId === me?.userId} detailed={detailed} />
      ))}
      {me && !isListed && <Row row={me} isMe detailed={detailed} />}
    </ol>
  );
}
