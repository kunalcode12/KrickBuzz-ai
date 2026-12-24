import type { InningsState } from '@krikbuzz/shared';
import { BallDot } from '@/components/ui/ball';
import { useLive } from '@/features/live/store';
import { cn } from '@/lib/cn';

/** Six fit at full size. An over with wides has more, and then they all shrink a little. */
const SLOT = 'aspect-square min-h-0 max-w-10.5 min-w-0 flex-1';

/** A ring that fills up while we wait for the ball. It starts again with every new one. */
function NextBall({ seq }: { seq: number }) {
  const pace = useLive((s) => s.pace);
  return (
    <svg key={seq} viewBox="0 0 42 42" className={cn(SLOT, '-rotate-90')} aria-hidden>
      <circle cx="21" cy="21" r="19" className="fill-none stroke-ink/25" strokeWidth="2.5" />
      <circle
        cx="21"
        cy="21"
        r="19"
        pathLength={1}
        strokeDasharray={1}
        strokeLinecap="round"
        className="animate-[run-in_2.4s_linear_both] fill-none stroke-ink"
        style={{
          animationDuration: `${2.4 / (pace || 1)}s`,
          animationPlayState: pace === 0 ? 'paused' : 'running',
        }}
        strokeWidth="2.5"
      />
    </svg>
  );
}

interface OverStripProps {
  innings: InningsState;
  /** The last ball of the match, so the strip knows when a new one has landed. */
  seq: number;
  className?: string;
}

/** The over being bowled: balls so far, the one about to come, and stripes for the rest. */
export function OverStrip({ innings, seq, className }: OverStripProps) {
  const over = innings.overs.at(-1);
  const marks = over?.balls ?? [];
  const toCome = over?.complete || innings.closed ? 0 : 6 - (innings.legalBalls % 6);

  return (
    <div
      role="img"
      aria-label={`This over: ${marks.map((m) => m.label).join(', ') || 'not started'}. ${toCome} balls to come.`}
      className={cn('flex gap-2 text-lg', className)}
    >
      {marks.map((mark, i) => (
        <BallDot
          key={`${over!.over}-${i}`}
          mark={mark}
          surface="team"
          className={cn(SLOT, i === marks.length - 1 && 'animate-pop')}
        />
      ))}
      {toCome > 0 && <NextBall seq={seq} />}
      {Array.from({ length: Math.max(0, toCome - 1) }, (_, i) => (
        <span key={i} className={cn(SLOT, 'stripes rounded-full')} />
      ))}
    </div>
  );
}
