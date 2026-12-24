import { useEffect } from 'react';
import { useUser } from '@/features/auth/session';
import { loadConversation, useConversation } from './conversation';

/**
 * Brings back what this fan asked earlier. It is loaded once and then survives page changes, but
 * it never survives a change of fan.
 */
export function useAskHistory(): void {
  const userId = useUser()?.id ?? null;
  useEffect(() => {
    if (useConversation.getState().owner === userId) return;
    useConversation.setState((now) => ({
      owner: userId,
      loaded: userId === null,
      // Someone who has just signed in to ask a question must not lose that question.
      turns: now.owner === null ? now.turns : [],
    }));
    if (userId) void loadConversation(userId);
  }, [userId]);
}
