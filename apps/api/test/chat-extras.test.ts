import type { ChatMessage } from '@krikbuzz/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { startFakeAi, type AiCall, type AiReply } from './support/fake-ai';
import { ADMIN, startServer, waitFor, watch, type TestServer } from './support/server';

const PATH = '/api/matches/demo/chat';
const GIF = {
  kind: 'gif',
  url: 'https://static.klipy.com/six.gif',
  width: 220,
  height: 124,
  alt: 'A huge six',
};

describe('replies, reactions and attachments', () => {
  let server: TestServer;
  beforeEach(async () => {
    server = await startServer({ judge: { isAbusive: async (text) => text.includes('subtle') } });
  });
  afterEach(() => server.close());

  const say = async (token: string, body: object): Promise<ChatMessage> => {
    const reply = await server.post(PATH, body, token);
    expect(reply.status).toBe(201);
    return reply.body.message;
  };

  it('quotes the message a fan replies to, live and in the history', async () => {
    const [meera, arjun] = [await server.signUp('Meera'), await server.signUp('Arjun')];
    const first = await say(meera.token, { text: 'That was plumb' });
    const reply = await say(arjun.token, { text: 'Missing leg!', replyTo: first.id });
    const quote = { id: first.id, name: 'Meera', text: 'That was plumb' };
    expect(reply.replyTo).toEqual(quote);
    const { messages } = (await server.get(PATH)).body;
    expect(messages[1]).toEqual(reply);

    // A deleted message leaves the reply standing, without the quote.
    expect((await server.remove(`${PATH}/${first.id}`, meera.token)).status).toBe(204);
    const [left] = (await server.get(PATH)).body.messages;
    expect(left).toMatchObject({ id: reply.id, text: 'Missing leg!' });
    expect(left.replyTo).toBeUndefined();
    const late = await server.post(PATH, { text: 'What?', replyTo: first.id }, arjun.token);
    expect(late.status).toBe(400);
  });

  it('counts one reaction per fan, and tells everybody the total', async () => {
    const [meera, arjun] = [await server.signUp('Meera'), await server.signUp('Arjun')];
    const { id } = await say(meera.token, { text: 'What a catch' });
    const fan = await watch(server.address);
    const react = (token: string, emoji: string | null) =>
      server.put(`${PATH}/${id}/reaction`, { emoji }, token);

    expect((await react(meera.token, '🔥')).body.reactions).toEqual({ '🔥': 1 });
    expect((await react(arjun.token, '🔥')).body.reactions).toEqual({ '🔥': 2 });
    expect((await react(arjun.token, '😮')).body.reactions).toEqual({ '🔥': 1, '😮': 1 });
    const news = await waitFor(() =>
      fan.ofType('chat-reactions').find(({ messages }) => messages[0]?.counts['😮']),
    );
    expect(news.messages).toEqual([{ id, counts: { '🔥': 1, '😮': 1 } }]);

    const [mine] = (await server.get(PATH, arjun.token)).body.messages;
    expect(mine).toMatchObject({ reactions: { '🔥': 1, '😮': 1 }, mine: '😮' });
    const [anybody] = (await server.get(PATH)).body.messages;
    expect(anybody.mine).toBeUndefined();

    expect((await react(arjun.token, null)).body.reactions).toEqual({ '🔥': 1 });
    expect((await react(arjun.token, '🍕')).status).toBe(400);
    expect((await react('', '🔥')).status).toBe(401);
    expect((await server.put(`${PATH}/999/reaction`, { emoji: '🔥' }, meera.token)).status).toBe(
      404,
    );
    fan.close();
  });

  it('takes stickers and GIFs from the library, with or without words', async () => {
    const { token } = await server.signUp();
    const sticker = await say(token, { attachment: { kind: 'sticker', name: 'howzat' } });
    expect(sticker).toMatchObject({ text: '', attachment: { kind: 'sticker', name: 'howzat' } });
    expect((await say(token, { text: 'Boom', attachment: GIF })).attachment).toEqual(GIF);
    const reply = await say(token, { text: 'Ha', replyTo: sticker.id });
    expect(reply.replyTo!.text).toBe('Sticker');
  });

  it('refuses pictures from anywhere else, and abuse hidden in a description', async () => {
    const { token } = await server.signUp();
    const urls = ['https://evil.example/x.gif', 'http://static.klipy.com/x.gif', 'javascript:1'];
    for (const url of urls) {
      const { status } = await server.post(PATH, { attachment: { ...GIF, url } }, token);
      expect(status).toBe(400);
    }
    const other = await server.signUp();
    const hidden = { attachment: { ...GIF, alt: 'a subtle insult' } };
    expect((await server.post(PATH, hidden, other.token)).status).toBe(422);
  });

  it('shares a ball with what the scorecard says about it, not with what the fan says', async () => {
    const [ball] = await server.bowl(1, 'six');
    const { token } = await server.signUp();
    const { attachment } = await say(token, {
      text: 'Look at that',
      attachment: { kind: 'ball', seq: ball!.seq, text: 'I made this up' },
    });
    expect(attachment).toEqual({
      kind: 'ball',
      seq: ball!.seq,
      over: '0.1',
      mark: { label: '6', kind: 'six' },
      text: ball!.commentary,
    });
    const unknown = { attachment: { kind: 'ball', seq: 999 } };
    expect((await server.post(PATH, unknown, token)).status).toBe(400);
  });

  it('lets fans delete their own messages only, and an admin any', async () => {
    const [meera, arjun] = [await server.signUp('Meera'), await server.signUp('Arjun')];
    const admin = await server.post('/api/auth/login', ADMIN);
    const one = await say(meera.token, { text: 'One' });
    const two = await say(meera.token, { text: 'Two' });
    const fan = await watch(server.address);
    expect((await server.remove(`${PATH}/${one.id}`, arjun.token)).status).toBe(403);
    expect((await server.remove(`${PATH}/${one.id}`)).status).toBe(401);
    expect((await server.remove(`${PATH}/${one.id}`, meera.token)).status).toBe(204);
    expect((await server.remove(`${PATH}/${two.id}`, admin.body.token)).status).toBe(204);
    expect((await server.remove(`${PATH}/${two.id}`, meera.token)).status).toBe(404);
    await waitFor(() => fan.ofType('chat-removed').length === 2);
    expect((await server.get(PATH)).body.messages).toEqual([]);
    fan.close();
  });
});

