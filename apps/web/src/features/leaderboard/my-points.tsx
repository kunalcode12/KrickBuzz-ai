'use client';

import { RollingNumber } from '@/components/ui/rolling-number';
import { useLeaderboard } from './leaderboard';

export function MyPoints() {
  const { me: today } = useLeaderboard('match');
  const { me: ever } = useLeaderboard('all');
  const stats = [
    { label: 'this match', value: today?.points ?? 0 },
    { label: 'all time', value: ever?.points ?? 0 },
    { label: 'spot on', value: ever?.exact ?? 0 },
  ];
  return (
    <dl className="grid grid-cols-3 gap-2 rounded-card bg-violet p-3 text-ink">
      {stats.map(({ label, value }) => (
        <div key={label} className="figures rounded-[1.15rem] bg-white/28 px-3.5 py-3">
          <dd className="display text-4xl leading-none">
            <RollingNumber value={value} />
          </dd>
          <dt className="mt-1 text-sm font-medium">{label}</dt>
        </div>
      ))}
    </dl>
  );
}
