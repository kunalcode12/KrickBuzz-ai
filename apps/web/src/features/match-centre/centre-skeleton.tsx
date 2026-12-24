'use client';

import { Buddy } from '@/components/ui/buddy';
import { Card, Skeleton } from '@/components/ui/card';
import { CommentarySkeleton } from '@/features/commentary/commentary';
import { useLive } from '@/features/live/store';

const PhoneShape = () => (
  <div className="mx-auto grid w-full max-w-2xl gap-3.5 lg:hidden">
    <div className="grid gap-3">
      <Skeleton className="h-11.5 rounded-full" />
      <Skeleton className="h-81 rounded-[2rem]" />
    </div>
    <Skeleton className="ml-1 h-5 w-64 rounded-full" />
    <Skeleton className="h-41 rounded-card" />
    <div className="flex gap-1.5">
      <Skeleton className="h-11 w-16 rounded-full" />
      <Skeleton className="h-11 w-20 rounded-full" />
      <Skeleton className="h-11 w-28 rounded-full" />
    </div>
    <Skeleton className="h-46 rounded-card" />
    <Skeleton className="h-60 rounded-card" />
  </div>
);

const WideShape = () => (
  <div className="hidden items-start gap-3.5 lg:grid lg:grid-cols-[minmax(0,1fr)_21.5rem] xl:grid-cols-[minmax(0,1fr)_24rem] min-[106rem]:grid-cols-[23.5rem_minmax(0,1fr)_23.5rem]">
    <div className="grid gap-3.5 min-[106rem]:col-start-2">
      <div className="flex items-end justify-between gap-4 px-1">
        <div className="grid gap-2.5">
          <Skeleton className="h-7 w-96 rounded-full" />
          <Skeleton className="h-4 w-72 rounded-full" />
        </div>
        <Skeleton className="h-11.5 w-64 rounded-full" />
      </div>
      <Skeleton className="h-127 rounded-[2rem] xl:h-137" />
      <div className="grid gap-3.5 xl:grid-cols-[5fr_7fr]">
        <Skeleton className="h-46 rounded-card xl:h-80" />
        <Skeleton className="h-80 rounded-card" />
      </div>
    </div>
    <div className="grid gap-3.5 min-[106rem]:col-start-1 min-[106rem]:row-start-1">
      <Skeleton className="h-41 rounded-card" />
      <Card className="h-[calc(100dvh-17.25rem)] overflow-hidden">
        <Skeleton className="mb-5 h-11.5 rounded-full" />
        <CommentarySkeleton />
      </Card>
    </div>
    <Skeleton className="hidden h-[calc(100dvh-6rem)] rounded-card min-[106rem]:block" />
  </div>
);

/**
 * What the server renders before any data is there. It has the shape of the real page on phones and
 * on big screens, so nothing jumps when the match arrives.
 */
export function CentreSkeleton() {
  const slow = useLive((s) => s.slow);
  return (
    <div aria-busy className="relative">
      <span role="status" className="sr-only">
        {slow ? 'The server is waking up. This can take a minute.' : 'Loading the match'}
      </span>
      {slow && (
        <div className="absolute inset-x-0 top-20 z-10 mx-auto grid w-fit max-w-[19rem] animate-rise justify-items-center gap-1 rounded-card bg-raised px-7 py-6 text-center shadow-2xl shadow-black/15">
          <Buddy mood="asleep" className="h-28" />
          <h2 className="text-2xl">Waking up the server</h2>
          <p className="text-muted">
            It naps when nobody is watching. The match will be here in under a minute.
          </p>
        </div>
      )}
      <PhoneShape />
      <WideShape />
    </div>
  );
}
