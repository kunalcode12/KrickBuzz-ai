import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isObviousAbuse } from '../src/chat/blocklist';
import { Moderator } from '../src/chat/moderator';
import { startServer, waitFor, watch, type TestServer } from './support/server';

const PATH = '/api/matches/demo/chat';

describe('chat', () => {
  let server: TestServer;
  beforeEach(async () => {
    server = await startServer({
      judge: { isAbusive: async (text) => text.includes('subtle abuse') },
    });
  });
  afterEach(() => server.close());

  it('reaches everyone watching, and is there for people who join later', async () => {
    const [one, two] = await Promise.all([watch(server.address), watch(server.address)]);
    const { token, user } = await server.signUp('Meera');
    const { status, body } = await server.post(PATH, { text: '  What a shot!  ' }, token);
    expect(status).toBe(201);
    expect(body.message).toMatchObject({ name: 'Meera', text: 'What a shot!', userId: user.id });
    for (const fan of [one, two]) {
      const { message } = await waitFor(() => fan.ofType('chat')[0]);
      expect(message).toEqual(body.message);
      fan.close();
    }
    const history = await server.get(PATH);
    expect(history.body.messages).toEqual([body.message]);
  });

  it('blocks the sixth message within ten seconds, and only for that fan', async () => {
    const chatty = await server.signUp();
    const quiet = await server.signUp();
    for (let i = 1; i <= 5; i++) {
      expect((await server.post(PATH, { text: `Message ${i}` }, chatty.token)).status).toBe(201);
    }
    const sixth = await server.post(PATH, { text: 'One more' }, chatty.token);
    expect(sixth.status).toBe(429);
    expect(Number(sixth.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(Number(sixth.headers.get('retry-after'))).toBeLessThanOrEqual(10);
    expect((await server.post(PATH, { text: 'Hello' }, quiet.token)).status).toBe(201);
  });

  it('holds the limit when ten messages arrive at the same moment', async () => {
    const { token } = await server.signUp();
    const replies = await Promise.all(
      Array.from({ length: 10 }, (_, i) => server.post(PATH, { text: `Go team ${i}` }, token)),
    );
    expect(replies.filter((r) => r.status === 201)).toHaveLength(5);
    expect(replies.filter((r) => r.status === 429)).toHaveLength(5);
  });

  it('answers abuse with 422 and never stores or sends it', async () => {
    const fan = await watch(server.address);
    const { token } = await server.signUp();
    for (const text of ['you are an idiot', 'a very subtle abuse here']) {
      const { status, body } = await server.post(PATH, { text }, token);
      expect(status).toBe(422);
      expect(body.error.code).toBe('MESSAGE_BLOCKED');
    }
    expect((await server.get(PATH)).body.messages).toEqual([]);
    expect(fan.ofType('chat')).toEqual([]);
    fan.close();
  });

  it('refuses empty and very long messages', async () => {
    const { token } = await server.signUp();
    for (const body of [{ text: '   ' }, { text: 'x'.repeat(281) }, { text: 5 }, {}]) {
      expect((await server.post(PATH, body, token)).status).toBe(400);
    }
  });
});

describe('the blocklist', () => {
  it.each([
    'you are an idiot',
    'You IDIOTS',
    'I will kill you',
    'go kill yourself',
    'kys',
    'f.u.c.k this',
    'fuuuuck off',
    'f u c k you',
    'sh1t player',
    'you are so stupid',
    'u r trash',
    'tu chutiya hai',
    'CH*TIYA'.replace('*', 'u'),
    'saale kutte',
    'teri maa',
    'you should die',
    'hope you die',
    'you id10t',
    'तू चूतिया है',
  ])('stops "%s"', (text) => {
    expect(isObviousAbuse(text)).toBe(true);
  });

  it.each([
    'What a killer shot',
    'Kya chakka mara!',
    'He got smashed for 20 in that over',
    'That bowling was trash today',
    'We will destroy them in the chase',
    'Stupid run out, but great fielding',
    'He is murdering this attack',
    'Class batting from the skipper',
    'Death overs coming up',
    'Need 45 off 30, we got this 🔥🔥',
    'Kutta ground pe aa gaya haha',
    'Shot!!! Shoot that over the ropes',
    'Dead ball or not?',
    'assassin with the ball',
    'I would die for a seat at this ground',
    '4s and 6s all day',
    'क्या छक्का मारा!',
  ])('lets "%s" through', (text) => {
    expect(isObviousAbuse(text)).toBe(false);
  });
});

describe('the moderator', () => {
  it('asks the AI once for a message it has already seen', async () => {
    const isAbusive = vi.fn(async () => false);
    const moderator = new Moderator({ isAbusive });
    expect(await moderator.allows('SIX!!!')).toBe(true);
    expect(await moderator.allows('six!!!')).toBe(true);
    expect(isAbusive).toHaveBeenCalledTimes(1);
  });

  it('keeps the chat open when no AI answers, and asks again next time', async () => {
    const isAbusive = vi.fn(async () => null);
    const moderator = new Moderator({ isAbusive });
    expect(await moderator.allows('Good evening all')).toBe(true);
    expect(await moderator.allows('Good evening all')).toBe(true);
    expect(isAbusive).toHaveBeenCalledTimes(2);
    expect(await moderator.allows('you idiot')).toBe(false);
  });
});
