'use client';

import { useState } from 'react';
import { useLive } from '@/features/live/store';
import type { MomentKind } from '@/features/live/live-data';
import { cn } from '@/lib/cn';

const LOOKS: Record<MomentKind, { word: string; colours: string }> = {
  four: { word: 'Four', colours: 'bg-ice text-ink' },
  six: { word: 'Six', colours: 'bg-butter text-ink' },
  wicket: { word: 'Out', colours: 'bg-ink text-white' },
  fifty: { word: '50', colours: 'bg-white text-ink' },
  hundred: { word: '100', colours: 'bg-white text-ink' },
};

/** Three stumps, with the bails jumping off. */
function Stumps() {
  return (
    <svg
      viewBox="0 0 60 80"
      className="absolute right-[9%] bottom-0 h-[min(78%,34cqw)] stroke-coral"
      strokeWidth="6"
      strokeLinecap="round"
    >
      <path
        d="M12 80V26M30 80V26M48 80V26"
        className="origin-bottom animate-[lean_0.5s_0.35s_var(--ease-spring)_both]"
      />
      <path
        d="M12 17h13"
        className="animate-[bail-left_1.1s_0.35s_ease-out_both] stroke-butter"
        strokeWidth="5"
      />
      <path
        d="M35 17h13"
        className="animate-[bail-right_1.1s_0.35s_ease-out_both] stroke-butter"
        strokeWidth="5"
      />
    </svg>
  );
}

/**
 * Covers the scoreboard for two seconds after a boundary, a wicket or a milestone. Screen readers
 * hear about it from the announcer instead.
 */
export function MomentOverlay() {
  const moment = useLive((s) => s.data?.moment ?? null);
  // Opening another page must not play the last six again.
  const [seen] = useState(moment?.seq ?? 0);
  if (!moment || moment.seq <= seen) return null;
  const { word, colours } = LOOKS[moment.kind];

  return (
    <div
      key={moment.seq}
      aria-hidden
      className={cn(
        'pointer-events-none absolute inset-0 z-10 [container-type:size] animate-[moment_2.2s_var(--ease-soft)_both] overflow-hidden motion-reduce:hidden',
        colours,
      )}
    >
      {moment.kind === 'wicket' ? <Stumps /> : <span className="rays" />}
      <div className="absolute inset-0 flex flex-col justify-center gap-[0.12em] px-[7%] text-[min(34cqw,52cqh)]">
        <span className="display flex overflow-hidden leading-[0.86] uppercase">
          {[...word].map((letter, i) => (
            <span
              key={i}
              className="animate-[letter_0.55s_var(--ease-spring)_both]"
              style={{ animationDelay: `${0.14 + i * 0.05}s` }}
            >
              {letter}
            </span>
          ))}
        </span>
        <span className="animate-[rise_0.5s_0.42s_var(--ease-soft)_both] truncate text-[max(0.9375rem,0.18em)] leading-tight font-medium">
          {moment.detail}
        </span>
      </div>
    </div>
  );
}
