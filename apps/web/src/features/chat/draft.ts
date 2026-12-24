import type { Ball, ChatMessage } from '@krikbuzz/shared';
import { create } from 'zustand';

interface Draft {
  replyTo: ChatMessage | null;
  ball: Ball | null;
}

const EMPTY: Draft = { replyTo: null, ball: null };

/** What goes along with the words being written. The words themselves stay in the text box. */
export const useDraft = create<Draft>()(() => EMPTY);

export const answer = (message: ChatMessage) => useDraft.setState({ replyTo: message });
export const attachBall = (ball: Ball) => useDraft.setState({ ball });
export const clearDraft = () => useDraft.setState(EMPTY);
