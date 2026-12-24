import type {
  Ball,
  FixtureTeam,
  InningsNumber,
  InningsSummary,
  MatchState,
  OverLine,
} from '@krikbuzz/shared';
import { milestoneOf, type Milestone } from '@/features/commentators/event';

export type Entry =
  | {
      kind: 'ball';
      key: string;
      ball: Ball;
      milestone: Milestone | null;
      batting: FixtureTeam | undefined;
    }
  | { kind: 'over'; key: string; over: OverLine; city: string }
  | { kind: 'story'; key: string; summary: InningsSummary; city: string };

/** The balls on which a batter reached fifty or a hundred, by sequence number. */
function findMilestones(balls: Ball[]): Map<number, Milestone> {
  const scores = new Map<string, { runs: number; balls: number }>();
  const found = new Map<number, Milestone>();
  for (const ball of balls) {
    const score = scores.get(ball.batter) ?? { runs: 0, balls: 0 };
    score.runs += ball.batRuns;
    if (ball.extraType !== 'wide') score.balls += 1;
    scores.set(ball.batter, score);
    const milestone = milestoneOf(ball, score.runs, score.balls);
    if (milestone) found.set(ball.seq, milestone);
  }
  return found;
}

/** Everything in the commentary, newest first: balls, a line after every over, innings stories. */
export function buildEntries(
  match: MatchState,
  balls: Ball[],
  summaries: InningsSummary[],
): Entry[] {
  const entries: Entry[] = [];
  const milestones = findMilestones(balls);
  const cityOf = (number: InningsNumber) => match.innings[number - 1]?.batting.city ?? '';
  let newer: Ball | undefined;

  for (const ball of balls.toReversed()) {
    const { innings: number, over } = ball;
    const innings = match.innings[number - 1];
    const endsInnings = newer?.innings !== number;
    const endsOver = endsInnings || newer?.over !== over;
    newer = ball;

    const summary = endsInnings && summaries.find((s) => s.innings === number);
    if (summary) {
      entries.push({ kind: 'story', key: `story-${number}`, summary, city: cityOf(number) });
    }
    const line = endsOver && innings?.overs.find((o) => o.over === over);
    if (line && (line.complete || innings?.closed)) {
      const key = `over-${number}-${over}`;
      entries.push({ kind: 'over', key, over: line, city: cityOf(number) });
    }
    const milestone = milestones.get(ball.seq) ?? null;
    const batting = innings?.batting;
    entries.push({ kind: 'ball', key: `ball-${ball.seq}`, ball, milestone, batting });
  }
  return entries;
}

/** Wickets, sixes, fifties and the stories. For anyone who joined late. */
export const isHighlight = (entry: Entry): boolean =>
  entry.kind === 'story' ||
  (entry.kind === 'ball' &&
    (entry.ball.wicket !== null || entry.ball.batRuns === 6 || entry.milestone !== null));
