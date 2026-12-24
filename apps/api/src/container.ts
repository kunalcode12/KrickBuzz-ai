import type { ServerStatus } from '@krikbuzz/shared';
import { Redis } from 'ioredis';
import { AbuseJudge } from './ai/abuse-judge';
import { AiGateway } from './ai/gateway';
import { modelsFrom, type ModelSpec } from './ai/models';
import { ModelQuota, QuotaStore } from './ai/quota';
import { AskService } from './ask/ask.service';
import { AuthService } from './auth/auth.service';
import { Tokens } from './auth/tokens';
import { ChatService } from './chat/chat.service';
import { Moderator, type Judge } from './chat/moderator';
import { ThirdUmpire } from './chat/third-umpire';
import { CommentaryWriter } from './commentary/commentary.writer';
import { SummaryWriter } from './commentary/summary.writer';
import type { Config } from './config';
import { openDatabase, type DatabaseHandle } from './db/client';
import { createLogger, type Logger } from './lib/logger';
import { MemoryRateLimiter, RedisRateLimiter } from './lib/rate-limit';
import { Crowd } from './matches/crowd';
import { LiveMatch } from './matches/live-match';
import { MatchFeed } from './matches/match.feed';
import { MatchService } from './matches/match.service';
import { MatchStore } from './matches/match.store';
import { LeaderboardService } from './predictions/leaderboard.service';
import { PredictionService } from './predictions/prediction.service';
import { ProfileService } from './profile/profile.service';
import { PushService } from './push/push.service';
import { LocalBus, RedisBus, redisOptions } from './realtime/bus';
import { Hub } from './realtime/hub';
import type { Rng } from './simulator/rng';
import { MatchRunner } from './simulator/runner';
import { createFixture } from './simulator/schedule';

const MATCH_ID = 'demo';

/** Replaced in tests. */
export interface Overrides {
  database?: DatabaseHandle;
  log?: Logger;
  rng?: Rng;
  serverId?: string;
  judge?: Judge;
  models?: ModelSpec[];
}

async function loadLiveMatch(store: MatchStore): Promise<LiveMatch> {
  const head = await store.head(MATCH_ID);
  const [current, previous] = await Promise.all([
    store.fixture(MATCH_ID, head.fixtureNumber),
    store.fixture(MATCH_ID, head.fixtureNumber - 1),
  ]);
  if (!current) throw new Error(`Fixture ${head.fixtureNumber} is missing`);
  const [currentBalls, previousBalls, summaries, reactions] = await Promise.all([
    store.ballsBetween(MATCH_ID, current.firstSeq, head.lastSeq),
    previous?.lastSeq ? store.ballsBetween(MATCH_ID, previous.firstSeq, previous.lastSeq) : [],
    store.summaries(MATCH_ID, head.fixtureNumber),
    store.reactions(MATCH_ID, current.firstSeq, head.lastSeq),
  ]);
  return new LiveMatch(MATCH_ID, current.fixture, {
    previous: previousBalls,
    current: currentBalls,
    lastSeq: head.lastSeq,
    summaries,
    reactions,
  });
}

