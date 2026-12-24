import type { VoiceId } from '@krikbuzz/shared';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import type { Mood } from './event';

/* Every face is drawn on a square of 96. The eyes sit at y = 45, and the mouth at y = 62. */

interface Look {
  background: string;
  skin: string;
  /** Drawn behind the head, such as long hair. */
  behind?: ReactNode;
  /** Clothes, hair and glasses, on top of the face. */
  front: (mood: Mood) => ReactNode;
  /** The eyes only show when the sunglasses go up. */
  sunglasses?: boolean;
  mouthY?: number;
}

const INK = '#17181a';

const Dot = ({ x, y, r = 2.6 }: { x: number; y: number; r?: number }) => (
  <circle cx={x} cy={y} r={r} fill={INK} stroke="none" />
);

function Eyes({ mood }: { mood: Mood }) {
  switch (mood) {
    case 'happy':
    case 'thrilled':
      return <path d="M35 46q4-6 8 0M53 46q4-6 8 0" />;
    case 'shocked':
      return (
        <>
          <g fill="#fff" strokeWidth="2">
            <circle cx="39" cy="44.5" r="5.2" />
            <circle cx="57" cy="44.5" r="5.2" />
          </g>
          <Dot x={39} y={44.5} r={1.9} />
          <Dot x={57} y={44.5} r={1.9} />
        </>
      );
    default:
      return (
        <>
          <Dot x={39} y={45} />
          <Dot x={57} y={45} />
        </>
      );
  }
}

const BROWS: Record<Mood, string> = {
  calm: 'M34.5 37.5q4-2 8-.5M53.5 37q4-1.5 8 .5',
  happy: 'M34.5 36q4-3 8-1M53.5 35q4-2 8 1',
  thrilled: 'M34 34q4.5-4 9-1M53 33q4.5-3 9 1',
  shocked: 'M33.5 34q4-5 9-2.5M53.5 31.5q5-2.5 9 2.5',
  cross: 'M34 35.5l9 3.5M62 35.5 53 39',
};

function Mouth({ mood, y }: { mood: Mood; y: number }) {
  switch (mood) {
    case 'calm':
      return <path d={`M43 ${y}q5 3 10 0`} />;
    case 'happy':
      return <path d={`M39.5 ${y - 1.5}q8.5 8.5 17 0`} />;
    case 'thrilled':
      return (
        <>
          <path d={`M38.5 ${y - 3}h19q-1.5 12.5-9.5 12.5t-9.5-12.5z`} fill="#7c1f2b" />
          <path d={`M43 ${y + 6}q5-4.5 10 0-5 5.5-10 0z`} fill="#ff6f5b" stroke="none" />
        </>
      );
    case 'shocked':
      return <ellipse cx="48" cy={y + 1.5} rx="4.5" ry="6" fill="#7c1f2b" />;
    case 'cross':
      return <path d={`M41.5 ${y + 2.5}q6.5-6 13 0`} />;
  }
}

