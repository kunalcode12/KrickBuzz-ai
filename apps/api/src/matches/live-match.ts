import {
  applyBall,
  replay,
  startMatch,
  type Ball,
  type Emoji,
  type EmojiCounts,
  type Fixture,
  type InningsSummary,
  type LiveMessage,
  type MatchState,
} from '@krikbuzz/shared';

/** Falling further behind than this is not a dropped connection, it is a new visit. */
const MAX_REPLAY = 2000;

export interface ReplayPlan {
  /** Send every ball after this one. */
  after: number;
  /** Set when the fan has to start over from the current match instead of continuing. */
  resync: string | null;
}

interface History {
  previous: Ball[];
  current: Ball[];
  lastSeq: number;
  summaries?: InningsSummary[];
  reactions?: Map<number, EmojiCounts>;
}

type CommentaryLine = Extract<LiveMessage, { type: 'commentary' }>['lines'][number];
type Reactions = Extract<LiveMessage, { type: 'reactions' }>;

function add(counts: EmojiCounts, added: EmojiCounts): EmojiCounts {
  const sum = { ...counts };
  for (const [emoji, n] of Object.entries(added) as [Emoji, number][]) {
    sum[emoji] = (sum[emoji] ?? 0) + n;
  }
  return sum;
}

/**
 * A live match held in memory: the full scorecard, plus every ball of this fixture and the one
 * before it. Reads are served from here, so the database only sees one write per ball however many
 * fans are watching.
 */
export class LiveMatch {
  state: MatchState;
  summaries: InningsSummary[];
  /** What fans threw at the balls of this fixture. */
  readonly reactions: Map<number, EmojiCounts>;
  cheers: [number, number] = [0, 0];
  /** Changes whenever the match changes. Reactions wait for the next ball to be seen by newcomers. */
  revision = 0;

  /** Always contiguous, oldest first. */
  private log: Ball[] = [];
  private fixtureStartsAt: number;

  constructor(
    readonly id: string,
    fixture: Fixture,
    history: History,
  ) {
    this.log = [...history.previous, ...history.current];
    this.state = replay(fixture, history.current, history.lastSeq);
    this.fixtureStartsAt = history.current[0]?.seq ?? history.lastSeq + 1;
    this.summaries = history.summaries ?? [];
    this.reactions = history.reactions ?? new Map<number, EmojiCounts>();
  }

  get lastSeq(): number {
    return this.state.lastSeq;
  }

  /** Every ball of the current fixture, oldest first. */
  get balls(): Ball[] {
    return this.ballsAfter(this.fixtureStartsAt - 1) ?? [];
  }

  /** A ball of the current fixture. */
  ball(seq: number): Ball | undefined {
    if (seq < this.fixtureStartsAt || seq > this.lastSeq) return undefined;
    return this.log[seq - (this.log[0]?.seq ?? 0)];
  }

  startFixture(fixture: Fixture): void {
    const finished = this.fixtureStartsAt;
    this.log = this.log.filter((ball) => ball.seq >= finished);
    this.fixtureStartsAt = this.lastSeq + 1;
    this.state = startMatch(fixture, this.lastSeq);
    this.summaries = [];
    this.reactions.clear();
    this.cheers = [0, 0];
    this.revision++;
  }

  apply(ball: Ball): void {
    this.state = applyBall(this.state, ball);
    this.log.push(ball);
    this.revision++;
  }

  setCommentary(lines: CommentaryLine[]): void {
    for (const { seq, text, voice } of lines) {
      const index = seq - (this.log[0]?.seq ?? 0);
      const ball = this.log[index];
      if (!ball) continue;
      this.log[index] = voice
        ? { ...ball, voices: { ...ball.voices, [voice]: text } }
        : { ...ball, commentary: text, commentaryBy: 'ai' };
    }
    this.revision++;
  }

  setSummary(summary: InningsSummary): void {
    if (summary.fixture !== this.state.fixture.number) return;
    this.summaries = [...this.summaries.filter((s) => s.innings !== summary.innings), summary].sort(
      (a, b) => a.innings - b.innings,
    );
    this.revision++;
  }

  addReactions({ balls, cheers }: Reactions): void {
    for (const { seq, added } of balls) {
      if (this.ball(seq)) this.reactions.set(seq, add(this.reactions.get(seq) ?? {}, added));
    }
    this.cheers = [this.cheers[0] + cheers[0], this.cheers[1] + cheers[1]];
  }

  /** Balls after `seq`, or null when the oldest of them is no longer in memory. */
  ballsAfter(seq: number): Ball[] | null {
    if (seq >= this.lastSeq) return [];
    const oldest = this.log[0]?.seq;
    if (oldest === undefined || seq < oldest - 1) return null;
    return this.log.slice(seq - oldest + 1);
  }

  planReplay(since: number): ReplayPlan {
    // Until a new match has its first ball, there is only the one that has just ended to show.
    const first = this.balls[0] ?? this.log[0];
    const fresh = first ? first.seq - 1 : this.lastSeq;
    if (since > this.lastSeq) return { after: fresh, resync: 'That ball has not been bowled yet' };
    if (this.lastSeq - since > MAX_REPLAY) {
      return { after: fresh, resync: 'Too far behind, starting from the current match' };
    }
    return { after: since, resync: null };
  }
}
