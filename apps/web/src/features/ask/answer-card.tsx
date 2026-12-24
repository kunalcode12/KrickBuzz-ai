import type { AnswerCard as Data, BallMarkKind } from '@krikbuzz/shared';
import { BallDot } from '@/components/ui/ball';
import { cn } from '@/lib/cn';

function Bars({ items }: { items: { label: string; value: number }[] }) {
  const highest = Math.max(1, ...items.map((item) => item.value));
  return (
    <ul className="mt-3 grid auto-cols-fr grid-flow-col gap-2.5">
      {items.map((item, i) => (
        <li key={item.label} className="grid min-w-0 gap-1.5 text-sm">
          <span className="flex h-24 items-end">
            <span
              className={cn(
                'w-full origin-bottom animate-[grow_0.7s_var(--ease-soft)_both] rounded-2xl',
                i === 0 ? 'bg-butter' : 'bg-lilac',
              )}
              style={{
                height: `${Math.max(12, (item.value / highest) * 100)}%`,
                animationDelay: `${i * 0.07}s`,
              }}
            />
          </span>
          <b className="figures font-semibold">{item.value}</b>
          <span className="-mt-1.5 truncate text-muted">{item.label}</span>
        </li>
      ))}
    </ul>
  );
}

/** The data behind an answer, drawn under it. */
export function AnswerCard({ card }: { card: Data }) {
  return (
    <div className="animate-rise rounded-3xl bg-card px-4.5 py-4">
      <p className="text-muted">{card.title}</p>
      {card.kind !== 'stats' && (
        <p className="display figures text-4xl leading-tight">{card.value}</p>
      )}
      {card.kind === 'bars' && <Bars items={card.items} />}
      {card.kind === 'over' && (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {card.balls.map((ball, i) => (
            <BallDot key={i} mark={{ label: ball.label, kind: ball.kind as BallMarkKind }} />
          ))}
        </div>
      )}
      {card.kind === 'stats' && (
        <dl className="mt-2 grid grid-cols-2 gap-2">
          {card.items.map((item) => (
            <div key={item.label} className="rounded-2xl bg-sunken px-3.5 py-2.5">
              <dd className="display figures text-2xl leading-tight">{item.value}</dd>
              <dt className="text-sm text-muted">{item.label}</dt>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
