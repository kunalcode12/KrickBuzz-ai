import { cn } from '@/lib/cn';

const BALLS = [0, 1, 2, 3, 4, 5];

interface LoaderProps {
  /** Read out by screen readers. */
  label?: string;
  className?: string;
  /** How many balls to show. Three fits inside a button. */
  balls?: 3 | 6;
}

export function Loader({ label = 'Loading', className, balls = 6 }: LoaderProps) {
  return (
    <span role="status" className={cn('inline-flex items-center gap-1.5 text-2xl', className)}>
      {BALLS.slice(0, balls).map((i) => (
        <span
          key={i}
          aria-hidden
          className="size-[0.45em] animate-[bowl_1.3s_ease-in-out_infinite] rounded-full bg-current"
          style={{ animationDelay: `${i * 0.12}s` }}
        />
      ))}
      <span className="sr-only">{label}</span>
    </span>
  );
}
