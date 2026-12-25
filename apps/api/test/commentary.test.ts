import type { Ball } from '@krikbuzz/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { isFaithful } from '../src/commentary/line-check';
import { inningsFacts, plainSummary, problemWithSummary } from '../src/commentary/summary.writer';
import { inventedNumbers, numbersIn } from '../src/ai/grounding';
import { startFakeAi, type AiCall, type AiReply } from './support/fake-ai';
import { CHASE, FOUR_OVERS, play } from './support/script';
import { startServer, waitFor, watch, type TestServer } from './support/server';

describe('finding numbers', () => {
  it.each([
    ['145/6 in 18.2 overs', [145, 6, 18.2]],
    ['fifty off thirty-four', [34, 50]],
    ['the 4th wicket', [4]],
    ['a hundred', [100]],
    ['that one kept low', []],
    ['the first ball of the second innings', []],
    ['रोहन ने २० रन बनाए', [20]],
  ])('%s', (text, expected) => {
    expect(numbersIn(text).sort((a, b) => a - b)).toEqual([...expected].sort((a, b) => a - b));
  });

  it('allows rounding but not changing', () => {
    expect(inventedNumbers('strikes at 163', ['strike rate 163.16'])).toEqual([]);
    expect(inventedNumbers('strikes at 163.2', ['strike rate 163.16'])).toEqual([]);
    expect(inventedNumbers('strikes at 164', ['strike rate 163.16'])).toEqual([164]);
  });
});

describe('checking a line of commentary', () => {
  const { state, balls } = play(FOUR_OVERS);
  const innings = state.innings[0]!;
  const at = (label: string) => balls.find((b) => `${b.over}.${b.ball}` === label)!;
  const check = (label: string, line: string) => isFaithful(line, at(label), innings);

  it('accepts lines that stick to the ball', () => {
    expect(check('0.1', 'Menon leans into a full one and drives it through cover for four!')).toBe(
      true,
    );
    expect(check('1.2', 'Varkey goes big, that is six over cover off Vyas.')).toBe(true);
    expect(check('1.1', 'Bowled him! Vyas goes full and Pillai misses it completely.')).toBe(true);
    expect(check('2.3', 'Khangarot keeps it on the stumps and Varkey can only defend.')).toBe(true);
    expect(check('0.1', 'Short and wide from Khangarot, and Menon puts it away for four.')).toBe(
      true,
    );
    expect(check('0.3', 'Worked away by Menon for a single.')).toBe(true);
    expect(check('3.1', 'Gehlot strays down leg, and that is a wide.')).toBe(true);
    expect(check('3.2', 'Gehlot oversteps! No-ball, and a free hit to come.')).toBe(true);
  });

  it.each([
    ['0.1', 'a different result', 'Menon launches it for six!'],
    ['0.2', 'a boundary that was not', 'Driven hard, and that is a boundary.'],
    ['0.2', 'a wicket that did not fall', 'Menon is dismissed, what a moment.'],
    ['0.2', 'a run that was not scored', 'Menon nudges it away for a single.'],
    ['0.3', 'a dot that was a run', 'Menon pushes it back for a dot.'],
    ['0.2', 'a wide that was not one', 'Khangarot sends down a short wide, left alone.'],
    ['0.2', 'a no-ball that was not one', 'That is a no-ball from Khangarot.'],
    ['0.3', 'an edge that was not one', 'Edged by Menon, and they scamper through.'],
    ['1.1', 'another way of getting out', 'Vyas strikes! Pillai is caught at cover.'],
    ['0.1', 'a number we do not have', 'Menon drives for four, his 27th boundary of the season.'],
    ['0.1', 'somebody who was not involved', 'Menon drives past Rathore for four.'],
    ['0.1', 'things nobody told it', 'The crowd is on its feet as Menon drives for four.'],
    ['0.1', 'bowling speed', 'Khangarot at 142 kph, and Menon drives for four.'],
    ['0.2', 'a wicket in Hinglish', 'Menon gaya kaam se, seedha pavilion!'],
    ['0.2', 'a six in Hinglish', 'Arreee Menon ka chhakka!'],
    ['0.1', 'markup', '<b>Four!</b> Menon drives through cover.'],
    ['0.1', 'an empty line', ''],
  ])('ball %s: refuses %s', (label, _, line) => {
    expect(check(label, line)).toBe(false);
  });
});

