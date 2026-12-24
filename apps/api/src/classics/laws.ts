/**
 * The rules fans argue about most, in short. T20 only, and checked against the ICC's playing
 * conditions for the Men's T20 World Cup 2026.
 */
export const LAWS: { words: RegExp; text: string }[] = [
  {
    words: /\bpower ?play\b|\b(fielders?|men) (outside|out)\b|\bcircle\b/,
    text: 'Powerplay: in the first 6 overs of a T20 innings at most 2 fielders may be outside the 30-yard circle, and after that at most 5.',
  },
  {
    words: /\bhow many overs\b|\bovers? (per|each|can|may)\b|\bquota\b|\b(5|five) overs\b/,
    text: 'Quota: one bowler may bowl at most 4 overs in a T20 innings.',
  },
  {
    words: /\bfree ?hits?\b/,
    text: 'Free hit: the ball after any no-ball is a free hit. The batter cannot be bowled, caught, lbw or stumped on it, but can be run out.',
  },
  {
    words: /\bno ?balls?\b|\bwaist\b|\boverstep\w*\b|\bbeamers?\b/,
    text: 'No-ball: it is a no-ball when no part of the front foot is behind the popping crease, or when a full toss passes the batter above waist height. It costs 1 run, and the next ball is a free hit.',
  },
  {
    words: /\bwides?\b/,
    text: 'Wide: a ball that passes out of the batter’s reach is a wide. It costs 1 run and is bowled again. A batter can be stumped or run out on a wide.',
  },
  {
    words: /\b(lbw|leg before|pitch\w* outside)\b/,
    text: 'LBW: a batter cannot be lbw when the ball pitched outside leg stump, or when it hit the pad outside off stump while a shot was played.',
  },
  {
    words: /\bsuper ?over\b|\btied?\b/,
    text: 'Tie: a tied T20 match goes to a Super Over of 6 balls a side. If that is tied too, another one is played until there is a winner.',
  },
  {
    words: /\bmankad\w*\b|\bnon ?striker\b|\bbacking up\b/,
    text: 'Run out by the bowler: a bowler may run out a non-striker who leaves the crease too early. It counts as an ordinary run out.',
  },
  {
    words: /\btimed ?out\b/,
    text: 'Timed out: in a T20 the new batter must be ready within 90 seconds of a wicket, or can be given out.',
  },
  {
    words: /\b(drs|reviews?|umpire s call|umpires call)\b/,
    text: 'Reviews: each side may be wrong with 2 reviews in a T20 innings. A review that ends in umpire’s call is not lost.',
  },
  {
    words:
      /\b(rope|boundary|cushion)\b.*\b(catch|caught|touch\w*|foot)\b|\b(catch|caught|touch\w*|foot)\b.*\b(rope|boundary|cushion)\b/,
    text: 'Boundary catches: a catch only counts when the fielder touches neither the rope nor anything beyond it while holding the ball. If they do, it is a six.',
  },
  {
    words: /\bhelmet\b|\bpenalty runs?\b/,
    text: 'Penalty runs: when the ball hits a helmet lying on the field, the batting side gets 5 penalty runs.',
  },
  {
    words: /\bhat ?tricks?\b/,
    text: 'Hat-trick: three wickets for one bowler with three balls in a row, even when they are spread over two overs. Run-outs do not count.',
  },
  {
    words: /\bimpact (player|sub\w*)\b/,
    text: 'Impact player: since 2023 an IPL side may replace one player during the match. T20 internationals and World Cups do not have this rule.',
  },
];
