import {
  applyBall,
  currentInnings,
  startMatch,
  surname,
  type Ball,
  type Emoji,
  type EmojiCounts,
  type InningsSummary,
  type LeaderboardRow,
  type LeaderboardScope,
  type LiveMessage,
  type MatchSnapshot,
  type MatchState,
  type OverRef,
  type PickCounts,
} from '@krikbuzz/shared';

export type MomentKind = 'four' | 'six' | 'wicket' | 'fifty' | 'hundred';

/** A ball big enough to fill the scoreboard for a second or two. */
export interface Moment {
  seq: number;
  kind: MomentKind;
  detail: string;
}

export interface Picks extends OverRef {
  counts: PickCounts;
}

/** The game that has just ended. It stays on screen for a while after the next one starts. */
export interface FinishedMatch {
  state: MatchState;
  summaries: InningsSummary[];
}

export interface LiveData {
  match: MatchState;
  /** Every ball of this game, newest last. */
  balls: Ball[];
  summaries: InningsSummary[];
  viewers: number;
  picks: Picks | null;
  boards: Partial<Record<LeaderboardScope, LeaderboardRow[]>>;
  moment: Moment | null;
  finished: FinishedMatch | null;
  /** What fans have thrown at each ball, by its number. */
  reactions: Record<number, EmojiCounts>;
  /** How loud each side's fans have been, in the order of the teams. */
  cheers: [number, number];
  /** Balls up to here are ones we missed, so they are applied without any fanfare. */
  catchingUpTo: number;
}

/** The part of a snapshot the live screens are built from. */
export type LiveSnapshot = Pick<
  MatchSnapshot,
  'state' | 'balls' | 'summaries' | 'viewers' | 'reactions' | 'cheers'
>;

export function fromSnapshot(snapshot: LiveSnapshot, before: LiveData | null): LiveData {
  const { state, balls, summaries } = snapshot;
  return {
    match: state,
    balls,
    summaries,
    viewers: snapshot.viewers,
    picks: null,
    boards: before?.boards ?? {},
    moment: null,
    finished: state.result ? { state, summaries } : (before?.finished ?? null),
    reactions: snapshot.reactions,
    cheers: snapshot.cheers,
    catchingUpTo: state.lastSeq,
  };
}

function momentOf(ball: Ball, match: MatchState): Moment | null {
  const innings = match.innings[ball.innings - 1]!;
  const { seq } = ball;
  if (ball.wicket) {
    const out = innings.batters.find((b) => b.name === ball.wicket!.player);
    if (!out) return null;
    return { seq, kind: 'wicket', detail: `${surname(out.name)} ${out.runs} (${out.balls})` };
  }

  const batter = innings.batters.find((b) => b.name === ball.batter);
  if (!batter || ball.batRuns === 0) return null;
  const reached = (mark: number) =>
    batter.runs >= mark && batter.runs - ball.batRuns < mark && ball.batRuns > 0;
  const name = surname(batter.name);
  if (reached(100)) return { seq, kind: 'hundred', detail: `${name}, off ${batter.balls} balls` };
  if (reached(50)) return { seq, kind: 'fifty', detail: `${name}, off ${batter.balls} balls` };
  if (ball.batRuns === 6)
    return { seq, kind: 'six', detail: `${name}, over ${ball.detail.region}` };
  if (ball.batRuns === 4)
    return { seq, kind: 'four', detail: `${name}, past ${ball.detail.region}` };
  return null;
}

/** Newer version of a summary replaces the older one, for example when the AI has rewritten it. */
const withSummary = (list: InningsSummary[], summary: InningsSummary) => [
  ...list.filter((s) => s.innings !== summary.innings),
  summary,
];

function addUp(counts: EmojiCounts = {}, added: EmojiCounts): EmojiCounts {
  const sum = { ...counts };
  for (const [emoji, n] of Object.entries(added) as [Emoji, number][]) {
    sum[emoji] = (sum[emoji] ?? 0) + n;
  }
  return sum;
}

/** A line is either the desk's own, or the same ball told by one of the characters. */
type Line = Extract<LiveMessage, { type: 'commentary' }>['lines'][number];

const withLine = (ball: Ball, { text, voice }: Line): Ball =>
  voice
    ? { ...ball, voices: { ...ball.voices, [voice]: text } }
    : { ...ball, commentary: text, commentaryBy: 'ai' };

/**
 * Applies one message from the server. Returns "stale" when it does not fit on top of what we have,
 * which means the caller has to load the match again.
 */
export function receive(data: LiveData, message: LiveMessage): LiveData | 'stale' {
  const { match } = data;
  switch (message.type) {
    case 'ball': {
      if (message.seq <= match.lastSeq) return data;
      const fits =
        message.seq === match.lastSeq + 1 &&
        message.fixture === match.fixture.number &&
        !match.result;
      if (!fits) return 'stale';

      const next = applyBall(match, message);
      return {
        ...data,
        match: next,
        balls: [...data.balls, message],
        moment: message.seq > data.catchingUpTo ? momentOf(message, next) : data.moment,
        finished: next.result ? { state: next, summaries: data.summaries } : data.finished,
      };
    }
    case 'fixture':
      if (message.fixture.number <= match.fixture.number) return data;
      return {
        ...data,
        match: startMatch(message.fixture, match.lastSeq),
        balls: [],
        summaries: [],
        picks: null,
        moment: null,
        boards: { ...data.boards, match: [] },
        reactions: {},
        cheers: [0, 0],
      };
    case 'commentary': {
      const written = new Set(message.lines.map((line) => line.seq));
      return {
        ...data,
        balls: data.balls.map((ball) =>
          written.has(ball.seq)
            ? message.lines.filter((line) => line.seq === ball.seq).reduce(withLine, ball)
            : ball,
        ),
      };
    }
    case 'reactions': {
      const reactions = { ...data.reactions };
      for (const { seq, added } of message.balls) reactions[seq] = addUp(reactions[seq], added);
      const [first, second] = message.cheers;
      return { ...data, reactions, cheers: [data.cheers[0] + first, data.cheers[1] + second] };
    }
    case 'summary': {
      const { summary } = message;
      const { finished } = data;
      const isCurrent = summary.fixture === match.fixture.number;
      const isFinished = summary.fixture === finished?.state.fixture.number;
      return {
        ...data,
        summaries: isCurrent ? withSummary(data.summaries, summary) : data.summaries,
        finished: isFinished
          ? { ...finished, summaries: withSummary(finished.summaries, summary) }
          : finished,
      };
    }
    case 'picks': {
      if (message.fixture !== match.fixture.number) return data;
      const { innings, over, counts } = message;
      return { ...data, picks: { innings, over, counts } };
    }
    case 'leaderboard':
      return { ...data, boards: { ...data.boards, [message.scope]: message.leaderboard } };
    case 'hello':
      return { ...data, viewers: message.viewers, catchingUpTo: message.lastSeq };
    case 'viewers':
      return { ...data, viewers: message.count };
    case 'resync':
      return 'stale';
    default:
      return data;
  }
}

/** Balls that count, still to come in the over being bowled. Zero between overs. */
export function ballsLeftInOver(match: MatchState): number {
  const innings = currentInnings(match);
  const over = innings.overs.at(-1);
  if (!over || over.complete || innings.closed) return 0;
  return 6 - (innings.legalBalls % 6);
}
