import type { LiveMessage, Prediction } from '@krikbuzz/shared';
import type { QueryClient } from '@tanstack/react-query';
import { toast } from '@/components/ui/toast';
import {
  addChatMessage,
  changeReactions,
  CHAT_KEY,
  removeChatMessage,
} from '@/features/chat/chat-data';
import { showReactions } from '@/features/cheering/cheering';
import { LEADERBOARD_KEY } from '@/features/leaderboard/leaderboard';
import { MATCHES_KEY } from '@/features/matches/matches';
import { PREDICTIONS_KEY, settleOver } from '@/features/predictions/predictions';

/** Everyone gets the same message at the same moment. Spreading refetches out is kinder to the API. */
const SPREAD_MS = 2_500;

function announcePoints(prediction: Prediction, runs: number): void {
  const result = `Over ${prediction.over + 1} went for ${runs}.`;
  if (prediction.points === 10) toast(`${result} Spot on, +10 points!`, 'good');
  else if (prediction.points) toast(`${result} One off, +${prediction.points} points.`, 'good');
  else toast(`${result} No points this time.`);
}

/** Things that happen around the app when a message arrives, apart from updating the match itself. */
export function createReactions(queryClient: QueryClient): (message: LiveMessage) => void {
  let connectedBefore = false;
  const refresh = (...keys: string[]) => {
    setTimeout(() => {
      for (const key of keys) void queryClient.invalidateQueries({ queryKey: [key] });
    }, Math.random() * SPREAD_MS);
  };

  return (message) => {
    switch (message.type) {
      case 'hello':
        // Balls are replayed after a reconnect. Everything else has to be asked for again. The chat
        // also the first time, because somebody may have written while the connection was opened.
        if (connectedBefore) refresh(CHAT_KEY[0], PREDICTIONS_KEY, LEADERBOARD_KEY);
        else void queryClient.invalidateQueries({ queryKey: CHAT_KEY });
        connectedBefore = true;
        break;
      case 'chat':
        addChatMessage(queryClient, message.message);
        break;
      case 'chat-removed':
        removeChatMessage(queryClient, message.id);
        break;
      case 'chat-reactions':
        changeReactions(queryClient, message);
        break;
      case 'reactions':
        showReactions(message);
        break;
      case 'over': {
        const scored = settleOver(queryClient, message);
        if (scored) {
          announcePoints(scored, message.runs);
          refresh(LEADERBOARD_KEY);
        }
        break;
      }
      case 'result':
        refresh(MATCHES_KEY);
        break;
      case 'fixture':
        refresh(MATCHES_KEY, PREDICTIONS_KEY, LEADERBOARD_KEY);
        break;
    }
  };
}