const LOOKS: Record<Exclude<VoiceId, 'stumpy'>, Look> = {
  desk: {
    background: '#dad2ff',
    skin: '#c98a5e',
    front: () => (
      <>
        <path d="M15 97q3-19 21-22l12 9 12-9q18 3 21 22z" fill="#3a3a40" />
        <path d="m36 75 12 14 12-14-12 5z" fill="#fff" />
        <path d="m48 82-3.5 4 3.5 11 3.5-11z" fill="#ff6f5b" />
        <path
          d="M28.5 44q-2-22 17-23.5 25-2 22 23.5-3-1-3.5-8-9 1-17.5-4.5-7 6.5-14.5 5.5-.5 6-3.5 7z"
          fill="#2b2320"
        />
        <path d="M26.5 47q0-27.5 21.5-27.5T69.5 47" strokeWidth="3.2" />
        <rect x="22.5" y="43" width="8" height="14" rx="4" fill="#8e8bff" />
        <rect x="65.5" y="43" width="8" height="14" rx="4" fill="#8e8bff" />
        <path d="M27 57q1 10 12 11.5" />
        <circle cx="40.5" cy="68.5" r="2.7" fill={INK} stroke="none" />
      </>
    ),
  },
  professor: {
    background: '#bff0fa',
    skin: '#f0c9a4',
    mouthY: 65.5,
    behind: (
      <path
        d="M24 50q-5-9 2-15 1-7 8-6l28 0q7-1 8 6 7 6 2 15-3 5-7 3H31q-4 2-7-3z"
        fill="#e9ece9"
      />
    ),
    front: (mood) => (
      <>
        <path d="M14 97q3-18 21-21l13 7 13-7q18 3 21 21z" fill="#5b7f6c" />
        <path d="m36 76 12 13 12-13-12 5z" fill="#fff" />
        <path
          d="M48 83.5q-7-6-9-1.5t0 5q3 3 9-1.5 6 4.5 9 1.5 2-1 0-5t-9 1.5z"
          fill="#ff6f5b"
          strokeWidth="2"
        />
        <g fill="rgb(255 255 255 / 0.22)">
          <circle cx="39" cy="45" r="8.2" />
          <circle cx="57" cy="45" r="8.2" />
        </g>
        <path d="M47.2 44q.8-.8 1.6 0M30.8 44l-3-1.5M65.2 44l3-1.5" />
        <path
          d={
            mood === 'thrilled' || mood === 'happy'
              ? 'M48 57.5q-4-3-8 0t-8-1q1 6 8 5.5 5 0 8-2.5 3 2.5 8 2.5 7 .5 8-5.5-4 4-8 1t-8 0z'
              : 'M48 58q-4-3-8 .5t-6.5 3.5q5 3 14.5-1 9.5 4 14.5 1-2.5 0-6.5-3.5T48 58z'
          }
          fill="#e9ece9"
          strokeWidth="2"
        />
      </>
    ),
  },
  toofan: {
    background: '#ff6f5b',
    skin: '#a8683f',
    sunglasses: true,
    front: (mood) => (
      <>
        <path d="M14 97q2-19 20-22l14 9 14-9q18 3 20 22z" fill="#ffd069" />
        <path d="M34.5 75 48 89l13.5-14M30 86l3 3m5 2 3 3m26-9-3 3m-6 3-3 3" strokeWidth="2.2" />
        <path d="M37 77.5q11 9 22 0" stroke="#fff" strokeWidth="3" />
        <path
          d="M29 43q-5-13 3-20 3 1 3 3 2-13 16-13 17 0 17 17 0 6-2 13-3-6-3-11-10 0-15-5-5 7-15 6-3 4-4 10z"
          fill={INK}
        />
        <g transform={mood === 'shocked' ? 'translate(0 -13)' : undefined}>
          <path
            d="M30 40.5h36v3q0 9-8.5 9-7 0-8.5-7.5h-2q-1.5 7.5-8.5 7.5-8.5 0-8.5-9z"
            fill={INK}
          />
          <path d="m35 43.5 5 5m15-5 5 5" stroke="#fff" strokeWidth="2" opacity="0.75" />
        </g>
        {mood !== 'shocked' && <path d={BROWS[mood]} strokeWidth="3" />}
      </>
    ),
  },
  dadi: {
    background: '#ffd069',
    skin: '#c08352',
    behind: (
      <>
        <circle cx="48" cy="17" r="10.5" fill="#f1f1ee" />
        <path d="M40.5 14q7.5 4 15 0" strokeWidth="2" />
      </>
    ),
    front: () => (
      <>
        <path d="M13 97q2-20 21-23l14 7 14-7q19 3 21 23z" fill="#d2437f" />
        <path d="M34 74q3 14 26 23h9Q44 86 40 75.5z" fill="#ffd069" strokeWidth="2" />
        <path
          d="M27.5 47Q25 22 48 21.5T68.5 47q-3-2-3.5-8.5-8-2-17-11-9 9-17 11-.5 6.5-3.5 8.5z"
          fill="#f1f1ee"
        />
        <circle cx="48" cy="35" r="2.4" fill="#c03420" stroke="none" />
        <g fill="rgb(255 255 255 / 0.18)" strokeWidth="2.2">
          <rect x="30.5" y="38.5" width="15.5" height="13" rx="6" />
          <rect x="50" y="38.5" width="15.5" height="13" rx="6" />
          <path d="M46 44h4" />
        </g>
        <circle cx="28" cy="54.5" r="2.6" fill="#ffd069" strokeWidth="1.8" />
        <circle cx="68" cy="54.5" r="2.6" fill="#ffd069" strokeWidth="1.8" />
        <path d="M34.5 57q1.5 1.5 3 1M61.5 57q-1.5 1.5-3 1" strokeWidth="1.6" opacity="0.6" />
      </>
    ),
  },
  babu: {
    background: '#bcd8c9',
    skin: '#d9a273',
    mouthY: 65,
    front: () => (
      <>
        <path d="M14 97q3-19 21-22l13 8 13-8q18 3 21 22z" fill="#f6f5f1" />
        <path d="M35 75q-9 5-11 22M61 75q9 5 11 22M35 75l13 12 13-12" />
        <path
          d="M28.5 45Q26 20 48 20t19.5 25q-3.5-3-3.5-11-14 3-26.5-5-5 4-5.5 7-1 6-3.5 9z"
          fill={INK}
        />
        <path d="M41 26.5q8 5 20 4" stroke="#6d6d74" strokeWidth="1.8" />
        <path d="M48 58.5q-5-1.5-10.5 1.5M48 58.5q5-1.5 10.5 1.5" strokeWidth="2.8" />
        <g>
          <path d="M73 97V83" strokeWidth="3.5" />
          <rect x="65" y="59" width="16" height="25" rx="8" fill="#ffd069" />
          <path d="M65.5 67h15M65.5 72h15M65.5 77h15" strokeWidth="1.8" />
        </g>
      </>
    ),
  },
};