describe('reactions to balls', () => {
  it('reach everybody once a second, added up, and are there for newcomers', async () => {
    const server = await startServer();
    const [ball] = await server.bowl(1, 'six');
    const [one, two] = await Promise.all([watch(server.address), watch(server.address)]);
    const send = (fan: typeof one, message: object) => fan.socket.send(JSON.stringify(message));
    for (const fan of [one, two]) send(fan, { type: 'react', seq: ball!.seq, emoji: '🔥' });
    send(one, { type: 'cheer', side: 1 });
    // None of these count: an old ball, an unknown emoji, a third side, and no message at all.
    send(two, { type: 'react', seq: 999, emoji: '🔥' });
    send(two, { type: 'react', seq: ball!.seq, emoji: '🍕' });
    send(two, { type: 'cheer', side: 2 });
    two.socket.send('not json');

    const news = await waitFor(() => two.ofType('reactions')[0]);
    expect(news).toEqual({
      type: 'reactions',
      balls: [{ seq: ball!.seq, added: { '🔥': 2 } }],
      cheers: [0, 1],
    });
    await server.bowl(1, 'dot');
    const { body } = await server.get('/api/matches/demo');
    expect(body.reactions).toEqual({ [ball!.seq]: { '🔥': 2 } });
    expect(body.cheers).toEqual([0, 1]);
    one.close();
    two.close();
    await server.close();
  });

  it('listens to only so much from one fan', async () => {
    const server = await startServer();
    const fan = await watch(server.address);
    for (let i = 0; i < 100; i++) fan.socket.send(JSON.stringify({ type: 'cheer', side: 0 }));
    const { cheers } = await waitFor(() => fan.ofType('reactions')[0]);
    expect(cheers[0]).toBeGreaterThanOrEqual(12);
    expect(cheers[0]).toBeLessThan(20);
    fan.close();
    await server.close();
  });
});

