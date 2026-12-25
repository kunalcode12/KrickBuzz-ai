import { expect, it } from 'vitest';
import { expectedRate, onCourseFor, panes, situation } from '@/features/scoreboard/situation';
import { Game } from './support/game';

it('tells the story of a match in one line', () => {
  const game = new Game();
  expect(situation(game.state)).toBe('Bhopal won the toss and chose to field');

  game.repeat(12, { batRuns: 1 });
  expect(situation(game.state)).toBe('On course for 120');
  expect(expectedRate(game.state.innings[0]!)).toBe(6);

  game.repeat(108, { batRuns: 1 });
  expect(situation(game.state)).toBe('Bhopal need 121 to win');
  expect(onCourseFor(game.state.innings[0]!)).toBeNull();

  game.bowl({ batRuns: 6 });
  expect(situation(game.state)).toBe('Bhopal need 115 from 119 balls');

  game.repeat(118);
  expect(situation(game.state)).toBe('Bhopal need 115 from 1 ball');
  expect(expectedRate(game.state.innings[1]!)).toBe(690);

  game.bowl();
  expect(situation(game.state)).toBe(game.state.result!.text);
});

it('shows recent form while a team sets a target, and the chase after that', () => {
  const game = new Game();
  game.repeat(3, { batRuns: 2 });
  expect(panes(game.state)).toEqual([
    { value: '12.00', label: 'run rate' },
    { value: '6', label: 'this over' },
    { value: '6', label: 'this stand' },
  ]);

  game.repeat(33, { batRuns: 1 });
  expect(panes(game.state)[1]).toEqual({ value: '30', label: 'last 5 overs' });

  game.repeat(84);
  game.bowl({ batRuns: 4 });
  expect(panes(game.state)).toEqual([
    { value: '24.00', label: 'run rate' },
    { value: '1.82', label: 'needed' },
    { value: '39/0', label: 'Agra' },
  ]);
});
