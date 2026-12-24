import { cn } from '@/lib/cn';

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

/** A number whose digits roll to their new value, like an old stadium scoreboard. */
export function RollingNumber({
  value,
  className,
}: {
  value: number | string;
  className?: string;
}) {
  const characters = [...String(value)];
  return (
    <span className={cn('flex items-baseline', className)}>
      <span className="sr-only">{value}</span>
      {characters.map((character, i) => {
        const place = characters.length - i;
        const digit = DIGITS.indexOf(character);
        if (digit === -1) {
          return (
            <span key={place} aria-hidden>
              {character}
            </span>
          );
        }
        return (
          <span key={place} aria-hidden className="relative block overflow-hidden">
            {/* Invisible, so the column is exactly as wide as the digit it is showing. */}
            <span className="invisible block">{character}</span>
            <span
              className="absolute inset-x-0 top-0 flex flex-col items-center transition-[translate] duration-700 ease-soft"
              style={{ translate: `0 -${digit * 10}%` }}
            >
              {DIGITS.map((d) => (
                <span key={d}>{d}</span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}
