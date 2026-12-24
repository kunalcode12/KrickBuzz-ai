import { playerInfo, surname, type TeamColour } from '@krikbuzz/shared';
import { cn } from '@/lib/cn';

const fileName = (name: string) => name.toLowerCase().replace(/[\s_]+/g, '-');

interface PlayerPhotoProps {
  name: string;
  /** The colour behind the picture. */
  colour: TeamColour;
  className?: string;
}

/** Somebody without a free photo: a cap and shoulders in the colours of the team. */
function Silhouette() {
  return (
    <g fill="none" className="stroke-ink" strokeWidth="2.6" strokeLinejoin="round">
      <path d="M14 98q3-22 24-25h20q21 3 24 25z" fill="rgb(255 255 255 / 0.55)" />
      <path d="M34 44h28v16q-2 15-14 15T34 60z" fill="rgb(255 255 255 / 0.85)" />
      <path d="M31 45q0-20 17-20t17 20z" className="fill-ink" />
      <path d="M29 46q19-7 38 0 9 2 10 6-14-3-29-3t-19 1z" className="fill-ink" />
    </g>
  );
}

/** A player's face in a circle. It sits next to the name, so it says nothing to screen readers. */
export function PlayerPhoto({ name, colour, className }: PlayerPhotoProps) {
  return (
    <span
      data-team={colour}
      aria-hidden
      className={cn('block size-11 shrink-0 overflow-hidden rounded-full bg-team', className)}
    >
      {playerInfo(name).hasPhoto ? (
        <img
          src={`/players/${fileName(name)}.webp`}
          alt=""
          title={surname(name)}
          width={256}
          height={256}
          loading="lazy"
          decoding="async"
          draggable={false}
          className="size-full object-cover"
        />
      ) : (
        <svg viewBox="0 0 96 96" className="size-full">
          <Silhouette />
        </svg>
      )}
    </span>
  );
}
