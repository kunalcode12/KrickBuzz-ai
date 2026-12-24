import {
  nextOver,
  replay,
  scoreLine,
  type Ball,
  type InningsSummary,
  type MatchSnapshot,
  type MatchState,
  type MatchSummary,
} from '@krikbuzz/shared';
import { teamSummary } from '../classics';
import { notFound } from '../lib/errors';
import { encode, type EncodedJson } from '../lib/encoded-json';
import { LruCache } from '../lib/lru';
import { classicFor } from '../simulator/schedule';
import type { LiveMatch } from './live-match';
import type { MatchStore, StoredFixture } from './match.store';

const RECENT_RESULTS = 10;
const UPCOMING = 3;

const titleOf = (teams: { name: string }[]) => teams.map((t) => t.name).join(' v ');

function summaryOf(id: string, state: MatchState): MatchSummary {
  const { fixture, innings, result, lastSeq } = state;
  const [first, second] = fixture.teams;
  return {
    id,
    status: result ? 'finished' : 'live',
    title: titleOf(fixture.teams),
    venue: fixture.venue,
    fixture: fixture.number,
    teams: [teamSummary(first), teamSummary(second)],
    scores: [scoreLine(innings[0]!), innings[1] ? scoreLine(innings[1]) : null],
    result: result?.text ?? null,
    lastSeq,
    startedAt: fixture.startedAt,
    ...(fixture.classic && { classic: fixture.classic }),
  };
}

/**
 * Serves match pages. The live match is always "demo". Finished ones stay available under their own
 * number, for example "demo-12".
 */
export class MatchService {
  private live: { revision: number; body: Promise<EncodedJson> } | null = null;
  private listed: { state: MatchState; body: Promise<EncodedJson> } | null = null;
  private results: { fixture: number; list: Promise<MatchSummary[]> } | null = null;
  private readonly archive = new LruCache<number, Promise<EncodedJson>>(20);

  constructor(
    readonly match: LiveMatch,
    private readonly store: MatchStore,
    private readonly viewers: () => number,
  ) {}

  isLive(id: string): boolean {
    return id === this.match.id;
  }

  private archivedNumber(id: string): number {
    const prefix = `${this.match.id}-`;
    const number = id.startsWith(prefix) ? Number(id.slice(prefix.length)) : NaN;
    if (!Number.isInteger(number) || number < 1 || number >= this.match.state.fixture.number) {
      throw notFound('Match');
    }
    return number;
  }

  /** Every visitor asks for this, so it is encoded once per ball, like the match itself. */
  list(): Promise<EncodedJson> {
    const { state } = this.match;
    if (this.listed?.state !== state) {
      const body = this.summaries(state).then((matches) => encode({ matches }));
      this.listed = { state, body };
      body.catch(() => {
        this.listed = null;
      });
    }
    return this.listed.body;
  }

  private async summaries(state: MatchState): Promise<MatchSummary[]> {
    const { number } = state.fixture;
    if (this.results?.fixture !== number) {
      const list = this.recentResults();
      this.results = { fixture: number, list };
      list.catch(() => {
        this.results = null;
      });
    }
    const upcoming = Array.from({ length: UPCOMING }, (_, i) => this.upcoming(number + 1 + i));
    return [summaryOf(this.match.id, state), ...upcoming, ...(await this.results.list)];
  }

  private async recentResults(): Promise<MatchSummary[]> {
    const finished = await this.store.finishedFixtures(this.match.id, RECENT_RESULTS);
    return finished.map(({ fixture, lastSeq, outcome }) => ({
      id: `${this.match.id}-${fixture.number}`,
      status: 'finished',
      title: titleOf(fixture.teams),
      venue: fixture.venue,
      fixture: fixture.number,
      teams: [teamSummary(fixture.teams[0]), teamSummary(fixture.teams[1])],
      scores: outcome!.scores,
      result: outcome!.result,
      lastSeq: lastSeq!,
      startedAt: fixture.startedAt,
      ...(fixture.classic && { classic: fixture.classic }),
    }));
  }

  private upcoming(number: number): MatchSummary {
    const { id, title, date, venue, teams } = classicFor(number);
    return {
      id: `${this.match.id}-${number}`,
      status: 'upcoming',
      title: titleOf(teams),
      venue,
      fixture: number,
      teams: [teamSummary(teams[0]), teamSummary(teams[1])],
      scores: [null, null],
      result: null,
      lastSeq: 0,
      startedAt: null,
      classic: { id, title, date, mode: 'again' },
    };
  }

  /** The full match, already encoded. A crowd arriving together costs one encode, not one each. */
  snapshot(id: string): Promise<EncodedJson> {
    if (this.isLive(id)) return this.liveSnapshot();
    const number = this.archivedNumber(id);
    const cached = this.archive.get(number);
    if (cached) return cached;
    const body = this.archivedSnapshot(id, number);
    this.archive.set(number, body);
    body.catch(() => this.archive.delete(number));
    return body;
  }

  private liveSnapshot(): Promise<EncodedJson> {
    const { match } = this;
    if (this.live?.revision !== match.revision) {
      const snapshot = this.build(match.id, match.state, match.balls, match.summaries, {
        reactions: Object.fromEntries(match.reactions),
        cheers: match.cheers,
      });
      this.live = { revision: match.revision, body: encode(snapshot) };
    }
    return this.live.body;
  }

  private async archivedSnapshot(id: string, number: number): Promise<EncodedJson> {
    const { fixture, firstSeq, balls } = await this.loadArchived(number);
    const state = replay(fixture, balls);
    const [summaries, reactions] = await Promise.all([
      this.store.summaries(this.match.id, number),
      this.store.reactions(this.match.id, firstSeq, state.lastSeq),
    ]);
    const crowd = { reactions: Object.fromEntries(reactions), cheers: [0, 0] as [number, number] };
    return encode(this.build(id, state, balls, summaries, crowd));
  }

  private build(
    id: string,
    state: MatchState,
    balls: Ball[],
    summaries: InningsSummary[],
    crowd: Pick<MatchSnapshot, 'reactions' | 'cheers'>,
  ): MatchSnapshot {
    return {
      match: summaryOf(id, state),
      state,
      balls,
      summaries,
      nextOver: nextOver(state),
      viewers: this.isLive(id) ? this.viewers() : 0,
      ...crowd,
    };
  }

  private async loadArchived(number: number) {
    const stored: StoredFixture | null = await this.store.fixture(this.match.id, number);
    if (!stored?.lastSeq) throw notFound('Match');
    const balls = await this.store.ballsBetween(this.match.id, stored.firstSeq, stored.lastSeq);
    if (balls.length === 0) throw notFound('Match');
    return { fixture: stored.fixture, firstSeq: stored.firstSeq, balls };
  }

  /** Every ball after `since`, by the same rules as a reconnecting WebSocket. */
  async ballsSince(id: string, since: number): Promise<Ball[]> {
    if (!this.isLive(id)) {
      const { balls } = await this.loadArchived(this.archivedNumber(id));
      return balls.filter((ball) => ball.seq > since);
    }
    const { after } = this.match.planReplay(since);
    return (
      this.match.ballsAfter(after) ??
      (await this.store.ballsBetween(id, after + 1, this.match.lastSeq))
    );
  }
}
