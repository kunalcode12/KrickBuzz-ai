'use client';

import { FROM_SCORECARD } from '@krikbuzz/shared';
import { Check, RotateCcw, Sparkle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Loader } from '@/components/ui/loader';
import { cn } from '@/lib/cn';
import { AnswerCard } from './answer-card';
import { AnswerText } from './answer-text';
import { askAgain, markRevealed, type Turn } from './conversation';

function Steps({ turn }: { turn: Turn }) {
  if (turn.steps.length === 0) return null;
  const working = turn.status === 'thinking';
  return (
    <ul className="grid gap-1 pl-1 text-sm text-muted">
      {turn.steps.map((step, i) => {
        const current = working && i === turn.steps.length - 1;
        return (
          <li key={i} className="flex animate-rise items-center gap-2">
            {current ? (
              <Sparkle className="size-4 animate-live" aria-hidden />
            ) : (
              <Check className="size-4" aria-hidden />
            )}
            <span className={cn(current && 'shimmer')}>{step}</span>
          </li>
        );
      })}
    </ul>
  );
}

function sourceOf({ answeredBy, refused }: Turn): string | null {
  if (!answeredBy || refused) return null;
  if (answeredBy === FROM_SCORECARD) return 'Straight from the scorecard';
  return 'Written by AI, every number checked against the scorecard';
}

function Answer({ turn }: { turn: Turn }) {
  const source = sourceOf(turn);
  return (
    <div className="grid max-w-[34rem] justify-items-start gap-2.5">
      <Steps turn={turn} />
      {turn.status === 'thinking' && turn.steps.length === 0 && (
        <Loader label="Thinking" className="rounded-3xl bg-card px-5 py-4 text-xl text-muted" />
      )}
      {turn.answer && (
        <div className="animate-rise rounded-[1.4rem] rounded-bl-md bg-card px-4 py-3">
          <AnswerText
            text={turn.answer}
            writing={turn.status === 'writing'}
            revealed={turn.revealed}
            onRevealed={() => markRevealed(turn.id)}
          />
        </div>
      )}
      {turn.revealed && turn.card && (
        <div className="w-full max-w-sm">
          <AnswerCard card={turn.card} />
        </div>
      )}
      {turn.revealed && source && <p className="animate-fade pl-1 text-sm text-muted">{source}</p>}
      {turn.status === 'failed' && (
        <div
          role="alert"
          className="grid animate-rise justify-items-start gap-2.5 rounded-3xl border border-line px-4 py-3"
        >
          <p className="text-muted">{turn.problem}</p>
          <Button variant="soft" onClick={() => askAgain(turn)}>
            <RotateCcw className="size-4" /> Ask again
          </Button>
        </div>
      )}
    </div>
  );
}

/** Questions on the right, answers on the left. */
export function Thread({ turns }: { turns: Turn[] }) {
  return (
    <ol
      className="grid gap-5"
      aria-label="Questions and answers"
      aria-live="polite"
      aria-relevant="additions"
    >
      {turns.map((turn) => (
        <li key={turn.id} className="grid gap-3">
          <p className="max-w-[80%] animate-rise justify-self-end rounded-[1.4rem] rounded-br-md bg-lilac px-4 py-3 text-ink">
            {turn.question}
          </p>
          <Answer turn={turn} />
        </li>
      ))}
    </ol>
  );
}
