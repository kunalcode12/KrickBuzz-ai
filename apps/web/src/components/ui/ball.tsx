import type { BallMark, BallMarkKind } from '@krikbuzz/shared';
import { cn } from '@/lib/cn';

type Surface = 'team' | 'card';

const COLOURS: Record<Surface, Record<BallMarkKind, string>> = {
  team: {
    dot: 'bg-white text-ink',
    run: 'bg-white text-ink',
    extra: 'bg-white/55 text-ink',
    four: 'bg-ice text-ink',
    six: 'bg-butter text-ink',
    wicket: 'bg-ink text-white',
  },
  card: {
    dot: 'bg-sunken text-muted',
    run: 'bg-sunken text-text',
    extra: 'bg-sunken text-muted',
    four: 'bg-ice text-ink',
    six: 'bg-butter text-ink',
    wicket: 'bg-coral text-ink',
  },
};

const MEANING: Record<BallMarkKind, string> = {
  dot: 'no run',
  run: 'runs',
  extra: 'extra',
  four: 'four',
  six: 'six',
  wicket: 'wicket',
};

/** "2lb" has to fit in the same circle as "4". */
const LABEL_SIZE: Record<number, string> = { 2: '0.86em', 3: '0.72em' };

interface BallDotProps {
  mark: BallMark;
  surface?: Surface;
  className?: string;
}

/** One ball as a circle: 1, 4, 6, W, wd and so on. `className` sets its size. */
export function BallDot({ mark, surface = 'card', className = 'size-9 text-base' }: BallDotProps) {
  return (
    <span
      className={cn(
        'display grid shrink-0 place-items-center rounded-full',
        COLOURS[surface][mark.kind],
        className,
        'leading-none',
      )}
    >
      <span aria-hidden style={{ fontSize: LABEL_SIZE[mark.label.length] }}>
        {mark.label}
      </span>
      <span className="sr-only">
        {mark.kind === 'run' ? `${mark.label} ${MEANING.run}` : MEANING[mark.kind]}
      </span>
    </span>
  );
}
