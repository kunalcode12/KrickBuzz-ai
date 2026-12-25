import { afterEach, beforeEach } from 'vitest';
import type { DatabaseHandle } from '../../src/db/client';
import { openTestDatabase } from './database';
import { startMiniRedis } from './mini-redis';
import { startServer, waitFor, type TestServer } from './server';

/** Set TEST_REDIS_URL to run these tests against a real Redis. */
export const realRedis = process.env.TEST_REDIS_URL;

export const inOrder = (seqs: number[]) =>
  seqs.every((seq, i) => i === 0 || seq === seqs[i - 1]! + 1);

/** Several API servers that share one database and one Redis, like instances on Render. */
export function useCluster() {
  let database: DatabaseHandle;
  let redis: Awaited<ReturnType<typeof startMiniRedis>>;
  const servers = new Set<TestServer>();

  beforeEach(async () => {
    database = await openTestDatabase();
    redis = await startMiniRedis();
  });
  afterEach(async () => {
    await Promise.all([...servers].map((server) => server.close()));
    servers.clear();
    await redis.close();
    await database.close();
  });

  return {
    get redis() {
      return redis;
    },

    async start(serverId: string, options: { redis?: boolean; intervalMs?: number } = {}) {
      const { redis: useRedis = true, intervalMs = 50 } = options;
      const server = await startServer({
        database,
        serverId,
        bowling: true,
        env: {
          BALL_INTERVAL_MS: String(intervalMs),
          ...(useRedis ? { REDIS_URL: realRedis ?? redis.url } : {}),
        },
      });
      servers.add(server);
      // Until Redis is connected a server counts and works on its own, which is not what we test.
      await waitFor(() => server.container.status().redis !== 'reconnecting');
      return server;
    },

    async stop(server: TestServer) {
      servers.delete(server);
      await server.close();
    },
  };
}