/** Builds every part of the server and connects them. Nothing else creates its own dependencies. */
export async function createContainer(config: Config, overrides: Overrides = {}) {
  const log = overrides.log ?? createLogger(config);
  const rng = overrides.rng ?? Math.random;
  const serverId = overrides.serverId ?? config.serverId;
  const database = overrides.database ?? (await openDatabase(config, log));
  const { db } = database;

  const tokens = new Tokens(config.jwtSecret);
  const auth = new AuthService(db, tokens);
  if (config.admin) await auth.ensureAdmin(config.admin, log);

  const store = new MatchStore(db);
  await store.create(MATCH_ID, createFixture(MATCH_ID, 1, rng));
  const match = await loadLiveMatch(store);

  const redis = config.redisUrl ? new Redis(config.redisUrl, redisOptions) : null;
  redis?.on('error', (error) => log.warn({ err: error }, 'Redis error'));
  const bus = redis ? new RedisBus(config.redisUrl!, redis, serverId, log) : new LocalBus();
  const hub: Hub = new Hub({
    match,
    store,
    log,
    peerViewers: () => bus.peerViewers,
    onViewers: (count) => bus.shareViewers(count),
    onFanMessage: (message) => crowd.add(message),
  });
  const feed = new MatchFeed(match, store, hub, bus, log);
  const crowd = new Crowd(feed, store, log);
  const announce = feed.announce.bind(feed);

  const models = overrides.models ?? modelsFrom(config.ai);
  const quotas = models.map((spec) => new ModelQuota(spec));
  const quotaStore = new QuotaStore(db, quotas, log);
  await quotaStore.load();
  const ai = new AiGateway(quotas, log);

  const limiter = new MemoryRateLimiter();
  const sharedLimiter = redis ? new RedisRateLimiter(redis, log) : limiter;
  const matches = new MatchService(match, store, () => hub.viewers);
  const predictions = new PredictionService(db, announce, log);
  const leaderboard = new LeaderboardService(db);
  const moderator = new Moderator(overrides.judge ?? new AbuseJudge(config.ai.gemini, ai, log));
  const chat = new ChatService({
    db,
    match,
    auth,
    limiter: sharedLimiter,
    localLimiter: limiter,
    moderator,
    umpire: new ThirdUmpire(match, ai, log),
    announce,
    log,
  });
  const profiles = new ProfileService(db, auth);
  const ask = new AskService({ db, match, ai, limiter: sharedLimiter, log });
  const push = new PushService(db, config.push, log);

  const isAnyoneWatching = () => hub.viewers > 0;
  const commentary = new CommentaryWriter({
    ai,
    store,
    log,
    announce,
    isAnyoneWatching,
    favouriteVoice: () => hub.favouriteVoice,
  });
  const summaries = new SummaryWriter({ ai, store, log, announce, isAnyoneWatching });

  const runner = new MatchRunner({
    feed,
    store,
    log,
    rng,
    runnerId: serverId,
    intervalMs: config.ballIntervalMs,
    // Without Redis the database is the only way to hear about balls from another server.
    quietMs: redis ? config.ballIntervalMs * 1.6 : 0,
  });

  feed.onMessage(({ type }) => {
    if (type === 'over' || type === 'fixture') leaderboard.forget();
    if (type === 'chat' || type === 'chat-removed' || type === 'chat-reactions') chat.forget();
  });

  const inBackground = (work: Promise<void>, what: string) => {
    work.catch((error: unknown) => log.warn({ err: error }, `${what} failed`));
  };

  // Everything that follows from a ball. The ball itself has already reached the fans.
  runner.onBall(({ ball, innings, result, settledPredictions }) => {
    commentary.add(ball, innings);
    if (ball.wicket) inBackground(push.announceWicket(ball, innings), 'Wicket alert');
    if (settledPredictions > 0) inBackground(shareLeaderboards(ball.fixture), 'Leaderboard');
    if (innings.closed) {
      inBackground(summaries.write(MATCH_ID, ball.fixture, innings, result), 'Innings summary');
    }
  });

  async function shareLeaderboards(fixture: number): Promise<void> {
    for (const scope of ['match', 'all'] as const) {
      const { leaderboard: table } = await leaderboard.get(MATCH_ID, scope, fixture);
      announce({ type: 'leaderboard', scope, leaderboard: table.slice(0, 10) });
    }
  }

  /** For the admin page. */
  const status = (): ServerStatus => ({
    server: serverId,
    bowling: runner.isBowling,
    lastSeq: match.lastSeq,
    secondsSinceBall: Math.round(Math.min(feed.quietFor / 1000, process.uptime()) * 10) / 10,
    viewers: { here: hub.localViewers, everywhere: hub.viewers },
    redis: !redis ? 'off' : redis.status === 'ready' ? 'connected' : 'reconnecting',
    otherServers: bus.peerCount,
    memoryMb: Math.round(process.memoryUsage().rss / 1_000_000),
    upSeconds: Math.round(process.uptime()),
    ai: ai.status(),
  });

  async function close(): Promise<void> {
    await runner.stop();
    hub.close();
    await crowd.close();
    chat.close();
    predictions.close();
    commentary.close();
    await quotaStore.close();
    await bus.close();
    redis?.disconnect();
    if (!overrides.database) await database.close();
  }

  return {
    config,
    log,
    tokens,
    auth,
    limiter,
    match,
    matches,
    predictions,
    leaderboard,
    chat,
    profiles,
    ask,
    push,
    ai,
    hub,
    runner,
    status,
    close,
  };
}

export type Container = Awaited<ReturnType<typeof createContainer>>;
