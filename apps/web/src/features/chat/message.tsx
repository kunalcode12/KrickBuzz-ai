'use client';

import {
  QUICK_EMOJI,
  type ChatMessage,
  type Emoji,
  type PublicUser,
  type Verdict,
} from '@krikbuzz/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Ellipsis, Reply, Scale, SmilePlus, X, type LucideIcon } from 'lucide-react';
import { memo, useRef, type ReactNode, type TouchEvent } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { whenSignedIn } from '@/features/auth/prompt';
import { cn } from '@/lib/cn';
import { Attachment } from './attachment';
import { answer } from './draft';
import { ChatText, mentions } from './mentions';
import { Quote } from './quote';
import { Umpire } from './umpire';
import { askForReview, reactTo } from './use-chat';

const VERDICTS: Record<Verdict, { says: string; icon: LucideIcon; className: string }> = {
  true: { says: 'Correct', icon: Check, className: 'bg-mint' },
  false: { says: 'Wrong', icon: X, className: 'bg-coral' },
  unclear: { says: 'Umpire’s call', icon: Scale, className: 'bg-butter' },
};

/** The decision, stamped onto the umpire's answer. */
function Stamp({ verdict }: { verdict: Verdict }) {
  const { says, icon: Icon, className } = VERDICTS[verdict];
  return (
    <p
      className={cn(
        'display mb-2 flex w-fit -rotate-2 animate-pop items-center gap-1.5 rounded-lg border-2 border-ink px-2.5 py-1 text-lg leading-none text-ink uppercase',
        className,
      )}
    >
      <Icon className="size-4.5" strokeWidth={3} aria-hidden />
      {says}
    </p>
  );
}

function Reactions({ message }: { message: ChatMessage }) {
  const queryClient = useQueryClient();
  const counts = Object.entries(message.reactions ?? {}).filter(([, n]) => n > 0) as [
    Emoji,
    number,
  ][];
  if (counts.length === 0) return null;
  return (
    <div className="relative z-1 -mt-1.5 flex flex-wrap gap-1 px-2">
      {counts.map(([emoji, count]) => (
        <button
          key={emoji}
          type="button"
          aria-pressed={message.mine === emoji}
          onClick={() =>
            whenSignedIn('to react to messages', () => void reactTo(queryClient, message, emoji))
          }
          className={cn(
            'figures flex h-7 animate-pop items-center gap-1 rounded-full px-2 text-sm font-medium shadow-[0_0_0_2px_var(--page)] transition-transform active:scale-90',
            message.mine === emoji ? 'bg-butter text-ink' : 'bg-raised text-text',
          )}
        >
          <span>{emoji}</span>
          {count}
        </button>
      ))}
    </div>
  );
}

function Tool({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid size-8 place-items-center rounded-full transition-[background-color,scale] hover:scale-110 hover:bg-sunken"
    >
      {children}
    </button>
  );
}

interface MessageProps {
  message: ChatMessage;
  me: PublicUser | null;
  /** The one before is from the same fan, so there is no need to say who is talking. */
  follows: boolean;
  onMore: (message: ChatMessage) => void;
}

/** How far to the right a message has to be pulled to answer it, in pixels. */
const SWIPE = 56;

/** Pulling a message to the right answers it, as in every chat app. */
function useSwipe(onSwipe: () => void) {
  const from = useRef<{ x: number; y: number; by: number } | null>(null);
  const move = (element: HTMLElement, by: number) => {
    element.style.translate = by ? `${by}px 0` : '';
    element.style.transition = by ? 'none' : 'translate 0.3s var(--ease-soft)';
  };
  const end = (event: TouchEvent<HTMLElement>) => {
    if (from.current && from.current.by >= SWIPE) onSwipe();
    from.current = null;
    move(event.currentTarget, 0);
  };
  return {
    onTouchStart: (event: TouchEvent) => {
      const touch = event.touches[0]!;
      from.current = { x: touch.clientX, y: touch.clientY, by: 0 };
    },
    onTouchMove: (event: TouchEvent<HTMLElement>) => {
      const start = from.current;
      const touch = event.touches[0]!;
      if (!start) return;
      const right = touch.clientX - start.x;
      if (start.by === 0 && right < 2 * Math.abs(touch.clientY - start.y) + 8) return;
      start.by = Math.max(1, Math.min(right, SWIPE + 16));
      move(event.currentTarget, start.by);
    },
    onTouchEnd: end,
    onTouchCancel: end,
  };
}

