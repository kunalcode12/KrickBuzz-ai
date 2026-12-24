import type { ChatMessage } from '@krikbuzz/shared';
import { cn } from '@/lib/cn';

interface QuoteProps {
  of: NonNullable<ChatMessage['replyTo']>;
  className?: string;
}

/** Shows the message that was answered. A tap goes there, if it is still on screen somewhere. */
export function Quote({ of: { id, name, text }, className }: QuoteProps) {
  const goThere = () => {
    const message = document.getElementById(`message-${id}`);
    message?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    message?.animate({ opacity: [1, 0.35, 1] }, { duration: 900, delay: 250 });
  };
  return (
    <button
      type="button"
      onClick={goThere}
      className={cn(
        'relative mb-1.5 block w-full overflow-hidden rounded-xl bg-current/8 py-1.5 pr-2.5 pl-3.5 text-left text-sm leading-snug before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-current',
        className,
      )}
    >
      <b className="block truncate font-semibold">
        <span className="sr-only">In answer to </span>
        {name}
      </b>
      <span className="line-clamp-2">{text}</span>
    </button>
  );
}

/** A quote of a message that is on screen already, for the reply box. */
export function inShort({ text, attachment }: ChatMessage): string {
  if (text) return text;
  if (attachment?.kind === 'ball') return `Ball ${attachment.over}: ${attachment.text}`;
  return attachment?.kind === 'gif' ? 'GIF' : 'Sticker';
}
