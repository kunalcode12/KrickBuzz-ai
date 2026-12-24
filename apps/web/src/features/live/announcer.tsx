'use client';

import { surname, type Ball, type MatchState } from '@krikbuzz/shared';
import { useStore } from 'zustand';
import { useOnStage } from './store';

/** Only wickets, the end of an over and the result. Reading out every ball would never stop. */
function announcement(match: MatchState, ball: Ball): string {
  if (match.result) return match.result.text;
  const innings = match.innings[ball.innings - 1]!;
  const score = `${innings.batting.city} ${innings.runs} for ${innings.wickets}`;
  if (ball.wicket) return `Wicket. ${surname(ball.wicket.player)}, ${ball.wicket.kind}. ${score}.`;
  const over = innings.overs.at(-1);
  if (over?.complete) return `End of over ${over.over + 1}. ${score}.`;
  return '';
}

/** Tells screen readers what the big animations show everyone else. */
export function Announcer() {
  const store = useOnStage((s) => s.store);
  const text = useStore(store, ({ data }) => {
    const ball = data?.balls.at(-1);
    return data && ball && ball.seq > data.catchingUpTo ? announcement(data.match, ball) : '';
  });
  return (
    <p role="status" className="sr-only">
      {text}
    </p>
  );
}