describe('the third umpire', () => {
  let server: TestServer;
  let fake: Awaited<ReturnType<typeof startFakeAi>> | undefined;
  afterEach(async () => {
    await server.close();
    await fake?.close();
    fake = undefined;
  });

  async function start(reply?: (call: AiCall) => AiReply) {
    fake = reply && (await startFakeAi(reply));
    server = await startServer({
      models: fake?.models ?? [],
      judge: { isAbusive: async () => false },
    });
  }

  const factsIn = ({ body }: AiCall) => body.messages[1]!.content;

  /** Says something with "@ai" in it and waits for the umpire. */
  async function review(text: string, about?: string): Promise<ChatMessage> {
    const { token } = await server.signUp();
    const quoted = about && (await server.post(PATH, { text: about }, token)).body.message;
    const { body } = await server.post(PATH, { text, replyTo: quoted?.id }, token);
    const answered = async () => {
      const { messages } = (await server.get(PATH)).body as { messages: ChatMessage[] };
      const checked = quoted?.id ?? body.message.id;
      return messages.find((m) => m.userId === null && m.replyTo?.id === checked);
    };
    for (let i = 0; i < 200; i++) {
      const answer = await answered();
      if (answer) return answer;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw new Error('The umpire never answered');
  }

  it('checks the message a fan replied to against the record books', async () => {
    await start(() =>
      JSON.stringify({
        verdict: true,
        answer: 'Correct. The record books have Virat Kohli on 9336 IPL runs, the most of anybody.',
      }),
    );
    const answer = await review('@ai is that right?', 'Kohli has the most runs in the IPL');
    expect(answer).toMatchObject({ name: 'Third umpire', userId: null, verdict: 'true' });
    expect(answer.text).toContain('9336');
    expect(factsIn(fake!.calls[0]!)).toContain('Most runs in the IPL: Virat Kohli 9336');
    expect(factsIn(fake!.calls[0]!)).toContain('MESSAGE\nKohli has the most runs in the IPL');
  });

  it('wants a verdict on a claim, even if the model takes it for a question', async () => {
    const answer = 'India won the 2024 T20 World Cup final by 7 runs.';
    await start(() => JSON.stringify({ verdict: 'none', answer }));
    const claim = 'India won the 2024 T20 World Cup by 7 runs';
    expect(await review('@ai is that right?', claim)).toMatchObject({ verdict: 'unclear' });
    expect(factsIn(fake!.calls[0]!)).toContain('MESSAGE is a claim, so it needs a verdict.');
    expect(await review('@ai who won the 2024 T20 World Cup?')).toMatchObject({ text: answer });
  });

  it('checks a claim about the live match', async () => {
    await start(() =>
      JSON.stringify({ verdict: 'false', answer: 'Not quite. In this match it is 6/0.' }),
    );
    await server.bowl(1, 'six');
    const answer = await review('@umpire the score is 50/3');
    expect(answer).toMatchObject({ verdict: 'false', text: 'Not quite. In this match it is 6/0.' });
    expect(factsIn(fake!.calls[0]!)).toContain('In this match: ');
  });

  it('answers a question without a verdict', async () => {
    await start(() =>
      JSON.stringify({ verdict: 'none', answer: 'India won it, by 6 wickets, against Sri Lanka.' }),
    );
    const answer = await review('@ai who won the world cup in 2011?');
    expect(answer.verdict).toBeUndefined();
    expect(factsIn(fake!.calls[0]!)).toContain('2011: India beat Sri Lanka by 6 wickets');
  });

  it.each([
    ['a number from nowhere', { verdict: 'false', answer: 'No, he has 8123 runs.' }],
    ['a name from nowhere', { verdict: 'true', answer: 'Yes, more than Sobers and Richards.' }],
    ['a claim that no fact proves', { verdict: 'true', answer: 'Yes, that is right.' }],
    ['no JSON', 'I think that is right!'],
    ['a link', { verdict: 'true', answer: 'See https://example.com' }],
  ])('falls back to the books when the AI answers with %s', async (_, reply) => {
    await start(() => (typeof reply === 'string' ? reply : JSON.stringify(reply)));
    const answer = await review('@ai', 'Kohli has 12000 runs in the IPL');
    expect(answer.verdict).toBe('unclear');
    expect(answer.text).toContain('9336');
  });

  it('compares numbers itself, because a model may get that wrong', async () => {
    const replies = [
      { verdict: 'true', answer: 'Yes, Jasprit Bumrah has 187 wickets, more than 150.' },
      { verdict: 'true', answer: 'Yes, Jasprit Bumrah has 187 wickets.' },
    ];
    await start(() => JSON.stringify(replies.shift()));
    const right = await review('@ai', 'Bumrah has more than 150 IPL wickets');
    expect(right).toMatchObject({ verdict: 'true', text: expect.stringContaining('187') });
    const wrong = await review('@ai', 'Bumrah has more than 200 IPL wickets');
    expect(wrong.verdict).toBe('unclear');
  });

  it('works without any AI, and says when something is not in its books', async () => {
    await start();
    const captain = await review('@ai', 'Dhoni was the captain when India won in 2007');
    expect(captain.text).toMatch(/^The books say: 2007 T20 World Cup final: India beat Pakistan/);
    const kohli = await review('@ai', 'Kohli has scored 9 hundreds in the IPL');
    expect(kohli.text).toMatch(/^The books say: Virat Kohli's career in the IPL: .* 9 hundreds/);
    const other = await review('@ai pizza is better than biryani');
    expect(other).toMatchObject({ verdict: 'unclear' });
    expect(other.text).toContain('I can’t settle that one');
  });

  it('does not answer unless it is called, and only so often', async () => {
    await start(() => JSON.stringify({ verdict: 'unclear', answer: 'Too close to call.' }));
    const { token } = await server.signUp();
    await server.post(PATH, { text: 'my mail is fan@ai.example' }, token);
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(fake!.calls).toHaveLength(0);

    const { limiter } = server.container;
    for (let i = 0; i < 6; i++) await limiter.hit(`umpire:${(await me(token)).id}`, 6, 60_000);
    const tooOften = await server.post(PATH, { text: '@ai best batter ever?' }, token);
    expect(tooOften.status).toBe(429);
    expect(tooOften.body.error.message).toContain('short break');
  });

  const me = async (token: string) => (await server.get('/api/auth/me', token)).body.user;
});
