import {
  describeBall,
  isLegal,
  scoreLine,
  type Ball,
  type Delivery,
  type InningsState,
} from '@krikbuzz/shared';

/** Gives a delivery its number, the score after it and its first line of commentary. */
export function toBall(
  matchId: string,
  seq: number,
  d: Delivery,
  innings: InningsState,
  bowledAt: Date,
): Ball {
  return {
    type: 'ball',
    matchId,
    seq,
    ...d,
    runs: d.batRuns + d.extras,
    legal: isLegal(d.extraType),
    score: scoreLine(innings),
    commentary: describeBall(d, innings, seq),
    commentaryBy: 'auto',
    bowledAt: bowledAt.toISOString(),
  };
}
