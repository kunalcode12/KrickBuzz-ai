import { describe, expect, it } from 'vitest';
import { comparisonIn } from '../src/chat/comparison';

describe('claims that compare', () => {
  const MORE = 'Bumrah has taken more than 150 wickets in the IPL';
  const TOO_MANY = 'Bumrah has taken over 200 IPL wickets';

  it.each([
    [MORE, 'Yes, he has 187 wickets, which is more than 150.', true],
    [MORE, 'Yes, 187 of them, in 145 matches.', true],
    [TOO_MANY, 'No, he has 187 wickets in 145 matches.', false],
    ['CSK have won more than 5 titles', 'No, CSK have won 5 titles.', false],
    ['Kohli has 9000+ runs in the IPL', 'Yes, he has 9,336 IPL runs.', true],
    ['Dhoni ne ipl mein 5000 se zyada run banaye hain', 'Haan, 5,439 runs.', true],
    ['He has hit fewer than 10 sixes', 'No, he has hit 14 sixes.', false],
  ])('%s: "%s" adds up', (claim, answer, verdict) => {
    expect(comparisonIn(claim)!(answer, verdict)).toBe(true);
    expect(comparisonIn(claim)!(answer, !verdict)).toBe(false);
  });

  it('is not settled by a year, or by saying it again', () => {
    expect(comparisonIn(TOO_MANY)!('Yes, up to 2026 he has.', true)).toBe(false);
    expect(comparisonIn(MORE)!('No, he has not taken more than 150 wickets.', false)).toBe(false);
  });

  it.each(['Over 14 was the most expensive', 'Kohli has 9336 runs', 'India won in 2011'])(
    'finds nothing to compare in "%s"',
    (claim) => expect(comparisonIn(claim)).toBeNull(),
  );
});
