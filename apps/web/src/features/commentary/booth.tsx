'use client';

import { ChevronsUpDown, Sparkle } from 'lucide-react';
import { useLive, useMatch } from '@/features/live/store';
import { characterOf } from '@/features/commentators/characters';
import { useVoice } from '@/features/commentators/choice';
import { eventOf, moodFor, newestMilestone } from '@/features/commentators/event';
import { useLines } from '@/features/commentators/lines';
import { Portrait } from '@/features/commentators/portrait';
import { chooseVoice } from '@/features/commentators/voice-sheet';
import { cn } from '@/lib/cn';
import { ListenButton } from './listen-button';
import { BIG_WORDS, toldBy } from './words';

/** The commentator at work: how the last ball made them feel, and what they have to say about it. */
export function Booth({ className }: { className?: string }) {
  const voice = useVoice();
  const lines = useLines(voice);
  const match = useMatch();
  const ball = useLive((s) => s.data?.balls.at(-1));
  const { name, hello, card } = characterOf(voice);

  const innings = ball && match?.innings[ball.innings - 1];
  const milestone = innings ? newestMilestone(ball, innings) : null;
  const event = ball && eventOf(ball, milestone);
  const told = ball ? toldBy(voice, lines, ball, milestone) : { text: hello, byAi: false };
  const big = event && BIG_WORDS[event];

  return (
    <section
      aria-label="Commentator"
      className={cn(
        'relative grid grid-cols-[7.5rem_minmax(0,1fr)] items-end overflow-hidden rounded-card text-ink transition-colors duration-500',
        card,
        className,
      )}
    >
      <Portrait
        voice={voice}
        mood={event ? moodFor(event) : 'happy'}
        beat={ball?.seq}
        className="-mb-1 ml-1 size-30 rounded-none"
      />
      <div className="grid gap-2.5 py-3.5 pr-3.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={chooseVoice}
            className="flex min-h-9 min-w-0 items-center gap-1 rounded-full text-left"
          >
            <span className="sr-only">Change the commentator, now </span>
            <span className="display truncate text-lg leading-none">{name}</span>
            <ChevronsUpDown className="size-4 shrink-0" aria-hidden />
          </button>
          <ListenButton className="min-h-9 px-3 text-sm" />
        </div>
        <div
          key={ball?.seq ?? 0}
          className="relative min-h-21 origin-bottom-left animate-pop rounded-3xl rounded-bl-md bg-white/75 px-4 py-3"
        >
          {big && <p className="display text-2xl leading-none uppercase">{big.word}!</p>}
          <p className={cn('line-clamp-4 leading-snug', big && 'mt-1')}>
            {told.text}
            {told.byAi && (
              <Sparkle
                className="ml-1.5 inline size-3.5 align-[-0.1em]"
                aria-label="Written by AI"
              />
            )}
          </p>
        </div>
      </div>
    </section>
  );
}
