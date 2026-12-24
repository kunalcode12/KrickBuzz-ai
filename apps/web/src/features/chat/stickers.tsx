import type { StickerName } from '@krikbuzz/shared';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

const INK = '#17181a';

/** Three stumps, seen from the front. */
const Stumps = ({ x, y, height = 46 }: { x: number; y: number; height?: number }) => (
  <g stroke={INK} strokeWidth="11">
    <path d={`M${x - 17} ${y}v-${height}M${x} ${y}v-${height}M${x + 17} ${y}v-${height}`} />
    <path
      d={`M${x - 17} ${y}v-${height}M${x} ${y}v-${height}M${x + 17} ${y}v-${height}`}
      stroke="#ffd069"
      strokeWidth="5.5"
    />
  </g>
);

const Ball = ({ x, y, r = 13 }: { x: number; y: number; r?: number }) => (
  <g>
    <circle cx={x} cy={y} r={r} fill="#ff6f5b" />
    <path
      d={`M${x - r * 0.35} ${y - r * 0.85}q${r * 0.75} ${r * 0.85} 0 ${r * 1.7}`}
      strokeWidth="2.4"
    />
  </g>
);

interface WordProps {
  children: string;
  x?: number;
  y: number;
  size?: number;
  fill?: string;
  tilt?: number;
}

/** Fat letters with a dark edge and a white one around it, like a sticker cut out of paper. */
function Word({ children, x = 80, y, size = 46, fill = '#fff', tilt = 0 }: WordProps) {
  const text = {
    x,
    y,
    fontSize: size,
    textAnchor: 'middle' as const,
    className: 'display',
    transform: tilt ? `rotate(${tilt} ${x} ${y})` : undefined,
  };
  return (
    <>
      <text {...text} stroke={INK} strokeWidth="11" fill={INK}>
        {children}
      </text>
      <text {...text} fill={fill} stroke="none">
        {children}
      </text>
    </>
  );
}

const burst = (points: number, outer: number, inner: number) =>
  `M${Array.from({ length: points * 2 }, (_, i) => {
    const angle = (i * Math.PI) / points;
    const radius = i % 2 ? inner : outer;
    return `${(80 + Math.sin(angle) * radius).toFixed(1)} ${(80 - Math.cos(angle) * radius).toFixed(1)}`;
  }).join('L')}z`;

