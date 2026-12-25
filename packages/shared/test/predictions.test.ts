import { describe, expect, it } from 'vitest';
import { bucketFor, pointsFor } from '../src';

describe('buckets', () => {
  it.each([
    [0, '0-5'],
    [5, '0-5'],
    [6, '6-10'],
    [10, '6-10'],
    [11, '11+'],
    [36, '11+'],
  ])('puts %i runs in %s', (runs, bucket) => {
    expect(bucketFor(runs)).toBe(bucket);
  });
});

describe('points', () => {
  it('gives 10 for the right bucket, 3 for the one next to it and 0 otherwise', () => {
    expect(pointsFor('6-10', '6-10')).toBe(10);
    expect(pointsFor('0-5', '6-10')).toBe(3);
    expect(pointsFor('11+', '6-10')).toBe(3);
    expect(pointsFor('0-5', '11+')).toBe(0);
    expect(pointsFor('11+', '0-5')).toBe(0);
  });
});
