/*
 * The guard against invented stats. Whatever a model writes, every number in it has to exist in the
 * data the model was given. If one does not, the text is thrown away.
 */

const UNITS = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
];
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const ORDINALS = ['third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];

const WORDS = new Map<string, number>([
  // "one" is left out: "that one kept low" is not a statistic.
  ...UNITS.flatMap((word, n) => (n === 1 ? [] : [[word, n] as const])),
  ...TENS.map((word, i) => [word, (i + 2) * 10] as const),
  ...ORDINALS.map((word, i) => [word, i + 3] as const),
  ['hundred', 100],
  ['century', 100],
  ['dozen', 12],
  ['hat-trick', 3],
  ['hattrick', 3],
]);

const COMPOUND = new RegExp(`\\b(${TENS.join('|')})[- ](${UNITS.slice(1, 10).join('|')})\\b`, 'g');

/** Every number in a text, whether it is written as "50", "3.2", "145/6", "9,336" or "fifty". */
export function numbersIn(text: string): number[] {
  const found: number[] = [];
  const rest = text
    .toLowerCase()
    .replace(COMPOUND, (_, tens: string, unit: string) => {
      found.push(WORDS.get(tens)! + UNITS.indexOf(unit));
      return ' ';
    })
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
    // Devanagari digits, for answers in Hindi.
    .replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x0966));
  for (const [digits] of rest.matchAll(/\d+(?:\.\d+)?/g)) found.push(Number(digits));
  for (const [word] of rest.matchAll(/[a-z]+(?:-trick)?/g)) {
    const value = WORDS.get(word);
    if (value !== undefined) found.push(value);
  }
  return found;
}

/** All the numbers a text may use, given its sources. Rounding 163.16 to 163.2 or 163 is fine. */
export function allowedNumbers(sources: Iterable<string>): Set<number> {
  const allowed = new Set<number>();
  for (const source of sources) {
    for (const n of numbersIn(source)) {
      allowed.add(n);
      if (Number.isInteger(n)) continue;
      allowed.add(Math.round(n * 10) / 10);
      if (n >= 20) allowed.add(Math.round(n));
    }
  }
  return allowed;
}

/** Numbers in the text that appear nowhere in the sources. An empty list means it is grounded. */
export function inventedNumbers(text: string, sources: Iterable<string>): number[] {
  const allowed = allowedNumbers(sources);
  return numbersIn(text).filter((n) => !allowed.has(n));
}
