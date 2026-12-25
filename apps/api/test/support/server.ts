import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { AuthResponse, Ball, ForcedOutcome, LiveMessage } from '@krikbuzz/shared';
import WebSocket from 'ws';
import { createApp } from '../../src/app';
import { loadConfig } from '../../src/config';
import { createContainer, type Overrides } from '../../src/container';
import { seededRng } from '../../src/simulator/rng';
import { openTestDatabase } from './database';

export const ADMIN = { email: 'admin@test.dev', password: 'admin-password' };

export interface TestServerOptions extends Overrides {
  env?: Record<string, string>;
  /** Leave this off to bowl every ball by hand, which keeps a test fully predictable. */
  bowling?: boolean;
}

export async function startServer({ env, bowling = false, ...overrides }: TestServerOptions = {}) {
  const config = loadConfig({
    NODE_ENV: 'test',
    ADMIN_EMAIL: ADMIN.email,
    ADMIN_PASSWORD: ADMIN.password,
    ...env,
  });
  const database = overrides.database ?? (await openTestDatabase());
  const container = await createContainer(config, { rng: seededRng(42), ...overrides, database });
  const server = createServer(createApp(container));
  container.hub.attach(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  if (bowling) container.runner.start();
  const address = `127.0.0.1:${(server.address() as AddressInfo).port}`;

  async function call(
    method: string,
    path: string,
    options: { token?: string; body?: unknown } = {},
  ) {
    const { token, body: sent } = options;
    const isFile = sent instanceof Blob;
    const response = await fetch(`http://${address}${path}`, {
      method,
      headers: {
        ...(sent === undefined || isFile ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: isFile || sent === undefined ? sent : JSON.stringify(sent),
    });
    // Tests know which body to expect, and an assertion fails clearly when they are wrong.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const body: any = await response.json().catch(() => null);
    return { status: response.status, headers: response.headers, body };
  }

  let people = 0;

  return {
    container,
    address,
    get: (path: string, token?: string) => call('GET', path, { token }),
    post: (path: string, body?: unknown, token?: string) => call('POST', path, { token, body }),
    put: (path: string, body?: unknown, token?: string) => call('PUT', path, { token, body }),
    remove: (path: string, token?: string) => call('DELETE', path, { token }),

    async signUp(name = 'Fan'): Promise<AuthResponse> {
      const email = `fan${++people}.${address.split(':')[1]}@test.dev`;
      const { body } = await call('POST', '/api/auth/signup', {
        body: { email, name, password: 'a good password' },
      });
      return body;
    },

    bowl: (count = 1, outcome?: ForcedOutcome): Promise<Ball[]> =>
      container.runner.bowlNow(count, outcome),

    /** Bowls until the given condition holds. */
    async bowlUntil(done: (ball: Ball) => boolean, outcome?: ForcedOutcome): Promise<Ball> {
      for (let i = 0; i < 1000; i++) {
        const [ball] = await container.runner.bowlNow(1, outcome);
        if (done(ball!)) return ball!;
      }
      throw new Error('That never happened');
    },

    async close() {
      server.closeAllConnections();
      server.close();
      await container.close();
      if (!overrides.database) await database.close();
    },
  };
}

export type TestServer = Awaited<ReturnType<typeof startServer>>;

export async function waitFor<T>(
  check: () => T | undefined | null | false,
  timeoutMs = 5_000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = check();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error(`Timed out waiting for: ${check.toString()}`);
}

/** A fan's WebSocket that remembers everything it was sent. */
export async function watch(address: string, since?: number | string, matchId = 'demo') {
  const query = since === undefined ? '' : `&since=${since}`;
  const socket = new WebSocket(`ws://${address}/ws?matchId=${matchId}${query}`);
  const messages: LiveMessage[] = [];
  socket.on('message', (data: Buffer) => messages.push(JSON.parse(data.toString()) as LiveMessage));
  await new Promise((resolve, reject) => {
    socket.on('open', resolve);
    socket.on('error', reject);
  });
  return {
    socket,
    messages,
    ofType: <T extends LiveMessage['type']>(type: T) =>
      messages.filter((m): m is Extract<LiveMessage, { type: T }> => m.type === type),
    get seqs() {
      return messages.flatMap((m) => (m.type === 'ball' ? [m.seq] : []));
    },
    close: () => socket.close(),
  };
}