export const Message = memo(function Message({ message, me, follows, onMore }: MessageProps) {
  const queryClient = useQueryClient();
  const { id, userId, name, picture, text, at, replyTo, attachment, verdict } = message;
  const isAi = userId === null;
  const isMine = me !== null && userId === me.id;
  const isForMe = me !== null && !isMine && (mentions(text, me.name) || replyTo?.name === me.name);
  // A sticker or a GIF on its own needs no bubble around it.
  const isBare = !text && !replyTo && attachment && attachment.kind !== 'ball';
  const swipe = useSwipe(() => answer(message));

  const react = (emoji: Emoji) =>
    whenSignedIn('to react to messages', () => void reactTo(queryClient, message, emoji));

  return (
    <li
      id={`message-${id}`}
      {...swipe}
      className={cn(
        'group/message relative grid touch-pan-y animate-rise',
        isMine
          ? 'justify-items-end pl-12'
          : 'grid-cols-[2.25rem_minmax(0,1fr)] items-end gap-2 pr-10',
        follows ? 'mt-1' : 'mt-4 first:mt-0',
      )}
    >
      {!isMine &&
        (isAi ? (
          <Umpire />
        ) : (
          <Avatar
            id={userId}
            name={name}
            picture={picture}
            className={cn(follows && 'invisible h-0')}
          />
        ))}
      <div className={cn('grid min-w-0', isMine ? 'justify-items-end' : 'justify-items-start')}>
        {!follows && (
          <p className="mb-1 flex max-w-full items-baseline gap-2 px-1">
            <b className="truncate font-semibold">{isMine ? 'You' : name}</b>
            <span className="figures shrink-0 text-sm text-muted" title="The over it was sent in">
              {at}
            </span>
          </p>
        )}
        <div
          onClick={(event) => {
            // A tap is enough on a phone. With a mouse there are buttons for it.
            if (event.target instanceof Element && event.target.closest('button')) return;
            if (window.matchMedia('(hover: none)').matches) onMore(message);
          }}
          className={cn(
            'max-w-full min-w-0 break-words',
            !isBare && 'rounded-3xl px-3.5 py-2.5',
            !isBare && (isMine ? 'rounded-br-md' : 'rounded-bl-md'),
            !isBare &&
              (isAi
                ? 'bg-lilac text-ink'
                : isMine
                  ? 'bg-mint text-ink'
                  : isForMe
                    ? 'bg-(--bubble) shadow-[inset_0_0_0_2px_var(--color-butter)]'
                    : 'bg-(--bubble)'),
          )}
        >
          {verdict && <Stamp verdict={verdict} />}
          {replyTo && <Quote of={replyTo} />}
          {text && (
            <p>
              <ChatText text={text} me={me?.name ?? null} />
            </p>
          )}
          {attachment && (
            <div className={cn(text && 'mt-2')}>
              <Attachment attachment={attachment} />
            </div>
          )}
        </div>
        <Reactions message={message} />
      </div>
      <div
        className={cn(
          'pointer-events-none absolute -top-5 z-10 flex rounded-full bg-raised p-0.5 text-text opacity-0 shadow-[0_2px_12px_rgb(0_0_0/0.18)] transition-opacity',
          'group-hover/message:pointer-events-auto group-hover/message:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100',
          isMine ? 'right-0' : 'right-2',
        )}
      >
        {QUICK_EMOJI.slice(0, 4).map((emoji) => (
          <Tool key={emoji} label={`React with ${emoji}`} onClick={() => react(emoji)}>
            <span className="text-lg leading-none">{emoji}</span>
          </Tool>
        ))}
        <Tool label="Reply" onClick={() => answer(message)}>
          <Reply className="size-4.5" />
        </Tool>
        {!isAi && (
          <Tool label="Let the third umpire check it" onClick={() => askForReview(message)}>
            <Umpire className="size-6" />
          </Tool>
        )}
        <Tool
          label={`More for the message of ${isMine ? 'yours' : name}`}
          onClick={() => onMore(message)}
        >
          {isAi ? <SmilePlus className="size-4.5" /> : <Ellipsis className="size-4.5" />}
        </Tool>
      </div>
    </li>
  );
});
