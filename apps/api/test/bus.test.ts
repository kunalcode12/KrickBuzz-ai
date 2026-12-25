import { Redis, type RedisOptions } from 'ioredis';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { createLogger } from '../src/lib/logger';
import { RedisBus, redisOptions } from '../src/realtime/bus';
import { startMiniRedis } from './support/mini-redis';
import { waitFor } from './support/server';

const log = createLogger({ env: 'test', logLevel: 'silent' });

let redis: Awaited<ReturnType<typeof startMiniRedis>>;
const open: { bus: RedisBus; publisher: Redis }[] = [];

beforeEach(async () => {
  redis = await startMiniRedis();
});
afterEach(async () => {
  for (const { bus, publisher } of open.splice(0)) {
    await bus.close();
    publisher.disconnect();
  }
  await redis.close();
});

/** One server's connections to Redis: it publishes on one and listens on the other. */
function join(name: string, options: RedisOptions = {}) {
  const publisher = new Redis(redis.url, { ...redisOptions, ...options });
  publisher.on('error', () => undefined);
  const server = { publisher, bus: new RedisBus(redis.url, publisher, name, log) };
  open.push(server);
  return server;
}

const haveMet = (...servers: { bus: RedisBus }[]) =>
  waitFor(() => servers.every(({ bus }) => bus.peerCount === servers.length - 1));

it('greets the others even when the connection it publishes on opens last', async () => {
  const first = join('first');
  await waitFor(() => redis.publishCount() === 1);
  const second = join('second', { lazyConnect: true });
  await waitFor(() => redis.listenerCount('krikbuzz:live') === 2);
  // A greeting that is sent too early opens the connection by itself, but is lost.
  await second.publisher.connect().catch(() => undefined);
  await haveMet(first, second);
});

it('finds the others when Redis was away while the server started', async () => {
  redis.setAway(true);
  const early = join('early');
  let failures = 0;
  early.publisher.on('close', () => failures++);
  // After a second failed attempt ioredis rejects every command that is still waiting.
  await waitFor(() => failures >= 2);
  redis.setAway(false);
  await haveMet(early, join('late'));
});

it('meets the others again after an outage', async () => {
  const [first, second] = [join('first'), join('second')];
  await haveMet(first, second);
  const heard: unknown[] = [];
  second.bus.onMessage((message) => heard.push(message));
  redis.dropConnections();
  // Whatever is sent before the publisher has noticed gets lost.
  await waitFor(() => first.publisher.status !== 'ready');
  await waitFor(() => first.publisher.status === 'ready');
  await waitFor(() => redis.listenerCount('krikbuzz:live') === 2);
  first.bus.publish({ type: 'viewers', count: 1 });
  await waitFor(() => heard.length > 0);
  expect(heard).toEqual([{ type: 'viewers', count: 1 }]);
});
