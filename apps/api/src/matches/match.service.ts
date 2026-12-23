import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import {
  nextOver,
  replay,
  scoreLine,
  type Ball,
  type Fixture,
  type FixtureTeam,
  type InningsSummary,
  type MatchSnapshot,
  type MatchState,
  type MatchSummary,
  type TeamSummary,
} from '@krikbuzz/shared';
import { notFound } from '../lib/errors';
import { LruCache } from '../lib/lru';
import { clubsFor } from '../simulator/schedule';
import type { LiveMatch } from './live-match';
import type { MatchStore, StoredFixture } from './match.store';

const compress = promisify(gzip);

const RECENT_RESULTS = 10;
const UPCOMING = 3;

export interface EncodedJson {
  etag: string;
  plain: Buffer;
  gzipped: Buffer;
}

const teamSummary = ({ code, name, city, colour }: FixtureTeam): TeamSummary => ({
  code,
  name,
  city,
  colour,
});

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
  };
}

/**
 * Serves match pages. The live match is always "demo". Finished ones stay available under their own
 * number, for example "demo-12".
 */
export class MatchService {
  private live: { revision: number; body: Promise<EncodedJson> } | null = null;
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

  async list(): Promise<MatchSummary[]> {
    const { id, state } = this.match;
    const { number } = state.fixture;
    if (this.results?.fixture !== number) {
      const list = this.recentResults();
      this.results = { fixture: number, list };
      list.catch(() => {
        this.results = null;
      });
    }
    const upcoming = Array.from({ length: UPCOMING }, (_, i) => this.upcoming(number + 1 + i));
    return [summaryOf(id, state), ...upcoming, ...(await this.results.list)];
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
    }));
  }

  private upcoming(number: number): MatchSummary {
    const [home, away] = clubsFor(number);
    const team = ({ code, name, city, colour }: typeof home) => ({ code, name, city, colour });
    return {
      id: `${this.match.id}-${number}`,
      status: 'upcoming',
      title: titleOf([home, away]),
      venue: home.ground,
      fixture: number,
      teams: [team(home), team(away)],
      scores: [null, null],
      result: null,
      lastSeq: 0,
      startedAt: null,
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
      const snapshot = this.build(match.id, match.state, match.balls, match.summaries);
      const etag = `"${match.state.lastSeq}-${match.revision}"`;
      this.live = { revision: match.revision, body: encode(snapshot, etag) };
    }
    return this.live.body;
  }

  private async archivedSnapshot(id: string, number: number): Promise<EncodedJson> {
    const { fixture, balls } = await this.loadArchived(number);
    const state = replay(fixture, balls);
    const summaries = await this.store.summaries(this.match.id, number);
    return encode(this.build(id, state, balls, summaries), `"archive-${number}"`);
  }

  private build(
    id: string,
    state: MatchState,
    balls: Ball[],
    summaries: InningsSummary[],
  ): MatchSnapshot {
    return {
      match: summaryOf(id, state),
      state,
      balls,
      summaries,
      nextOver: nextOver(state),
      viewers: this.isLive(id) ? this.viewers() : 0,
    };
  }

  private async loadArchived(number: number): Promise<{ fixture: Fixture; balls: Ball[] }> {
    const stored: StoredFixture | null = await this.store.fixture(this.match.id, number);
    if (!stored?.lastSeq) throw notFound('Match');
    const balls = await this.store.ballsBetween(this.match.id, stored.firstSeq, stored.lastSeq);
    if (balls.length === 0) throw notFound('Match');
    return { fixture: stored.fixture, balls };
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

async function encode(value: unknown, etag: string): Promise<EncodedJson> {
  const plain = Buffer.from(JSON.stringify(value));
  return { etag, plain, gzipped: await compress(plain, { level: 5 }) };
}
