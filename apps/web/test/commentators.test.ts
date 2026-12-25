import { SUBSTITUTE, type Delivery, type WicketKind } from '@krikbuzz/shared';
import { describe, expect, it } from 'vitest';
import { eventOf, moodFor, newestMilestone, type BallEvent } from '@/features/commentators/event';
import { lineFor, tell, type Lines } from '@/features/commentators/lines';
import { lines as babu } from '@/features/commentators/lines/babu';
import { lines as dadi } from '@/features/commentators/lines/dadi';
import { lines as professor } from '@/features/commentators/lines/professor';
import { lines as stumpy } from '@/features/commentators/lines/stumpy';
import { lines as toofan } from '@/features/commentators/lines/toofan';
import { toldBy } from '@/features/commentary/words';
import { Game } from './support/game';

const EVERYBODY: [string, Lines][] = Object.entries({ babu, dadi, professor, stumpy, toofan });

const nothing = { length: 'Full', line: 'outside off', shot: 'driven', region: 'cover' };

/** One ball of every kind there is, bowled to a batter who has some runs already. */
function everyKind() {
  const game = new Game();
  const bowl = (change: Partial<Delivery>) => {
    const ball = game.bowl(change);
    return { ball, milestone: newestMilestone(ball, game.state.innings[0]!) };
  };
  const out = (kind: WicketKind, more: Partial<Delivery['wicket']> = {}, region = 'cover') =>
    bowl({
      wicket: { kind, player: game.state.innings[0]!.striker!, ...more },
      detail: { ...nothing, region },
    });
  const balls = [
    ...[0, 1, 2, 3, 4, 6].map((batRuns) => bowl({ batRuns })),
    bowl({ detail: { ...nothing, shot: 'swung at and missed' } }),
    bowl({ extras: 1, extraType: 'wide' }),
    bowl({ extras: 1, extraType: 'noball' }),
    bowl({ extras: 1, extraType: 'legbye' }),
    out('bowled'),
    out('caught', { fielder: 'Bhopal Player3' }),
    out('caught', { fielder: SUBSTITUTE }),
    out('caught', { fielder: 'Bhopal Player5' }, 'behind the stumps'),
    out('lbw'),
    out('stumped', { fielder: 'Bhopal Player5' }),
    out('run out'),
    out('hit wicket'),
  ];
  // Whoever comes in now gets sixes until there is a hundred.
  const scorer = game.state.innings[0]!.striker;
  for (let i = 0; i < 60 && !game.state.innings[0]!.closed; i++) {
    const isOn = game.state.innings[0]!.striker === scorer;
    balls.push(bowl({ batRuns: isOn ? 6 : 1 }));
  }
  return balls;
}

describe.each(EVERYBODY)('%s', (_, lines) => {
  it('has something to say about every kind of ball, and fills in every name', () => {
    const seen = new Set<BallEvent>();
    for (const { ball, milestone } of everyKind()) {
      const event = eventOf(ball, milestone);
      seen.add(event);
      for (let i = 0; i < lines[event].length; i++) {
        const line = tell(lines, { ...ball, seq: i }, milestone);
        expect(line).not.toMatch(/[{}]|undefined|null/);
        expect(line.trim().length).toBeGreaterThan(5);
      }
    }
    expect([...seen].sort()).toEqual(Object.keys(lines).sort());
  });

  it('never uses a word that is not known for every ball of that kind', () => {
    const always = ['batter', 'bowler', 'region', 'runs', 'balls', 'out', 'fielder'];
    const onlyFor: Record<string, BallEvent[]> = {
      runs: ['fifty', 'hundred'],
      balls: ['fifty', 'hundred'],
      fielder: ['caught', 'behind', 'stumped'],
      out: ['bowled', 'caught', 'behind', 'lbw', 'stumped', 'runOut', 'hitWicket'],
    };
    for (const [event, options] of Object.entries(lines) as [BallEvent, string[]][])
      for (const [, word] of options.join(' ').matchAll(/\{(\w+)\}/g)) {
        expect(always).toContain(word);
        expect(onlyFor[word!] ?? [event]).toContain(event);
      }
  });
});

it('says the same about a ball every time, and lets the AI go first', () => {
  const game = new Game();
  const ball = game.bowl({ batRuns: 6 });
  expect(lineFor('dadi', dadi, ball, null)).toBe(lineFor('dadi', dadi, ball, null));
  const written = { ...ball, voices: { dadi: 'Oh my, look at that one fly.' } };
  expect(toldBy('dadi', dadi, written, null)).toEqual({
    text: 'Oh my, look at that one fly.',
    byAi: true,
  });
  // Until a character's lines are loaded, the desk speaks for them.
  expect(toldBy('dadi', undefined, ball, null)).toEqual({ text: 'A ball.', byAi: false });
});

it('feels a six, a wicket and a wide differently', () => {
  expect(moodFor('six')).toBe('thrilled');
  expect(moodFor('bowled')).toBe('shocked');
  expect(moodFor('wide')).toBe('cross');
  expect(moodFor('single')).toBe('calm');
});
