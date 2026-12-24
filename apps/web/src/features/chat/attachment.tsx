import type { ChatAttachment } from '@krikbuzz/shared';
import { BallDot } from '@/components/ui/ball';
import { Sticker } from './stickers';

/** The GIF, the sticker or the ball of a message. */
export function Attachment({ attachment }: { attachment: ChatAttachment }) {
  switch (attachment.kind) {
    case 'gif':
      return (
        <img
          src={attachment.url}
          alt={attachment.alt || 'GIF'}
          width={attachment.width}
          height={attachment.height}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="h-auto max-h-64 w-full max-w-60 rounded-2xl bg-sunken object-cover"
        />
      );
    case 'sticker':
      return <Sticker name={attachment.name} className="m-1.5 size-30" />;
    case 'ball':
      return (
        <span className="flex items-start gap-2.5 rounded-2xl bg-current/8 p-2.5">
          <BallDot mark={attachment.mark} className="size-10 text-lg" />
          <span className="min-w-0 text-sm leading-snug">
            <b className="figures block font-semibold">Ball {attachment.over}</b>
            {attachment.text}
          </span>
        </span>
      );
  }
}
