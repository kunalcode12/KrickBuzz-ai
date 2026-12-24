import { numbersIn } from '../ai/grounding';

/*
 * "Bumrah has more than 150 IPL wickets." A model finds the 187 in the facts and may still get the
 * comparison wrong. Two numbers are easy to compare in code, so its verdict is checked here.
 */

type Holds = (value: number, bound: number) => boolean;
const more: Holds = (value, bound) => value > bound;
const atLeast: Holds = (value, bound) => value >= bound;
const less: Holds = (value, bound) => value < bound;

const N = String.raw`(\d[\d,]*(?:\.\d+)?)`;
const COUNTED =
  'runs?|wickets?|sixes|fours|fifties|hundreds|centuries|catches|matches|games|titles|trophies';

const COMPARISONS: [words: RegExp, holds: Holds][] = [
  // "Over 14 was expensive" speaks of an over, "over 9000 runs" does not.
  [new RegExp(`\\bover ${N}(?= (?:\\w+ )?(?:${COUNTED})\\b)`, 'gi'), more],
  [new RegExp(`\\b(?:more than|above|crossed|past) ${N}`, 'gi'), more],
  [new RegExp(`${N} se (?:zyada|jyada|upar)\\b`, 'gi'), more],
  [new RegExp(`\\bat least ${N}`, 'gi'), atLeast],
  [new RegExp(`${N} ?\\+`, 'gi'), atLeast],
  [new RegExp(`\\b(?:less than|fewer than|under|below) ${N}`, 'gi'), less],
  [new RegExp(`${N} se kam\\b`, 'gi'), less],
];

const WHAT = new RegExp(`^\\W*(?:\\w+ ){0,2}?(${COUNTED})\\b`, 'i');
const isYear = (n: number) => Number.isInteger(n) && n >= 1900 && n < 2100;

/** The numbers an answer brings up as proof, the ones that count the right thing if there are any. */
function proofIn(answer: string, what: string | undefined): number[] {
  const text = COMPARISONS.reduce((rest, [words]) => rest.replace(words, ' '), answer);
  if (what) {
    const counts = new RegExp(`${N} (?:\\w+ ){0,2}?${what.replace(/s$/i, '')}`, 'gi');
    const counted = [...text.matchAll(counts)].flatMap(([, n]) => numbersIn(n!));
    if (counted.length > 0) return counted;
  }
  return numbersIn(text).filter((n) => !isYear(n));
}

/**
 * Tells whether an answer with this verdict adds up. Null when the claim does not say "more than",
 * "under" or anything like it.
 */
export function comparisonIn(claim: string) {
  for (const [words, holds] of COMPARISONS) {
    const [found] = claim.matchAll(words);
    const [bound] = found ? numbersIn(found[1]!) : [];
    if (!found || bound === undefined) continue;
    const what = WHAT.exec(claim.slice(found.index + found[0].length))?.[1];
    return (answer: string, verdict: boolean): boolean => {
      const proof = proofIn(answer, what);
      return proof.length > 0 && proof.some((value) => holds(value, bound)) === verdict;
    };
  }
  return null;
}
