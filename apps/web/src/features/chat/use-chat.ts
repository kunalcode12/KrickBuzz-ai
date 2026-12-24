import type { ChatInput, ChatMessage, Emoji, EmojiCounts } from '@krikbuzz/shared';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { toast } from '@/components/ui/toast';
import { whenSignedIn } from '@/features/auth/prompt';
import { api, errorText } from '@/lib/api';
import { LIVE_MATCH } from '@/lib/env';
import {
  addNewestPage,
  CHAT_KEY,
  mergeMessages,
  removeChatMessage,
  updateChatMessage,
} from './chat-data';

const PATH = `/api/matches/${LIVE_MATCH}/chat`;
const PAGE = 50;

const fetchPage = (before?: number, signal?: AbortSignal) =>
  api<{ messages: ChatMessage[] }>(before ? `${PATH}?before=${before}` : PATH, { signal }).then(
    (r) => r.messages,
  );

/** The messages, oldest first. New ones are added by the live connection. */
export function useChat() {
  const queryClient = useQueryClient();
  const [reachedStart, setReachedStart] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const query = useQuery({
    queryKey: CHAT_KEY,
    queryFn: async ({ signal }) => addNewestPage(queryClient, await fetchPage(undefined, signal)),
    staleTime: Infinity,
  });

  const messages = query.data;
  const hasOlder = messages !== undefined && messages.length >= PAGE && !reachedStart;

  /** `beforeAdding` runs right before the older messages appear above the ones on screen. */
  const loadOlder = useCallback(
    async (beforeAdding: () => void) => {
      const oldest = queryClient.getQueryData<ChatMessage[]>(CHAT_KEY)?.[0];
      if (!oldest || loadingOlder) return;
      setLoadingOlder(true);
      try {
        const page = await fetchPage(oldest.id);
        if (page.length < PAGE) setReachedStart(true);
        if (page.length > 0) beforeAdding();
        queryClient.setQueryData<ChatMessage[]>(CHAT_KEY, (old) => mergeMessages(page, old ?? []));
      } catch (error) {
        toast(errorText(error), 'bad');
      }
      setLoadingOlder(false);
    },
    [queryClient, loadingOlder],
  );

  return {
    messages,
    error: query.error,
    refetch: query.refetch,
    hasOlder,
    loadingOlder,
    loadOlder,
  };
}

export const sendMessage = (message: ChatInput) =>
  api<{ message: ChatMessage }>(PATH, { method: 'POST', body: message }).then((r) => r.message);

/** Sends a message to the third umpire. The answer comes back as a message of its own. */
export const askForReview = (message: ChatMessage) =>
  whenSignedIn('to ask the third umpire', () => {
    sendMessage({ text: '@ai', replyTo: message.id }).catch((error: unknown) =>
      toast(errorText(error), 'bad'),
    );
  });

/** Shows the reaction at once, and takes it back if the server says no. The same emoji undoes it. */
export async function reactTo(
  queryClient: QueryClient,
  { id, mine, reactions = {} }: ChatMessage,
  chosen: Emoji,
): Promise<void> {
  const emoji = chosen === mine ? null : chosen;
  const counts: EmojiCounts = { ...reactions };
  if (mine) counts[mine] = Math.max(0, (counts[mine] ?? 1) - 1);
  if (emoji) counts[emoji] = (counts[emoji] ?? 0) + 1;
  updateChatMessage(queryClient, id, { reactions: counts, mine: emoji ?? undefined });
  try {
    const saved = await api<{ reactions: EmojiCounts }>(`${PATH}/${id}/reaction`, {
      method: 'PUT',
      body: { emoji },
    });
    updateChatMessage(queryClient, id, { reactions: saved.reactions });
  } catch (error) {
    updateChatMessage(queryClient, id, { reactions, mine });
    toast(errorText(error), 'bad');
  }
}

export async function deleteMessage(queryClient: QueryClient, id: number): Promise<void> {
  try {
    await api(`${PATH}/${id}`, { method: 'DELETE' });
    removeChatMessage(queryClient, id);
  } catch (error) {
    toast(errorText(error), 'bad');
  }
}
