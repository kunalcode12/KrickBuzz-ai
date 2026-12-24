import { CALLS_THE_AI, type ChatMessage, type LiveMessage } from '@krikbuzz/shared';
import type { QueryClient } from '@tanstack/react-query';
import { create } from 'zustand';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/features/auth/session';
import { mentions, type Fan } from './mentions';

export const CHAT_KEY = ['chat'] as const;

/** Older messages are dropped from memory. They can be loaded again by scrolling up. */
const KEEP = 400;
/** The third umpire answers within a few seconds, or not at all. */
const REVIEW_MS = 25_000;

export const useUnread = create<{ count: number; open: boolean }>()(() => ({
  count: 0,
  open: false,
}));

/** Messages the third umpire is looking at right now. */
export const useReviews = create<{ ids: number[] }>()(() => ({ ids: [] }));

const endReview = (id: number) =>
  useReviews.setState(({ ids }) => (ids.includes(id) ? { ids: ids.filter((i) => i !== id) } : {}));

function followReview({ id, userId, text, replyTo }: ChatMessage): void {
  // Whoever asks about a message of somebody else gets an answer to that message.
  const about = replyTo?.id ?? id;
  if (userId === null) {
    endReview(about);
  } else if (CALLS_THE_AI.test(text)) {
    useReviews.setState(({ ids }) => ({ ids: [...ids.filter((i) => i !== about), about] }));
    setTimeout(() => endReview(about), REVIEW_MS);
  }
}

/** Tells a fan who is looking at something else that somebody wants them. */
function callOver({ userId, name, text, replyTo }: ChatMessage): void {
  const me = useSession.getState().user;
  if (!me || userId === me.id) return;
  const isReply = replyTo?.name === me.name;
  if (userId === null) {
    if (isReply) toast('The third umpire has looked at your message');
  } else if (isReply || mentions(text, me.name)) {
    toast(`${name} ${isReply ? 'replied to' : 'mentioned'} you in the chat`);
  }
}

export const mergeMessages = (a: ChatMessage[], b: ChatMessage[]): ChatMessage[] =>
  [...new Map([...a, ...b].map((message) => [message.id, message])).values()].sort(
    (x, y) => x.id - y.id,
  );

/** Messages that came in before the chat was loaded. Its first page may have been read without them. */
let early: ChatMessage[] = [];

/**
 * Puts the newest page from the server together with what is on screen. The page has the last word on
 * its own stretch, so what was deleted in the meantime disappears. Older messages only stay when the
 * two join up. Otherwise some are missing in between, and scrolling up brings them all back.
 */
export function addNewestPage(queryClient: QueryClient, page: ChatMessage[]): ChatMessage[] {
  const known = queryClient.getQueryData<ChatMessage[]>(CHAT_KEY);
  const firstId = page[0]?.id ?? 0;
  const lastId = page.at(-1)?.id ?? 0;
  const joinsUp = known?.some(({ id }) => id === firstId) ?? false;
  const kept = (known ?? early).filter(({ id }) => id > lastId || (joinsUp && id < firstId));
  early = [];
  return mergeMessages(kept, page);
}

export function addChatMessage(queryClient: QueryClient, message: ChatMessage): void {
  const known = queryClient.getQueryData<ChatMessage[]>(CHAT_KEY);
  const all = mergeMessages(known ?? early, [message]).slice(-KEEP);
  if (known) queryClient.setQueryData(CHAT_KEY, all);
  else early = all;
  followReview(message);
  const { open, count } = useUnread.getState();
  useUnread.setState({ count: open ? 0 : count + 1 });
  if (!open) callOver(message);
}

export function removeChatMessage(queryClient: QueryClient, id: number): void {
  early = early.filter((m) => m.id !== id);
  queryClient.setQueryData<ChatMessage[]>(CHAT_KEY, (old) => old?.filter((m) => m.id !== id));
  endReview(id);
}

export function updateChatMessage(
  queryClient: QueryClient,
  id: number,
  change: Partial<ChatMessage>,
): void {
  queryClient.setQueryData<ChatMessage[]>(CHAT_KEY, (old) =>
    old?.map((message) => (message.id === id ? { ...message, ...change } : message)),
  );
}

/** What fans have put under messages in the last second. */
export function changeReactions(
  queryClient: QueryClient,
  { messages }: Extract<LiveMessage, { type: 'chat-reactions' }>,
): void {
  const changed = new Map(messages.map(({ id, counts }) => [id, counts]));
  queryClient.setQueryData<ChatMessage[]>(CHAT_KEY, (old) =>
    old?.map((message) => {
      const reactions = changed.get(message.id);
      return reactions ? { ...message, reactions } : message;
    }),
  );
}

/** Who can be tagged: everybody who has written lately, the latest first. */
export function recentFans(messages: ChatMessage[] | undefined, except?: string): Fan[] {
  const fans = new Map<string, Fan>();
  for (const { userId, name, picture } of (messages ?? []).toReversed()) {
    if (userId === null || userId === except || fans.has(userId)) continue;
    fans.set(userId, { id: userId, name, ...(picture && { picture }) });
  }
  return [...fans.values()];
}
