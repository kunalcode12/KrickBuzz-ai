import type { TeamSummary } from '@krikbuzz/shared';
import { cn } from '@/lib/cn';

/**
 * A team's badge. They are drawn for this app, because the official club logos are trademarks and
 * not free to use. Whoever has permission can put the real ones into public/teams instead: a file
 * with the same name is all it takes.
 */
export function Crest({ team, className }: { team: TeamSummary; className?: string }) {
  return (
    <img
      src={`/teams/${team.code}.svg`}
      alt=""
      width={64}
      height={64}
      draggable={false}
      className={cn('size-11 shrink-0', className)}
    />
  );
}
