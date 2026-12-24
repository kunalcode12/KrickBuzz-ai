'use client';

import { ArrowUpRight, Sparkle } from 'lucide-react';
import Link from 'next/link';
import { Loader } from '@/components/ui/loader';
import { useMatch } from '@/features/live/store';
import { cn } from '@/lib/cn';
import { askWhenSignedIn, AskComposer } from './composer';
import { useConversation } from './conversation';
import { suggestionsFor } from './suggestions';
import { useAskHistory } from './use-history';

/**
 * A small window into the same conversation as the Ask page, for the wide match centre. The card is
 * light in both themes, so everything on it uses the light colours.
 */
export function AskCard({ className }: { className?: string }) {
  useAskHistory();
  const match = useMatch();
  const last = useConversation((s) => s.turns.at(-1));

  return (
    <section
      aria-label="Ask the match"
      className={cn(
        'grid min-h-0 grid-cols-[minmax(0,1fr)] grid-rows-[auto_1fr_auto] gap-2.5 rounded-card bg-linear-155 from-lilac to-ice always-light p-4 text-ink',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-xl">
          <Sparkle className="size-5" aria-hidden /> Ask the match
        </h2>
        <Link
          href="/ask"
          aria-label="Open the full conversation"
          className="-mr-1 grid size-9 place-items-center rounded-full hover:bg-white/50"
        >
          <ArrowUpRight className="size-5" />
        </Link>
      </div>
      <div className="thin-scroll min-h-0 overflow-y-auto" data-lenis-prevent>
        {last ? (
          <div className="grid gap-2">
            <p className="justify-self-end rounded-2xl rounded-br-md bg-ink px-3.5 py-2 text-white">
              {last.question}
            </p>
            {last.answer ? (
              <p className="justify-self-start rounded-2xl rounded-bl-md bg-white/75 px-3.5 py-2">
                {last.answer}
              </p>
            ) : last.status === 'failed' ? (
              <p className="text-sm">{last.problem}</p>
            ) : (
              <p className="flex items-center gap-2.5 text-sm">
                <Loader balls={3} label="Thinking" className="text-lg" />
                {last.steps.at(-1)}
              </p>
            )}
          </div>
        ) : (
          // Only whole rows of suggestions, however tall the card is.
          <div className="flex max-h-[round(down,100%+0.375rem,2.625rem)] flex-wrap gap-1.5 overflow-hidden">
            {match &&
              suggestionsFor(match)
                .slice(0, 4)
                .map((question) => (
                  <button
                    key={question}
                    type="button"
                    onClick={() => askWhenSignedIn(question)}
                    className="h-9 max-w-full truncate rounded-full bg-white/65 px-3.5 font-medium transition-colors hover:bg-white"
                  >
                    {question}
                  </button>
                ))}
          </div>
        )}
      </div>
      <AskComposer />
    </section>
  );
}