const STICKERS: Record<StickerName, { says: string; art: ReactNode }> = {
  six: {
    says: 'Six!',
    art: (
      <>
        <path
          d={burst(14, 74, 56)}
          fill="#ffd069"
          className="origin-center animate-[turn_14s_linear_infinite]"
        />
        <circle cx="80" cy="80" r="47" fill="#fff" strokeWidth="3" />
        <g className="origin-center animate-[wiggle_1.1s_ease-in-out_infinite]">
          <Word y={97} size={56} fill="#ff6f5b" tilt={-6}>
            SIX!
          </Word>
        </g>
        <path d="M112 44q8-12 20-15M118 52q7-8 15-10" stroke={INK} />
        <Ball x={138} y={26} r={12} />
      </>
    ),
  },
  four: {
    says: 'Four!',
    art: (
      <>
        <rect
          x="10"
          y="44"
          width="140"
          height="66"
          rx="22"
          fill="#bff0fa"
          transform="rotate(-5 80 77)"
        />
        <g className="origin-center animate-[wiggle_1.3s_ease-in-out_infinite]">
          <Word y={96} size={52} fill="#fff" tilt={-5}>
            FOUR
          </Word>
        </g>
        <path d="M12 134h136" strokeWidth="9" />
        <path d="M12 134h136" stroke="#fff" strokeWidth="4" strokeDasharray="12 9" />
        <g className="animate-[roll-by_1.6s_ease-in-out_infinite]">
          <Ball x={34} y={124} r={11} />
        </g>
      </>
    ),
  },
  out: {
    says: 'Out!',
    art: (
      <>
        <circle cx="80" cy="82" r="70" fill="#ff6f5b" />
        <g className="origin-bottom animate-[lean-back_1.4s_ease-in-out_infinite]">
          <Stumps x={80} y={148} height={62} />
        </g>
        <g fill="#ffd069" className="animate-[pop-off_1.4s_ease-out_infinite]">
          <rect x="52" y="62" width="24" height="8" rx="4" transform="rotate(-24 64 66)" />
          <rect x="86" y="58" width="24" height="8" rx="4" transform="rotate(20 98 62)" />
        </g>
        <Word y={58} size={48} tilt={-4}>
          OUT!
        </Word>
      </>
    ),
  },
  howzat: {
    says: 'Howzat?',
    art: (
      <>
        <circle cx="80" cy="84" r="68" fill="#8e8bff" />
        <g className="origin-bottom animate-[hop_0.7s_ease-in-out_infinite_alternate]">
          <path d="M56 96 34 58M104 96l22-38" strokeWidth="20" />
          <path d="M56 96 34 58M104 96l22-38" stroke="#d9a273" strokeWidth="12" />
          <path d="M44 152q0-52 36-52t36 52z" fill="#ffd069" />
          <circle cx="80" cy="80" r="24" fill="#d9a273" />
          <path d="M56 76q0-24 24-24t24 24q-24-10-48 0z" fill="#ff6f5b" />
          <circle cx="71" cy="80" r="3" fill={INK} stroke="none" />
          <circle cx="89" cy="80" r="3" fill={INK} stroke="none" />
          <path d="M70 88h20q-1 11-10 11T70 88z" fill="#7c1f2b" />
        </g>
        <Word y={40} size={31}>
          HOWZAT?
        </Word>
      </>
    ),
  },
  duck: {
    says: 'Out for a duck',
    art: (
      <>
        <circle cx="80" cy="82" r="70" fill="#bff0fa" />
        <path d="M17 112q16-10 31.5 0t31.5 0 31.5 0 31.5 0A70 70 0 0 1 17 112z" fill="#62bfff" />
        <g className="origin-center animate-[wiggle_1.6s_ease-in-out_infinite]">
          <path
            d="M44 84q-10 34 34 36 42 0 44-34-10 8-22 2 4-8 4-16a24 24 0 0 0-48-2q0 10 5 16-8 8-17-2z"
            fill="#ffd069"
          />
          <path d="M72 96q16 14 32-2" />
          <path d="M57 70q-16-2-18 6 6 8 20 4z" fill="#ff8f3d" />
          <circle cx="72" cy="64" r="4" fill={INK} stroke="none" />
          <path d="M66 54q5-4 10-1" />
          <path d="M60 46q4-22 24-20 20 0 22 22-22-10-46-2z" fill="#ff6f5b" />
        </g>
        <g>
          <circle cx="126" cy="40" r="19" fill="#fff" />
          <text
            x="126"
            y="51"
            fontSize="30"
            textAnchor="middle"
            className="display"
            fill={INK}
            stroke="none"
          >
            0
          </text>
        </g>
      </>
    ),
  },
  catch: {
    says: 'What a catch!',
    art: (
      <>
        <circle cx="80" cy="82" r="70" fill="#bcd8c9" />
        <g className="animate-[drop_1.3s_cubic-bezier(0.5,0,0.9,0.6)_infinite]">
          <Ball x={80} y={74} r={16} />
        </g>
        <path
          d="M40 148q-10-26-10-44 0-9 7-9t8 9l3 12 1-22q0-8 7-8t7 8l1 20 6-8q5-6 10-2t0 10q-8 14-8 34z"
          fill="#d9a273"
        />
        <path
          d="M120 148q10-26 10-44 0-9-7-9t-8 9l-3 12-1-22q0-8-7-8t-7 8l-1 20-6-8q-5-6-10-2t0 10q8 14 8 34z"
          fill="#d9a273"
        />
        <Word y={42} size={34}>
          CATCH!
        </Word>
      </>
    ),
  },
  dhol: {
    says: 'Beat the dhol!',
    art: (
      <>
        <circle cx="80" cy="82" r="70" fill="#ff8fbe" />
        <g className="origin-center animate-[beat_0.5s_ease-in-out_infinite]">
          <path d="M42 62h76q12 20 0 48H42q-12-28 0-48z" fill="#ff6f5b" />
          <path d="m48 62 12 48 14-48 14 48 14-48 10 48" stroke="#ffd069" strokeWidth="4" />
          <ellipse cx="42" cy="86" rx="12" ry="24" fill="#f6f5f1" />
          <ellipse cx="118" cy="86" rx="12" ry="24" fill="#f6f5f1" />
        </g>
        <g className="origin-[14px_40px] animate-[tap_0.5s_ease-in-out_infinite]">
          <path d="M14 40 38 74" strokeWidth="9" />
          <path d="M14 40 38 74" stroke="#ffd069" strokeWidth="4" />
        </g>
        <g className="origin-[146px_40px] animate-[tap_0.5s_-0.25s_ease-in-out_infinite_reverse]">
          <path d="m146 40-24 34" strokeWidth="9" />
          <path d="m146 40-24 34" stroke="#ffd069" strokeWidth="4" />
        </g>
        <path d="M58 40v-14l14-4v14M58 40a5 5 0 1 1-5-5q3 0 5 2M72 36a5 5 0 1 1-5-5q3 0 5 2M98 38V24" />
        <path d="M98 38a5 5 0 1 1-5-5q3 0 5 2M98 24q8 2 8 9" />
      </>
    ),
  },
  chai: {
    says: 'Chai break',
    art: (
      <>
        <circle cx="80" cy="82" r="70" fill="#dad2ff" />
        <g stroke="#fff" strokeWidth="6" className="animate-[steam_2.4s_ease-in-out_infinite]">
          <path d="M64 60q-8-9 0-17t0-17M82 60q-8-9 0-17t0-17M100 60q-8-9 0-17t0-17" />
        </g>
        <path d="M50 66h60l-7 62H57z" fill="#f6f5f1" />
        <path d="M53 78h54l-5.5 46h-43z" fill="#c9803f" stroke="none" />
        <path d="M50 66h60l-7 62H57zM53 78h54M66 80l3 44M94 80l-3 44" />
        <ellipse cx="80" cy="130" rx="40" ry="8" fill="#ffd069" />
        <circle cx="72" cy="97" r="3" fill={INK} stroke="none" />
        <circle cx="88" cy="97" r="3" fill={INK} stroke="none" />
        <path d="M74 105q6 6 12 0" />
      </>
    ),
  },
  noball: {
    says: 'No-ball!',
    art: (
      <>
        <circle cx="80" cy="82" r="70" fill="#ffd069" />
        <path d="M46 152q0-46 34-48 34 2 34 48z" fill="#fff" />
        <path d="M70 106h20l-4 40H74z" fill={INK} />
        <g className="origin-[104px_116px] animate-[wiggle_0.9s_ease-in-out_infinite]">
          <path d="M104 116h38" strokeWidth="19" />
          <path d="M104 116h36" stroke="#fff" strokeWidth="11" />
          <circle cx="146" cy="116" r="8" fill="#a8683f" />
        </g>
        <circle cx="80" cy="82" r="22" fill="#a8683f" />
        <path d="M46 72q34-12 68 0-4 6-12 4-22-5-44 0-8 2-12-4z" fill="#fff" />
        <path d="M58 70q0-22 22-22t22 22q-22-7-44 0z" fill="#fff" />
        <circle cx="72" cy="83" r="2.8" fill={INK} stroke="none" />
        <circle cx="88" cy="83" r="2.8" fill={INK} stroke="none" />
        <path d="M74 93q6-4 12 0" />
        <Word y={38} size={32} fill="#ff6f5b">
          NO BALL
        </Word>
      </>
    ),
  },
  finish: {
    says: 'Finished in style',
    art: (
      <>
        <path
          d={burst(18, 74, 63)}
          fill="#ff6f5b"
          className="origin-center animate-[turn_20s_linear_infinite]"
        />
        <circle cx="80" cy="80" r="50" fill="#3a3a40" />
        <g className="origin-center animate-[swing_1.8s_ease-in-out_infinite]">
          <path d="M80 80 102 44" strokeWidth="13" />
          <path d="M80 80 102 44" stroke="#ff6f5b" strokeWidth="7" />
          <path d="m84 74-34 44q-7 6-13 1t-3-12l32-46z" fill="#ffd069" />
          <path d="m71 68-28 44" strokeWidth="2.4" />
        </g>
        <Ball x={126} y={44} r={12} />
        <path d="M108 60q3-8 8-11M116 68q3-7 8-10" stroke="#fff" />
        <Word y={146} size={30} fill="#ffd069">
          FINISHED!
        </Word>
      </>
    ),
  },
};

export const stickerText = (name: StickerName) => STICKERS[name].says;

/** One of the animated stickers. They are drawn, so they stay sharp and need no download. */
export function Sticker({ name, className }: { name: StickerName; className?: string }) {
  const { says, art } = STICKERS[name];
  return (
    <svg
      viewBox="-6 -6 172 172"
      role="img"
      aria-label={`Sticker: ${says}`}
      className={cn('size-32 overflow-visible', className)}
      fill="none"
      stroke={INK}
      strokeWidth="4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {art}
    </svg>
  );
}
