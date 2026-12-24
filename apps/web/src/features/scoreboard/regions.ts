/** Where a shot went, in degrees clockwise from straight back past the bowler, for a right-hander. */
export const DIRECTIONS: Record<string, number> = {
  'long-off': 18,
  'mid-off': 24,
  'extra cover': 45,
  cover: 64,
  'deep cover': 68,
  point: 88,
  'deep point': 94,
  'backward point': 112,
  'third man': 152,
  'fine leg': 212,
  'deep square leg': 262,
  'square leg': 274,
  midwicket: 298,
  'deep midwicket': 304,
  'mid-on': 336,
  'long-on': 342,
};

/** The same ball always goes to the same spot, a little away from the exact middle of its region. */
export const scatter = (seq: number) => ((seq * 37) % 15) - 7;
