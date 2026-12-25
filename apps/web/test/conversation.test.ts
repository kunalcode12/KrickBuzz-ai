import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ask, loadConversation, useConversation } from '@/features/ask/conversation';

const encoder = new TextEncoder();
const event = (data: object) => `data: ${JSON.stringify(data)}\n\n`;

/** Answers the next request with these pieces, cut exactly where the test wants them cut. */
const serve = (pieces: string[], init?: ResponseInit) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(
          new ReadableStream({
            start(controller) {
              for (const piece of pieces) controller.enqueue(encoder.encode(piece));
              controller.close();
            },
          }),
          init,
        ),
    ),
  );

const done = {
  type: 'done',
  answer: 'Menon, with 56.',
  refused: false,
  card: null,
  answeredBy: 'some-model',
};

beforeEach(() => useConversation.setState({ turns: [], loaded: false, owner: null }));

describe('an answer that is streamed', () => {
  it('is put together correctly, wherever the network cuts it', async () => {
    const whole = [
      event({ type: 'step', label: 'Ranking the batters' }),
      event({ type: 'text', text: 'Menon, ' }),
      event({ type: 'text', text: 'with 56.' }),
      event(done),
    ].join('');
    for (const size of [1, 7, 1000]) {
      serve(whole.match(new RegExp(`[^]{1,${size}}`, 'g'))!);
      const turn = await ask('  Who is the top scorer? ');
      expect(turn).toMatchObject({
        question: 'Who is the top scorer?',
        answer: 'Menon, with 56.',
        steps: ['Ranking the batters'],
        status: 'done',
        answeredBy: 'some-model',
      });
    }
  });

  it('starts over when another model takes over in the middle of a sentence', async () => {
    serve([
      event({ type: 'text', text: 'The top sco' }),
      event({ type: 'restart' }),
      event({ type: 'text', text: 'Menon' }),
    ]);
    // The stream ends without a "done", so what is on screen is the second model's text only.
    expect(await ask('Who?')).toMatchObject({ answer: 'Menon', status: 'failed' });
  });

  it('says so when the connection is lost halfway, instead of thinking forever', async () => {
    serve([event({ type: 'text', text: 'Menon, wi' })]);
    const turn = await ask('Who?');
    expect(turn?.status).toBe('failed');
    expect(turn?.problem).toMatch(/connection was lost/);
  });

  it('explains the wait after too many questions', async () => {
    const body = { error: { code: 'RATE_LIMITED', message: 'Too many' } };
    serve([JSON.stringify(body)], { status: 429, headers: { 'retry-after': '12' } });
    expect((await ask('Who?'))?.problem).toBe("That's a lot of questions. Try again in 12 s.");
  });
});

it('takes one question at a time', async () => {
  serve([event(done)]);
  const [first, second] = await Promise.all([ask('One?'), ask('Two?')]);
  expect(first?.status).toBe('done');
  expect(second).toBeNull();
});

describe('earlier questions', () => {
  const saved = JSON.stringify({
    messages: [
      { id: 1, role: 'user', content: 'Old question' },
      { id: 2, role: 'assistant', content: 'Old answer' },
    ],
  });

  it('come before the ones asked in the meantime', async () => {
    useConversation.setState({ owner: 'fan' });
    serve([event(done)]);
    await ask('New question');
    serve([saved]);
    await loadConversation('fan');
    expect(useConversation.getState().turns.map((t) => [t.question, t.answer])).toEqual([
      ['Old question', 'Old answer'],
      ['New question', 'Menon, with 56.'],
    ]);
  });

  it('are thrown away if someone else has signed in before they arrive', async () => {
    useConversation.setState({ owner: 'somebody-else' });
    serve([saved]);
    await loadConversation('fan');
    expect(useConversation.getState().turns).toEqual([]);
  });
});
