import type { Ball } from '@krikbuzz/shared';
import { afterAll, beforeAll, expect, it } from 'vitest';
import WebSocket from 'ws';
import { startServer, waitFor, type TestServer } from './support/server';

/*
 * The required contract, one test per line, seen from outside. It also checks an API that is
 * already running, where it leaves a few accounts and chat messages behind:
 *
 *   CONTRACT_URL=https://your-api.onrender.com npm run contract -w @krikbuzz/api
 */
const deployed = process.env.CONTRACT_URL?.replace(/\/$/, '');
const BALL_EVERY_MS = deployed ? 2_500 : 150;

let server: TestServer | undefined;
let api = deployed ?? '';

beforeAll(async () => {
  if (!deployed) {
    server = await startServer({
      bowling: true,
      env: { BALL_INTERVAL_MS: String(BALL_EVERY_MS) },
    });
    api = `http://${server.address}`;
  }
  // A free Render instance that fell asleep needs about a minute to wake up.
  await fetch(`${api}/api/health`);
}, 120_000);
afterAll(() => server?.close());

async function call(method: string, path: string, body?: object, token?: string) {
  const response = await fetch(`${api}${path}`, {
    method,
    headers: {
      ...(body && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body && JSON.stringify(body),
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { status: response.status, body: (await response.json()) as any };
}

const newFan = () => ({
  name: 'Contract Test',
  email: `contract-${crypto.randomUUID()}@example.com`,
  password: 'a good password',
});
const signUp = async () => (await call('POST', '/api/auth/signup', newFan())).body.token as string;

const ballsSince = async (since: number) =>
  (await call('GET', `/api/matches/demo/balls?since=${since}`)).body.balls as Ball[];
const newestBall = async () => {
  const { matches } = (await call('GET', '/api/matches')).body;
  const { lastSeq } = matches.find((m: { id: string }) => m.id === 'demo');
  return (await ballsSince(lastSeq - 1))[0]!;
};

it('GET /api/health', async () => {
  expect(await call('GET', '/api/health')).toEqual({ status: 200, body: { status: 'ok' } });
});

it('POST /api/auth/signup and /api/auth/login', async () => {
  const fan = newFan();
  const signup = await call('POST', '/api/auth/signup', fan);
  expect(signup.status).toBe(201);
  const { email, password } = fan;
  const login = await call('POST', '/api/auth/login', { email, password });
  expect(login.status).toBe(200);

  const { id } = signup.body.user;
  const user = { id, email, name: fan.name, role: 'fan' };
  expect(signup.body).toEqual({ token: expect.any(String), user });
  expect(login.body).toEqual({ token: expect.any(String), user });

  expect((await call('POST', '/api/auth/signup', fan)).status).toBe(409);
  const wrong = { email, password: 'not the password' };
  expect((await call('POST', '/api/auth/login', wrong)).status).toBe(401);
});

it('GET /api/matches has the live demo match', async () => {
  const { status, body } = await call('GET', '/api/matches');
  expect(status).toBe(200);
  expect(body.matches).toContainEqual(expect.objectContaining({ id: 'demo', status: 'live' }));
});

it('GET /api/matches/:id/balls?since= returns every ball after seq', async () => {
  await expect.poll(async () => (await newestBall()).seq, { timeout: 30_000 }).toBeGreaterThan(6);
  const since = (await newestBall()).seq - 5;
  const balls = await ballsSince(since);
  expect(balls.length).toBeGreaterThanOrEqual(5);
  expect(balls.map((b) => b.seq)).toEqual(balls.map((_, i) => since + 1 + i));
});

it('WebSocket /ws replays every ball after seq, then goes on live', async () => {
  const { seq } = await newestBall();
  const since = seq - 4;
  const socket = new WebSocket(`${api.replace(/^http/, 'ws')}/ws?matchId=demo&since=${since}`);
  const balls: Ball[] = [];
  socket.on('message', (data: Buffer) => {
    const message = JSON.parse(data.toString()) as { type: string };
    if (message.type === 'ball') balls.push(message as Ball);
  });
  await waitFor(() => (balls.at(-1)?.seq ?? 0) >= seq + 3, 15_000);
  socket.close();
  expect(balls.map((b) => b.seq)).toEqual(balls.map((_, i) => since + 1 + i));
});

it('POST /api/matches/:id/predictions takes one pick per fan, before the over starts', async ({
  skip,
}) => {
  const token = await signUp();
  const path = '/api/matches/demo/predictions';
  const { innings, over } = await newestBall();
  const pick = { innings, over: over + 2, bucket: '6-10' };
  skip(pick.over > 19, 'The innings is nearly over. Run this again in a minute.');

  expect((await call('POST', path, pick)).status).toBe(401);
  expect((await call('POST', path, { ...pick, bucket: '7-9' }, token)).status).toBe(400);
  expect((await call('POST', path, { ...pick, over }, token)).status).toBe(409);
  expect((await call('POST', path, pick, token)).status).toBe(201);
  expect((await call('POST', path, { ...pick, bucket: '11+' }, token)).status).toBe(409);
});

it('GET /api/matches/:id/leaderboard', async () => {
  const { status, body } = await call('GET', '/api/matches/demo/leaderboard');
  expect(status).toBe(200);
  expect(body.leaderboard).toBeInstanceOf(Array);
});

it('POST /api/matches/:id/chat allows 5 messages in 10 seconds and blocks abuse', async () => {
  const token = await signUp();
  const say = (text: string, as?: string) =>
    call('POST', '/api/matches/demo/chat', { text }, as).then((r) => r.status);
  expect(await say('Hello')).toBe(401);
  expect(await say('You are a fucking idiot', token)).toBe(422);

  const statuses: number[] = [];
  for (let i = 1; i <= 6; i++) statuses.push(await say(`What a match, take ${i}`, token));
  expect(statuses.filter((s) => s === 201).length).toBeLessThanOrEqual(5);
  expect(statuses.at(-1)).toBe(429);
});

it('POST /api/matches/:id/ask answers from the match and refuses the rest', async () => {
  const token = await signUp();
  const ask = async (question: string, as?: string) =>
    call('POST', '/api/matches/demo/ask', { question }, as);
  expect((await ask('Who is the top scorer?')).status).toBe(401);

  const top = await ask('Who is the top scorer?', token);
  expect(top.status).toBe(200);
  expect(top.body.answer).toMatch(/\d/);
  const unknown = await ask('Who won the World Cup in 2011?', token);
  expect(unknown.body).toMatchObject({ refused: true, answer: expect.not.stringMatching(/\d/) });
});

it('POST /api/matches/:id/simulate is for admins only', async () => {
  const path = '/api/matches/demo/simulate';
  expect((await call('POST', path, {})).status).toBe(401);
  expect((await call('POST', path, {}, await signUp())).status).toBe(403);
});
