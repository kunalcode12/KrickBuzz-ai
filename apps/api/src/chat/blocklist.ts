/*
 * The first line of moderation: abuse that needs no judgement. It costs nothing, works without any
 * AI key, and keeps the obvious cases from using up the AI quota. Anything subtler is left to the AI.
 */

/** Matched against whole words. An asterisk at the end also matches longer forms. */
const WORDS = [
  // English
  'fuck*',
  'fuk*',
  'motherfuck*',
  'shit',
  'shitty',
  'bullshit',
  'bitch*',
  'bastard*',
  'asshole*',
  'arsehole*',
  'dickhead*',
  'cunt*',
  'whore*',
  'slut*',
  'retard*',
  'moron*',
  'idiot*',
  'dumbass*',
  'wanker*',
  'faggot*',
  'nigger*',
  'nigga*',
  'paki',
  'pakis',
  'scumbag*',
  'kys',
  'stfu',
  'rapist*',
  // Hindi and Hinglish
  'chutiy*',
  'chutia*',
  'madarchod*',
  'maderchod*',
  'behenchod*',
  'bhenchod*',
  'bhosdi*',
  'bhosad*',
  'gandu*',
  'gaandu*',
  'lund',
  'lauda',
  'lavda',
  'loda',
  'randi',
  'randwa',
  'harami*',
  'haramkhor*',
  'haramzad*',
  'kamina',
  'kamine',
  'jhantu*',
  'chodu*',
  'bhadwa*',
  'bhadwe*',
  'चूतिया',
  'चुतिया',
  'मादरचोद',
  'बहनचोद',
  'भोसडी',
  'भोसड़ी',
  'गांडू',
  'हरामी',
  'कमीने',
  'रंडी',
];

/**
 * Phrases, because each word on its own can be innocent: "what a killer shot", or a stray dog
 * ("kutta") running onto the pitch. Note that "chakka" must never be added: it means a six.
 */
const PHRASES = [
  /\b(kill|stab|shoot|murder|hang|rape|beat up|burn) (you|u|yourself|urself|your (family|mother|mom|kids))\b/,
  /\b(you|u|they|he|she) (should|deserve to|must|needs? to) (die|be killed|be shot)\b/,
  /\b(go|please) (die|hang yourself|kill yourself)\b/,
  /\bhope (you|u|he|she|they)( all)? (die|dies|get cancer|gets cancer)\b/,
  /\b(you|u)( ?(are|r|re))?( a| an| so| such a| all| just| all just)? (stupid|dumb|pathetic|worthless|trash|garbage|loser|losers|pig|pigs|dog|dogs|ugly|clown)\b/,
  /\b(go back to|get out of) (your|ur|our) country\b/,
  /\b(i|we) (will|ll|am going to|m going to|gonna) (hurt|kill) (you|u)\b/,
  /\b(tu|tum|abe|saale|sale|sala) (ek |bhi |hai |sab )*(kutta|kutte|kutti|suar|gadha|gadhe)\b/,
  /\b(teri|tere|tera) (maa|ma|baap|behen|bahen)\b/,
  /\b(maa|ma|behen|bahen) (ki|ke|ka) (chut|bhosda|aankh)\b/,
];

const LOOKALIKES: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  $: 's',
  '!': 'i',
};

const wordPattern = new RegExp(
  `(?<![\\p{L}\\p{M}])(?:${WORDS.map((w) => (w.endsWith('*') ? `${w.slice(0, -1)}\\p{L}*` : w)).join('|')})(?![\\p{L}\\p{M}])`,
  'u',
);

const squash = (text: string) => text.replace(/(\p{L})\1{2,}/gu, '$1');

/** Several readings of the same message, so "f.u.c.k", "id10t" and "stupiiiid" are all caught. */
function readings(text: string): string[] {
  const plain = text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u200b-\u200f\u2060\ufeff]/g, '')
    .replace(/['’]/g, ' ');
  const unmasked = plain.replace(
    /(?<=\p{L})[013457@$!]|[013457@$!](?=\p{L})/gu,
    (c) => LOOKALIKES[c]!,
  );
  // Joins letters that were spaced out with dots, dashes or spaces.
  const joined = unmasked.replace(/(?<!\p{L})(?:\p{L}[\s.*_-]+){2,}\p{L}(?!\p{L})/gu, (m) =>
    m.replace(/[\s.*_-]+/g, ''),
  );
  const clean = (s: string) => squash(s.replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')).trim();
  return [clean(plain), clean(unmasked), clean(joined)];
}

export const isObviousAbuse = (text: string): boolean =>
  readings(text).some((r) => wordPattern.test(r) || PHRASES.some((phrase) => phrase.test(r)));
