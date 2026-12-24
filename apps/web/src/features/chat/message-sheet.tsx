'use client';

import { EMOJI, type ChatMessage, type PublicUser } from '@krikbuzz/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Copy, Reply, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Sheet } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { whenSignedIn } from '@/features/auth/prompt';
import { cn } from '@/lib/cn';
import { answer } from './draft';
import { inShort } from './quote';
import { Umpire } from './umpire';
import { askForReview, deleteMessage, reactTo } from './use-chat';

interface ActionProps {
  icon: ReactNode;
  onClick: () => void;
  className?: string;
  children: ReactNode;
}

const Action = ({ icon, onClick, className, children }: ActionProps) => (
  <button
    type="button"
    onClick={onClick}
    className={cn(
      'flex min-h-13 w-full items-center gap-3.5 rounded-2xl px-3 text-left font-medium transition-colors hover:bg-sunken active:bg-sunken',
      className,
    )}
  >
    <span className="grid size-7 place-items-center">{icon}</span>
    {children}
  </button>
);

interface MessageSheetProps {
  message: ChatMessage | null;
  me: PublicUser | null;
  onClose: () => void;
}

/** Everything that can be done with one message. */
export function MessageSheet({ message, me, onClose }: MessageSheetProps) {
  const queryClient = useQueryClient();
  const canDelete = me !== null && (message?.userId === me.id || me.role === 'admin');

  const copy = (text: string) =>
    navigator.clipboard.writeText(text).then(
      () => toast('Copied', 'good'),
      () => toast('Your browser did not allow it', 'bad'),
    );

  return (
    <Sheet open={message !== null} onClose={onClose} title={message?.name ?? 'Message'}>
      {message && (
        <>
          <p className="-mt-2 line-clamp-2 text-muted">{inShort(message)}</p>
          <div role="group" aria-label="React" className="grid grid-cols-8 gap-1">
            {EMOJI.map((emoji) => (
              <button
                key={emoji}
                type="button"
                aria-pressed={message.mine === emoji}
                onClick={() => {
                  onClose();
                  whenSignedIn(
                    'to react to messages',
                    () => void reactTo(queryClient, message, emoji),
                  );
                }}
                className={cn(
                  'grid aspect-square place-items-center rounded-full text-[1.6rem] leading-none transition-transform duration-200 ease-spring hover:scale-115 active:scale-90',
                  message.mine === emoji && 'bg-butter',
                )}
              >
                {emoji}
              </button>
            ))}
          </div>
          <div className="-mx-2 grid">
            <Action
              icon={<Reply className="size-5.5" />}
              onClick={() => {
                onClose();
                answer(message);
              }}
            >
              Reply
            </Action>
            {message.userId !== null && (
              <Action
                icon={<Umpire className="size-7" />}
                onClick={() => {
                  onClose();
                  askForReview(message);
                }}
              >
                <span className="grid leading-snug">
                  Let the third umpire check it
                  <span className="text-sm font-normal text-muted">
                    AI looks it up in the scorecard and the record books
                  </span>
                </span>
              </Action>
            )}
            {message.text && (
              <Action
                icon={<Copy className="size-5" />}
                onClick={() => {
                  onClose();
                  void copy(message.text);
                }}
              >
                Copy the text
              </Action>
            )}
            {canDelete && (
              <Action
                icon={<Trash2 className="size-5" />}
                className="text-alert"
                onClick={() => {
                  onClose();
                  void deleteMessage(queryClient, message.id);
                }}
              >
                Delete for everyone
              </Action>
            )}
          </div>
        </>
      )}
    </Sheet>
  );
}
