'use client';

import { ballMark, STICKERS, type Ball, type ChatInput } from '@krikbuzz/shared';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useDeferredValue, useEffect, useState } from 'react';
import { BallDot } from '@/components/ui/ball';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/card';
import { PillTabs } from '@/components/ui/tabs';
import { useLive } from '@/features/live/store';
import { errorText } from '@/lib/api';
import { hasGifs, searchGifs, type Gif } from './gifs';
import { Sticker, stickerText } from './stickers';

type Tab = 'gifs' | 'stickers' | 'balls';
type Picked = NonNullable<ChatInput['attachment']>;

const TABS = [
  { value: 'gifs', label: 'GIFs' },
  { value: 'stickers', label: 'Stickers' },
  { value: 'balls', label: 'A ball' },
] as const;

const TYPING_MS = 450;
const LAST_BALLS = 12;

/** A search costs a request to the GIF library, so it waits until the fan has stopped typing. */
function useSettled(value: string): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value.trim()), TYPING_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
}

const useGifs = (words: string) =>
  useInfiniteQuery({
    queryKey: ['gifs', words],
    queryFn: ({ pageParam, signal }) => searchGifs(words, pageParam, signal),
    initialPageParam: '',
    getNextPageParam: (last) => last.next,
    placeholderData: keepPreviousData,
    staleTime: 30 * 60_000,
  });

/** Two columns that fill up evenly. A picture never changes its place when more are added. */
function inColumns(gifs: Gif[]): [Gif[], Gif[]] {
  const columns: [Gif[], Gif[]] = [[], []];
  const heights = [0, 0];
  for (const gif of gifs) {
    const shorter = heights[0]! <= heights[1]! ? 0 : 1;
    columns[shorter].push(gif);
    heights[shorter]! += gif.height / gif.width;
  }
  return columns;
}

function Gifs({ onPick }: { onPick: (picked: Picked) => void }) {
  const [words, setWords] = useState('');
  const {
    data,
    error,
    isPlaceholderData,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    refetch,
  } = useGifs(useSettled(words));
  const gifs = useDeferredValue(data?.pages.flatMap((page) => page.gifs));

  return (
    <div className="grid min-h-0 grid-rows-[auto_1fr] gap-2">
      <label className="flex items-center gap-2 rounded-full bg-sunken px-4 focus-within:ring-2 focus-within:ring-text">
        <Search className="size-4.5 shrink-0 text-muted" aria-hidden />
        <input
          type="search"
          value={words}
          onChange={(event) => setWords(event.target.value)}
          placeholder="Search KLIPY"
          aria-label="Search for a GIF on KLIPY"
          maxLength={50}
          className="min-h-10 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
        />
      </label>
      <div data-lenis-prevent className="thin-scroll min-h-0 overflow-y-auto rounded-2xl">
        {error && !data && (
          <div className="grid justify-items-center gap-3 py-6 text-center text-muted">
            <p>{errorText(error)}</p>
            <Button variant="soft" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        )}
        {!gifs && !error && (
          <div className="grid grid-cols-2 gap-1.5">
            {[28, 20, 20, 28].map((height, i) => (
              <div key={i} style={{ height: `${height * 0.25}rem` }}>
                <Skeleton className="h-full" />
              </div>
            ))}
          </div>
        )}
        {gifs?.length === 0 && (
          <p className="py-8 text-center text-muted">No GIF for that. Try another word.</p>
        )}
        {gifs && gifs.length > 0 && (
          <div
            className="grid grid-cols-2 items-start gap-1.5 transition-opacity"
            style={{ opacity: isPlaceholderData ? 0.5 : 1 }}
          >
            {inColumns(gifs).map((column, i) => (
              <div key={i} className="grid gap-1.5">
                {column.map(({ id, url, width, height, alt }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onPick({ kind: 'gif', url, width, height, alt })}
                    className="overflow-hidden rounded-xl bg-sunken transition-transform active:scale-95"
                  >
                    <img
                      src={url}
                      alt={alt}
                      width={width}
                      height={height}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="h-auto w-full"
                    />
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
        {hasNextPage && (
          <Button
            variant="soft"
            busy={isFetchingNextPage}
            onClick={() => void fetchNextPage()}
            className="mt-2 w-full"
          >
            Show more
          </Button>
        )}
      </div>
    </div>
  );
}

function Balls({ onPick }: { onPick: (ball: Ball) => void }) {
  const balls = useLive((s) => s.data?.balls);
  const last = (balls ?? []).slice(-LAST_BALLS).reverse();
  if (last.length === 0) return <p className="py-8 text-center text-muted">No ball bowled yet.</p>;
  return (
    <ul data-lenis-prevent className="thin-scroll min-h-0 overflow-y-auto">
      {last.map((ball) => (
        <li key={ball.seq}>
          <button
            type="button"
            onClick={() => onPick(ball)}
            className="flex w-full items-center gap-3 rounded-2xl p-2 text-left transition-colors hover:bg-sunken"
          >
            <BallDot mark={ballMark(ball)} />
            <span className="figures shrink-0 font-medium">
              {ball.over}.{ball.ball}
            </span>
            <span className="truncate text-muted">{ball.commentary}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

interface TrayProps {
  onPick: (picked: Picked) => void;
  onPickBall: (ball: Ball) => void;
}

/** Everything that can go into a message besides words. */
export function Tray({ onPick, onPickBall }: TrayProps) {
  const [tab, setTab] = useState<Tab>(hasGifs ? 'gifs' : 'stickers');
  return (
    <div className="grid h-[min(20rem,44dvh)] animate-rise grid-rows-[auto_1fr] gap-2.5 rounded-3xl bg-raised p-2.5 shadow-[0_4px_24px_rgb(0_0_0/0.16)]">
      <PillTabs
        label="What to add"
        options={hasGifs ? TABS : TABS.slice(1)}
        value={tab}
        onChange={setTab}
        className="[&>button]:min-h-9 [&>button]:px-3.5"
      />
      {tab === 'gifs' && <Gifs onPick={onPick} />}
      {tab === 'balls' && <Balls onPick={onPickBall} />}
      {tab === 'stickers' && (
        <div
          data-lenis-prevent
          className="thin-scroll grid min-h-0 grid-cols-3 content-start gap-1.5 overflow-y-auto xs:grid-cols-4"
        >
          {STICKERS.map((name) => (
            <button
              key={name}
              type="button"
              aria-label={stickerText(name)}
              onClick={() => onPick({ kind: 'sticker', name })}
              className="grid place-items-center rounded-2xl p-1.5 transition-[background-color,scale] hover:bg-sunken active:scale-90"
            >
              <Sticker name={name} className="size-full max-w-20" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
