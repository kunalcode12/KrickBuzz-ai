'use client';

import { QUICK_EMOJI, type Emoji } from '@krikbuzz/shared';
import { useLive } from '@/features/live/store';
import { cn } from '@/lib/cn';
import { react } from './cheering';

/** What each one says to somebody who can't see it. */
const MEANING: Partial<Record<Emoji, string>> = {
  '🔥': 'on fire',
  '👏': 'clap',
  '😂': 'laugh',
  '😮': 'wow',
  '😭': 'cry',
  '😡': 'boo',
};

/** Six emoji under the thumb. One tap throws it at the ball that has just been bowled. */
export function EmojiBar({ className, dark = false }: { className?: string; dark?: boolean }) {
  const seq = useLive((s) => s.data?.balls.at(-1)?.seq);
  return (
    <div
      role="group"
      aria-label="React to the last ball"
      className={cn(
        'flex justify-between gap-0.5 rounded-full p-1',
        dark ? 'bg-ink/85' : 'bg-sunken',
        className,
      )}
    >
      {QUICK_EMOJI.map((emoji) => (
        <button
          key={emoji}
          type="button"
          aria-label={MEANING[emoji]}
          disabled={seq === undefined}
          onClick={() => react(seq!, emoji)}
          className="grid size-11 place-items-center rounded-full text-[1.45rem] leading-none transition-transform duration-200 ease-spring hover:scale-125 active:scale-90 disabled:opacity-50"
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}