describe('innings summaries', () => {
  const first = play(CHASE).state.innings[0]!;
  const summary = plainSummary(1, first, null);
  const check = (change: Partial<typeof summary>) =>
    problemWithSummary({ ...summary, ...change }, inningsFacts(first, null), first);

  it('has three highlights and only true numbers without any AI', () => {
    expect(summary).toMatchObject({
      headline: 'Kochi Krakens set a target of 34',
      highlights: [
        'Rohan Varkey top scored with 20 off 16 balls.',
        'Lakshya Saini finished with 6/0 from 1 over.',
        'Aarav Menon and Rohan Varkey put on 27, the biggest stand of the innings.',
      ],
      writtenBy: 'auto',
    });
    expect(check({})).toBeNull();
  });

  it('names both top scorers when they are level, and nobody when there was nothing to score', () => {
    const highlight = (balls: string) =>
      plainSummary(1, play([['Samar Khangarot', balls]]).state.innings[0]!, null).highlights[0];
    expect(highlight('4 W 4 .')).toBe('Aarav Menon and Rohan Varkey top scored with 4 each.');
    expect(highlight('6 . .')).toBe('Aarav Menon top scored with 6 off 3 balls.');
    expect(highlight('W W W')).toBe('Nobody scored a run with the bat.');
  });

  it('accepts an AI summary that sticks to the facts', () => {
    const headline = 'Varkey Leads the Way for Kochi';
    const body =
      'Rohan Varkey hit 20, and his 27 with Aarav Menon was the best stand. Jaipur need 34.';
    expect(check({ headline, body })).toBeNull();
    expect(check({ body: 'Rohan Varkey hit 20. That leaves Jaipur 34 to chase.' })).toBeNull();
  });

  it.each([
    ['a total that is nowhere', { headline: 'Kochi race to 187' }],
    ['the runs of somebody else', { body: 'It was a slow start. Aarav Menon top scored with 20.' }],
    ['a player who was not there', { body: 'It belonged to Rohan Varkey and Virat Kohli.' }],
    ['a chase in the first innings', { body: 'Rohan Varkey hit 20 and anchored the chase.' }],
    ['a fifty nobody made', { body: 'Rohan Varkey raced to a fifty.' }],
  ])('refuses an AI summary with %s', (_, change) => {
    expect(check(change)).not.toBeNull();
  });

  it('lets an AI summary call 54 a fifty', () => {
    const innings = play([
      ['Samar Khangarot', '6 6 6 6 6 6'],
      ['Tanmay Vyas', '. . . . . .'],
      ['Samar Khangarot', '6 6 6'],
    ]).state.innings[0]!;
    const text = { ...plainSummary(1, innings, null), body: 'Aarav Menon raced to a fifty.' };
    expect(problemWithSummary(text, inningsFacts(innings, null), innings)).toBeNull();
  });
});

