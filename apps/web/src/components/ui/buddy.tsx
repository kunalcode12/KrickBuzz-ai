import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type Mood = 'asleep' | 'lost' | 'hurt' | 'happy';

const FACES: Record<Mood, ReactNode> = {
  asleep: (
    <>
      <path d="M72 68q7 6 14 0M96 68q7 6 14 0" />
      <path d="M88 86q3 2.5 6 0" />
    </>
  ),
  lost: (
    <>
      <circle cx="80" cy="66" r="4" className="fill-ink" stroke="none" />
      <circle cx="104" cy="66" r="4" className="fill-ink" stroke="none" />
      <path d="M73 54q6-5 13-2M98 55q6-1 11 3" />
      <ellipse cx="92" cy="86" rx="4.5" ry="5.5" className="fill-ink" stroke="none" />
    </>
  ),
  hurt: (
    <>
      <path d="m74 62 9 9m0-9-9 9" />
      <circle cx="104" cy="67" r="4" className="fill-ink" stroke="none" />
      <path d="M80 89q5-6 10 0t10 0" />
    </>
  ),
  happy: (
    <>
      <path d="M73 68q7-9 14 0M97 68q7-9 14 0" />
      <path d="M80 80q12 15 24 0z" className="fill-ink" />
    </>
  ),
};

const ARMS: Record<Mood, string> = {
  asleep: 'M47 92q-12 6-10 20M128 92q12 6 10 20',
  lost: 'M47 90q-15 4-16 18M128 88q14-6 12-22',
  hurt: 'M47 92q-13 4-12 19M127 90q14 2 15 17',
  happy: 'M48 78Q32 70 30 50M127 76q14-8 17-28',
};

const EXTRAS: Record<Mood, ReactNode> = {
  asleep: (
    <>
      <path d="M56 46Q76 6 122 14q-14 8-13 23-26-9-53 9z" className="fill-butter stroke-ink" />
      <circle cx="124" cy="15" r="7" className="fill-white stroke-ink" />
      <g className="display animate-live" fill="currentColor" stroke="none">
        <text x="142" y="46" fontSize="20">
          z
        </text>
        <text x="154" y="30" fontSize="26">
          z
        </text>
      </g>
    </>
  ),
  lost: (
    <text x="136" y="44" fontSize="40" className="display" fill="currentColor" stroke="none">
      ?
    </text>
  ),
  hurt: (
    <g transform="rotate(-24 104 46)">
      <rect x="88" y="39" width="32" height="14" rx="7" className="fill-butter stroke-ink" />
      <path d="M100 43v6m8-6v6" className="stroke-ink" strokeWidth="2.5" />
    </g>
  ),
  happy: <path d="m18 34-8-8m18 0-2-13m126 18 9-8m-19-2 3-12" />,
};

/** The Krikbuzz ball, for screens that would otherwise be blank. */
export function Buddy({ mood, className }: { mood: Mood; className?: string }) {
  return (
    <svg
      viewBox="0 0 176 160"
      className={cn('h-32 w-auto', className)}
      fill="none"
      stroke="currentColor"
      strokeWidth="4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M76 116v28q0 4-4 4h-9M99 116v28q0 4 4 4h9" />
      <path d={ARMS[mood]} />
      <circle cx="87.5" cy="78" r="42" className="fill-coral" stroke="none" />
      <g className="stroke-ink" strokeWidth="2.6">
        <path d="M61 45q12 33 0 66" />
        <path d="m65 58-7 2m9 11-8 1m8 13-8-1m6 14-7-2" strokeWidth="2.2" />
      </g>
      <g className="stroke-ink">{FACES[mood]}</g>
      {EXTRAS[mood]}
    </svg>
  );
}
