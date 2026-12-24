import { API_URL } from '@/lib/env';
import { cn } from '@/lib/cn';

const COLOURS = ['bg-mint', 'bg-ice', 'bg-butter', 'bg-lilac', 'bg-coral'];

export const initials = (name: string) => {
  const words = name.trim().split(/\s+/);
  const letters = words.length > 1 ? words[0]![0]! + words.at(-1)![0]! : name.trim().slice(0, 2);
  return letters.toUpperCase();
};

/** The same person always gets the same colour. */
const colourOf = (id: string) => {
  let sum = 0;
  for (const letter of id) sum = (sum * 31 + letter.codePointAt(0)!) >>> 0;
  return COLOURS[sum % COLOURS.length]!;
};

/** A drawn picture comes with the website, and a photo that a fan uploaded comes from the API. */
export const pictureUrl = (picture: string) =>
  picture.startsWith('avatar:') ? `/avatars/${picture.slice(7)}.svg` : API_URL + picture;

interface AvatarProps {
  id: string;
  name: string;
  picture?: string;
  className?: string;
}

/** A fan's picture, or their initials while they have none. */
export function Avatar({ id, name, picture, className }: AvatarProps) {
  return (
    <span
      aria-hidden
      className={cn(
        'relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-full text-[0.8rem] font-semibold text-ink',
        colourOf(id),
        className,
      )}
    >
      {initials(name)}
      {picture && (
        // On top of the initials, which are what is left if the picture does not load.
        <img
          key={picture}
          src={pictureUrl(picture)}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={(event) => {
            event.currentTarget.style.visibility = 'hidden';
          }}
          className="absolute inset-0 size-full object-cover"
        />
      )}
    </span>
  );
}