describe('beside the live match', () => {
  let server: TestServer;
  let fake: Awaited<ReturnType<typeof startFakeAi>>;
  afterEach(async () => {
    await server.close();
    await fake.close();
  });

  async function start(reply: (call: AiCall) => AiReply) {
    fake = await startFakeAi(reply);
    server = await startServer({ models: fake.models });
  }

  /** The balls a model was asked about. */
  const ballsIn = ({ body }: AiCall) =>
    body.messages[1]!.content.split('\n').map((line) => JSON.parse(line) as { seq: number });
  const isCommentary = ({ body }: AiCall) => body.messages[0]!.content.includes('ball-by-ball');

  it('replaces the instant line with the AI line, for everyone and in the database', async () => {
    await start((call) =>
      isCommentary(call)
        ? ballsIn(call)
            .map(({ seq }) => JSON.stringify({ seq, line: 'Tidy bowling, played with care.' }))
            .join('\n')
        : 'no',
    );
    const fan = await watch(server.address);
    await server.bowl(6);
    await waitFor(() => fan.ofType('commentary').flatMap((m) => m.lines).length >= 3);
    const { body } = await server.get('/api/matches/demo/balls?since=0');
    const written = (body.balls as Ball[]).filter((b) => b.commentaryBy === 'ai');
    expect(written.length).toBeGreaterThanOrEqual(3);
    expect(written[0]!.commentary).toBe('Tidy bowling, played with care.');
    fan.close();
  });

  it('tells the ball a second time in the voice most fans have chosen', async () => {
    await start((call) =>
      isCommentary(call)
        ? ballsIn(call)
            .map(({ seq }) =>
              JSON.stringify({ seq, line: 'Tidy bowling.', fan: 'Arreee, kya baat hai!' }),
            )
            .join('\n')
        : 'no',
    );
    const fan = await watch(server.address);
    fan.socket.send(JSON.stringify({ type: 'voice', voice: 'toofan' }));
    await waitFor(() => server.container.hub.favouriteVoice === 'toofan');
    await server.bowl(6);
    const inCharacter = await waitFor(() => {
      const lines = fan.ofType('commentary').flatMap((m) => m.lines);
      return lines.find((line) => line.voice === 'toofan');
    });
    expect(inCharacter.text).toBe('Arreee, kya baat hai!');
    expect(fake.calls.find(isCommentary)!.body.messages[0]!.content).toContain('Toofan Bhai');

    const { body } = await server.get('/api/matches/demo/balls?since=0');
    const ball = (body.balls as Ball[]).find((b) => b.seq === inCharacter.seq)!;
    expect(ball).toMatchObject({
      commentary: 'Tidy bowling.',
      voices: { toofan: 'Arreee, kya baat hai!' },
    });
    fan.close();
  });

  it('keeps the instant line when the AI makes something up', async () => {
    await start((call) =>
      isCommentary(call)
        ? ballsIn(call)
            .map(({ seq }) =>
              JSON.stringify({ seq, line: 'His 77th run of the day, the crowd roars!' }),
            )
            .join('\n')
        : 'no',
    );
    const fan = await watch(server.address);
    await server.bowl(6);
    await waitFor(() => fake.calls.length >= 1);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(fan.ofType('commentary')).toEqual([]);
    for (const ball of fan.ofType('ball')) expect(ball.commentary).not.toContain('77');
    fan.close();
  });

  it('never holds up the live feed, even when every model hangs', async () => {
    await start(() => ({ silence: true }));
    const fan = await watch(server.address);
    const startedAt = performance.now();
    await server.bowl(30);
    await waitFor(() => fan.seqs.length === 30);
    expect(performance.now() - startedAt).toBeLessThan(2_000);
    fan.close();
  });

  it('spends nothing while nobody is watching', async () => {
    await start(() => 'no');
    await server.bowl(20);
    expect(fake.calls).toHaveLength(0);
  });

  it('publishes a summary with three highlights when an innings ends, then an AI one', async () => {
    const reply = {
      headline: 'A quick collapse',
      body: 'It was over almost as soon as it began. The bowlers never let go.',
      highlights: ['Wickets fell in a heap.', 'Nobody settled.', 'The bowlers ran through it.'],
    };
    await start((call) => (isCommentary(call) ? 'no' : JSON.stringify(reply)));
    const fan = await watch(server.address);
    await server.bowlUntil(() => server.container.match.state.innings.length === 2, 'wicket');
    const [plain, ai] = await waitFor(() => {
      const summaries = fan.ofType('summary');
      return summaries.length === 2 && summaries;
    });
    expect(plain!.summary.highlights).toHaveLength(3);
    expect(plain!.summary.writtenBy).toBe('auto');
    expect(ai!.summary).toMatchObject({ ...reply, writtenBy: 'ai', innings: 1, fixture: 1 });
    const { body } = await server.get('/api/matches/demo');
    expect(body.summaries).toHaveLength(1);
    expect(body.summaries[0].headline).toBe('A quick collapse');
    fan.close();
  });

  it('gives a model that slips up a second try', async () => {
    const good = {
      headline: 'All over in a hurry',
      body: 'It was over almost as soon as it began. The bowlers never let go.',
      highlights: ['Wickets fell in a heap.', 'Nobody settled.', 'The bowlers ran through it.'],
    };
    let tries = 0;
    await start((call) => {
      if (isCommentary(call)) return 'no';
      return JSON.stringify(++tries === 1 ? { ...good, headline: 'All out for 412' } : good);
    });
    const fan = await watch(server.address);
    await server.bowlUntil(() => server.container.match.state.innings.length === 2, 'wicket');
    await waitFor(() => fan.ofType('summary').length === 2);
    expect(fan.ofType('summary')[1]!.summary).toMatchObject({ ...good, writtenBy: 'ai' });
    expect(tries).toBe(2);
    fan.close();
  });

  it('keeps the plain summary when the AI version contains a made-up number', async () => {
    const reply = {
      headline: 'A record',
      body: 'They lost everything for the 412th time this year, they say.',
      highlights: ['First point here.', 'Second point here.', 'Third point here.'],
    };
    await start((call) => (isCommentary(call) ? 'no' : JSON.stringify(reply)));
    const fan = await watch(server.address);
    await server.bowlUntil(() => server.container.match.state.innings.length === 2, 'wicket');
    await waitFor(() => fake.calls.some((call) => !isCommentary(call)));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(fan.ofType('summary').map((m) => m.summary.writtenBy)).toEqual(['auto']);
    fan.close();
  });
});
