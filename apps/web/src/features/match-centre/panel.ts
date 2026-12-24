import type { Ball } from '@krikbuzz/shared';
import { create } from 'zustand';
import { attachBall } from '@/features/chat/draft';

export type Panel = 'commentary' | 'highlights' | 'chat';

/** What the column next to the match shows on a big screen. */
export const usePanel = create<{ panel: Panel }>()(() => ({ panel: 'commentary' }));

export const setPanel = (panel: Panel) => usePanel.setState({ panel });

/** Puts a ball into the next message, and opens the chat next to the match. */
export function talkAbout(ball: Ball) {
  attachBall(ball);
  setPanel('chat');
}