function Person({ look, mood }: { look: Look; mood: Mood }) {
  return (
    <>
      {look.behind}
      <path d="M41 66h14v11q-7 7-14 0z" fill={look.skin} />
      <path
        d="M28.5 42q0-20 19.5-20t19.5 20q0 16-6 24-6 7.5-13.5 7.5T34.5 66q-6-8-6-24z"
        fill={look.skin}
      />
      <path d="M48 47.5q-3 5.5 0 6.5" strokeWidth="2" />
      {(!look.sunglasses || mood === 'shocked') && (
        <>
          <Eyes mood={mood} />
          <path d={BROWS[mood]} />
        </>
      )}
      <Mouth mood={mood} y={look.mouthY ?? 62} />
      {look.front(mood)}
    </>
  );
}

const SCREEN: Record<Mood, ReactNode> = {
  calm: (
    <>
      <path d="M38 40v7M58 40v7" strokeWidth="5" />
      <path d="M43 57h10" />
    </>
  ),
  happy: (
    <>
      <path d="m33 46 5-6 5 6m10 0 5-6 5 6" />
      <path d="M40 55q8 6 16 0" />
    </>
  ),
  thrilled: (
    <>
      <path
        d="m38 36 1.9 4 4.4.5-3.2 3 .8 4.3-3.9-2.1-3.9 2.1.8-4.3-3.2-3 4.4-.5zM58 36l1.9 4 4.4.5-3.2 3 .8 4.3-3.9-2.1-3.9 2.1.8-4.3-3.2-3 4.4-.5z"
        fill="currentColor"
        strokeWidth="1"
      />
      <path d="M39 53h18q-1.5 7.5-9 7.5T39 53z" fill="currentColor" />
    </>
  ),
  shocked: (
    <>
      <circle cx="38" cy="43" r="5" />
      <circle cx="58" cy="43" r="5" />
      <ellipse cx="48" cy="57" rx="3.5" ry="4" />
    </>
  ),
  cross: (
    <>
      <path d="m33 40 9 5m21-5-9 5" strokeWidth="4" />
      <path d="m40 58 4-3 4 3 4-3 4 3" />
    </>
  ),
};

/** The robot is three stumps with a screen for a face, and its bails jump when it is excited. */
function Robot({ mood }: { mood: Mood }) {
  const jumps = mood === 'thrilled' || mood === 'shocked';
  return (
    <>
      <path d="M33 97V66M48 97V66M63 97V66" stroke="#17181a" strokeWidth="11" />
      <path d="M33 97V66M48 97V66M63 97V66" stroke="#ffd069" strokeWidth="6" />
      <g transform={jumps ? 'translate(0 -5)' : undefined} fill="#ff6f5b">
        <rect
          x="30"
          y="16"
          width="17"
          height="6"
          rx="3"
          transform={jumps ? 'rotate(-16 38 19)' : ''}
        />
        <rect
          x="49"
          y="16"
          width="17"
          height="6"
          rx="3"
          transform={jumps ? 'rotate(16 58 19)' : ''}
        />
      </g>
      <rect x="21" y="25" width="54" height="43" rx="13" fill="#f6f5f1" />
      <rect x="26.5" y="30.5" width="43" height="32" rx="8.5" fill="#17181a" />
      <path d="M21 42h-4v9h4M75 42h4v9h-4" fill="#ff6f5b" />
      <g className="text-ice" stroke="currentColor" strokeWidth="3.2">
        {SCREEN[mood]}
      </g>
    </>
  );
}

const MOVES: Record<Mood, string> = {
  calm: '',
  happy: 'animate-[nod_0.6s_var(--ease-soft)_2]',
  thrilled: 'animate-[jump_0.5s_var(--ease-soft)_4]',
  shocked: 'animate-[shiver_0.4s_linear_2]',
  cross: 'animate-[shiver_0.5s_linear_1]',
};

interface PortraitProps {
  voice: VoiceId;
  mood?: Mood;
  /** Changes when the face should react once more, even if the mood is the same as before. */
  beat?: number;
  className?: string;
}

/** One of the commentators, looking the way the last ball made them feel. */
export function Portrait({ voice, mood = 'calm', beat = 0, className }: PortraitProps) {
  const isRobot = voice === 'stumpy';
  return (
    <svg
      viewBox="0 0 96 96"
      className={cn('size-14 shrink-0 rounded-full', className)}
      style={{ background: isRobot ? '#8e8bff' : LOOKS[voice].background }}
      fill="none"
      stroke={INK}
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <g key={`${mood}-${beat}`} className={cn('origin-bottom', MOVES[mood])}>
        {isRobot ? <Robot mood={mood} /> : <Person look={LOOKS[voice]} mood={mood} />}
      </g>
    </svg>
  );
}
