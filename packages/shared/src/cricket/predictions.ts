export const BUCKETS = ['0-5', '6-10', '11+'] as const;
export type Bucket = (typeof BUCKETS)[number];

export const POINTS_EXACT = 10;
export const POINTS_NEXT_TO_IT = 3;

export function bucketFor(runs: number): Bucket {
  if (runs <= 5) return '0-5';
  return runs <= 10 ? '6-10' : '11+';
}

export function pointsFor(pick: Bucket, actual: Bucket): number {
  const distance = Math.abs(BUCKETS.indexOf(pick) - BUCKETS.indexOf(actual));
  if (distance === 0) return POINTS_EXACT;
  return distance === 1 ? POINTS_NEXT_TO_IT : 0;
}
