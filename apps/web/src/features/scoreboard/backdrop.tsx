import type { TeamSummary } from '@krikbuzz/shared';

/** Mown grass and a big faint badge, so that every side seems to play on its home ground. */
export function Backdrop({ team }: { team: TeamSummary }) {
  return (
    <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 mown" />
      <img
        key={team.code}
        src={`/teams/${team.code}.svg`}
        alt=""
        draggable={false}
        className="absolute -right-[7%] -bottom-[34%] aspect-square h-[125%] max-w-none -rotate-12 animate-fade opacity-15"
      />
    </div>
  );
}
