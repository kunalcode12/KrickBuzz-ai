import { describe, expect, it } from 'vitest';
import { inOrder, realRedis, useCluster } from './support/cluster';
import { waitFor, watch } from './support/server';

/* These share one Redis when TEST_REDIS_URL is set, so they stay in one file and take turns. */
const cluster = useCluster();

describe('two servers', () => {
  it('bowl one match together, and fans on both see every ball', async () => {
    const one = await cluster.start('one');
    const two = await cluster.start('two');
    const fans = await Promise.all([one, two, two].map((server) => watch(server.address, 0)));
    await waitFor(() => fans.every((fan) => fan.seqs.length >= 40), 10_000);
    for (const fan of fans) {
      expect(fan.seqs[0]).toBe(1);
      expect(inOrder(fan.seqs)).toBe(true);
      fan.close();
    }
    expect([one, two].filter((s) => s.container.runner.isBowling)).toHaveLength(1);
    for (const { container } of [one, two]) {
      expect(container.status()).toMatchObject({ redis: 'connected', otherServers: 1 });
    }
  });

  it('deliver a chat message sent on one server to fans on the other', async () => {
    const one = await cluster.start('one');
    const two = await cluster.start('two');
    const fan = await watch(two.address);
    const { token } = await one.signUp('Ravi');
    // The servers have to know about each other before they start sharing.
    await waitFor(() => fan.ofType('ball').length > 2);
    const chat = '/api/matches/demo/chat';
    expect((await two.get(chat)).body.messages).toEqual([]);
    await one.post(chat, { text: 'Hello from server one' }, token);
    const { message } = await waitFor(() => fan.ofType('chat')[0]);
    expect(message.text).toBe('Hello from server one');
    // Whoever opens the chat there now must not get the empty page from a moment ago.
    expect((await two.get(chat)).body.messages).toEqual([message]);

    await one.put(`${chat}/${message.id}/reaction`, { emoji: '👏' }, token);
    await waitFor(() => fan.ofType('chat-reactions')[0]);
    expect((await two.get(chat)).body.messages[0].reactions).toEqual({ '👏': 1 });
    fan.close();
  });

  it('share the chat limit', async () => {
    const one = await cluster.start('one');
    const two = await cluster.start('two');
    const { token } = await one.signUp();
    const statuses: number[] = [];
    for (let i = 0; i < 8; i++) {
      const server = i % 2 === 0 ? one : two;
      const { status } = await server.post('/api/matches/demo/chat', { text: `Hi ${i}` }, token);
      statuses.push(status);
    }
    expect(statuses).toEqual([201, 201, 201, 201, 201, 429, 429, 429]);
  });

  it('give a server that has just started the balls it could not hear', async () => {
    const one = await cluster.start('one', { intervalMs: 60_000 });
    await waitFor(() => one.container.match.lastSeq === 1);
    const newcomer = await cluster.start('newcomer', { intervalMs: 60_000 });
    const unheard = await cluster.start('unheard', { intervalMs: 60_000, redis: false });
    await unheard.bowl(1);
    await waitFor(() => newcomer.container.match.lastSeq === 2, 2_000);
  });

  it('let an admin bowl from either server', async () => {
    const one = await cluster.start('one', { intervalMs: 60_000 });
    const two = await cluster.start('two', { intervalMs: 60_000 });
    await waitFor(() => one.container.match.lastSeq === 1);
    const other = one.container.runner.isBowling ? two : one;
    const [ball] = await other.bowl(1, 'six');
    expect(ball).toMatchObject({ seq: 2, runs: 6 });
    expect(other.container.runner.isBowling).toBe(true);
  });
});

it.skipIf(realRedis)('publishes nothing but a hello while a server is alone', async () => {
  const only = await cluster.start('only', { intervalMs: 20 });
  await waitFor(() => only.container.match.lastSeq > 30);
  expect(cluster.redis.publishCount()).toBeLessThanOrEqual(1);
});

describe('when something goes away', () => {
  it('another server takes over when the bowling one stops', async () => {
    const one = await cluster.start('one');
    const two = await cluster.start('two');
    await waitFor(() => two.container.match.lastSeq > 5);
    const [bowler, follower] = one.container.runner.isBowling ? [one, two] : [two, one];
    const fan = await watch(follower.address, 0);

    await cluster.stop(bowler);
    const { lastSeq } = follower.container.match;
    await waitFor(() => (fan.seqs.at(-1) ?? 0) > lastSeq + 5, 10_000);
    expect(follower.container.runner.isBowling).toBe(true);
    expect(inOrder(fan.seqs)).toBe(true);
    fan.close();
  });

  it('a second server follows through the database when there is no Redis', async () => {
    const one = await cluster.start('one', { redis: false });
    await waitFor(() => one.container.match.lastSeq > 2);
    const two = await cluster.start('two', { redis: false });
    const fan = await watch(two.address, 0);
    await waitFor(() => fan.seqs.length >= 30, 10_000);
    expect(two.container.runner.isBowling).toBe(false);
    expect(fan.seqs[0]).toBe(1);
    expect(inOrder(fan.seqs)).toBe(true);
    fan.close();
  });

  it.skipIf(realRedis)('the match goes on through a Redis outage', async () => {
    await cluster.start('one');
    const two = await cluster.start('two');
    const fan = await watch(two.address, 0);
    await waitFor(() => fan.seqs.length > 5);
    await cluster.redis.close();
    const { length } = fan.seqs;
    await waitFor(() => fan.seqs.length > length + 30, 10_000);
    expect(inOrder(fan.seqs)).toBe(true);
    fan.close();
  });
});
