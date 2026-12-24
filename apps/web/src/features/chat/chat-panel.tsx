'use client';

import { CALLS_THE_AI, type ChatMessage } from '@krikbuzz/shared';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowDown } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button, IconButton } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { useUser } from '@/features/auth/session';
import { errorText } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useStickToEnd } from '@/lib/hooks';
import { CHAT_KEY, mergeMessages, useReviews, useUnread } from './chat-data';
import { Composer } from './composer';
import { Message } from './message';
import { MessageSheet } from './message-sheet';
import { Umpire } from './umpire';
import { useChat } from './use-chat';

/** Messages that come this soon after one another belong together. */
const TOGETHER_MS = 3 * 60_000;

/** "@ai" with nothing else, under the message of somebody. */
const isOnlyACall = ({ text, replyTo }: ChatMessage) =>
  replyTo !== undefined && text.replace(CALLS_THE_AI, '').trim() === '';

function follows(message: ChatMessage, before: ChatMessage | undefined): boolean {
  return (
    before !== undefined &&
    before.userId !== null &&
    before.userId === message.userId &&
    !isOnlyACall(before) &&
    Date.parse(message.sentAt) - Date.parse(before.sentAt) < TOGETHER_MS
  );
}

const MessagesSkeleton = () => (
  <div className="grid gap-5" aria-hidden>
    {[40, 75, 55, 65].map((width) => (
      <div key={width} className="grid grid-cols-[2.25rem_1fr] items-end gap-2">
        <Skeleton className="size-9 rounded-full" />
        <div className="grid gap-2" style={{ width: `${width}%` }}>
          <Skeleton className="h-3.5 w-16 rounded-full" />
          <Skeleton className="h-11 rounded-3xl rounded-bl-md" />
        </div>
      </div>
    ))}
  </div>
);

/** Shown while the AI looks something up, which takes a few seconds, like on TV. */
const Reviewing = () => (
  <div role="status" className="mt-4 flex animate-rise items-end gap-2">
    <Umpire />
    <p className="rounded-3xl rounded-bl-md bg-lilac px-3.5 py-2.5 text-ink">
      <span className="shimmer font-medium [--muted:#6a6590] [--text:var(--color-ink)]">
        Checking the record books…
      </span>
    </p>
  </div>
);

interface ChatPanelProps {
  /** Straight on the page instead of inside a card, which needs other colours. */
  onPage?: boolean;
  className?: string;
}

/** The whole chat: messages that scroll and the box to write in. Fills the height it is given. */
export function ChatPanel({ onPage = false, className }: ChatPanelProps) {
  const user = useUser();
  const queryClient = useQueryClient();
  const { messages, error, refetch, hasOlder, loadingOlder, loadOlder } = useChat();
  const { box, content, isAway, jumpToEnd, holdPlace } = useStickToEnd();
  const isReviewing = useReviews((s) => s.ids.length > 0);
  const [chosen, setChosen] = useState<ChatMessage | null>(null);

  useEffect(() => {
    useUnread.setState({ count: 0, open: true });
    return () => useUnread.setState({ open: false });
  }, []);

  return (
    <div
      className={cn(
        'grid min-h-0 grid-rows-[1fr_auto] gap-3',
        onPage ? '[--bubble:var(--card)]' : '[--bubble:var(--sunken)]',
        className,
      )}
    >
      <div className="relative min-h-0">
        <div
          ref={box}
          data-lenis-prevent
          className="thin-scroll h-full overflow-x-hidden overflow-y-auto [overflow-anchor:none]"
        >
          <div ref={content} className="flex min-h-full flex-col justify-end pt-6 pb-1">
            {hasOlder && (
              <Button
                variant="soft"
                busy={loadingOlder}
                className="mb-4 self-center"
                onClick={() => void loadOlder(holdPlace)}
              >
                Show older messages
              </Button>
            )}
            {!messages && !error && <MessagesSkeleton />}
            {!messages && error && (
              <Notice
                mood="hurt"
                title="Chat didn't load"
                action={<Button onClick={() => void refetch()}>Try again</Button>}
              >
                {errorText(error)}
              </Notice>
            )}
            {messages?.length === 0 && (
              <Notice mood="happy" title="Nobody has said anything yet">
                Be the first. Everyone watching this match will see it.
              </Notice>
            )}
            {messages && messages.length > 0 && (
              <ol aria-label="Messages">
                {messages.map((message, i) =>
                  isOnlyACall(message) ? (
                    <li key={message.id} className="mt-4 text-center text-sm text-muted">
                      <b className="font-semibold">
                        {message.userId === user?.id ? 'You' : message.name}
                      </b>{' '}
                      asked for a review
                    </li>
                  ) : (
                    <Message
                      key={message.id}
                      message={message}
                      me={user}
                      follows={follows(message, messages[i - 1])}
                      onMore={setChosen}
                    />
                  ),
                )}
              </ol>
            )}
            {isReviewing && <Reviewing />}
          </div>
        </div>
        {isAway && (
          <IconButton
            label="Go to the newest message"
            tone="ink"
            onClick={jumpToEnd}
            className="absolute bottom-2 left-1/2 -translate-x-1/2 animate-pop shadow-lg"
          >
            <ArrowDown className="size-5" />
          </IconButton>
        )}
      </div>
      <Composer
        onSent={(message) => {
          queryClient.setQueryData<ChatMessage[]>(CHAT_KEY, (old) =>
            mergeMessages(old ?? [], [message]),
          );
          jumpToEnd();
        }}
      />
      <MessageSheet message={chosen} me={user} onClose={() => setChosen(null)} />
    </div>
  );
}
