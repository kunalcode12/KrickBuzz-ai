import {
  applyBall,
  replay,
  startMatch,
  type Ball,
  type Fixture,
  type InningsSummary,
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

/**
 * The live match held in memory: the full scorecard, plus every ball of this fixture and the one
 * before it. Reads are served from here, so the database only sees one write per ball however many
 * fans are watching.
 */
export class LiveMatch {
  state: MatchState;
  summaries: InningsSummary[] = [];
  /** Changes whenever anything a fan can see changes. */
  revision = 0;

  /** Always contiguous, oldest first. */
  private log: Ball[] = [];
  private fixtureStartsAt: number;

  constructor(
    readonly id: string,
    fixture: Fixture,
    history: { previous: Ball[]; current: Ball[]; lastSeq: number },
  ) {
    this.log = [...history.previous, ...history.current];
    this.state = replay(fixture, history.current, history.lastSeq);
    this.fixtureStartsAt = history.current[0]?.seq ?? history.lastSeq + 1;
  }

  get lastSeq(): number {
    return this.state.lastSeq;
  }

  /** Every ball of the current fixture, oldest first. */
  get balls(): Ball[] {
    return this.ballsAfter(this.fixtureStartsAt - 1) ?? [];
  }

  startFixture(fixture: Fixture): void {
    const finished = this.fixtureStartsAt;
    this.log = this.log.filter((ball) => ball.seq >= finished);
    this.fixtureStartsAt = this.lastSeq + 1;
    this.state = startMatch(fixture, this.lastSeq);
    this.summaries = [];
    this.revision++;
  }

  apply(ball: Ball): void {
    this.state = applyBall(this.state, ball);
    this.log.push(ball);
    this.revision++;
  }

  setCommentary(lines: { seq: number; text: string }[]): void {
    for (const { seq, text } of lines) {
      const index = seq - (this.log[0]?.seq ?? 0);
      const ball = this.log[index];
      if (ball) this.log[index] = { ...ball, commentary: text, commentaryBy: 'ai' };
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

  /** Balls after `seq`, or null when the oldest of them is no longer in memory. */
  ballsAfter(seq: number): Ball[] | null {
    if (seq >= this.lastSeq) return [];
    const oldest = this.log[0]?.seq;
    if (oldest === undefined || seq < oldest - 1) return null;
    return this.log.slice(seq - oldest + 1);
  }

  planReplay(since: number): ReplayPlan {
    const fresh = this.fixtureStartsAt - 1;
    if (since > this.lastSeq) return { after: fresh, resync: 'That ball has not been bowled yet' };
    if (this.lastSeq - since > MAX_REPLAY) {
      return { after: fresh, resync: 'Too far behind, starting from the current match' };
    }
    return { after: since, resync: null };
  }
}
