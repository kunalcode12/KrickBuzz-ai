import type { VoiceId } from '@krikbuzz/shared';
import type { Manner } from '@/features/voice/speech';

export interface Character {
  id: VoiceId;
  name: string;
  /** What to expect, in a few words. */
  about: string;
  /** What fans hear when they try the character out. */
  hello: string;
  /** The card behind them. It is the same colour as the background of their portrait. */
  card: string;
  manner: Manner;
}

/** All of them are made up for this app. None is meant to be a real commentator. */
export const CHARACTERS: Character[] = [
  {
    id: 'desk',
    name: 'The Desk',
    about: 'Clear and to the point',
    hello: 'Good evening. Every ball, just as it happens.',
    card: 'bg-lilac',
    manner: { languages: ['en-IN', 'en-GB', 'en-AU', 'en'], rate: 1.08, pitch: 1 },
  },
  {
    id: 'toofan',
    name: 'Toofan Bhai',
    about: 'Loud, fast, full Hinglish',
    hello: 'Arreee bhai log! Popcorn pakdo, aaj toh toofan aayega!',
    card: 'bg-coral',
    manner: { languages: ['en-IN', 'hi-IN', 'en'], sounds: 'male', rate: 1.2, pitch: 1.15 },
  },
  {
    id: 'professor',
    name: 'The Professor',
    about: 'Dry wit and good reasons',
    hello: 'Do sit down. Cricket is simple, once one has understood everything else.',
    card: 'bg-ice',
    manner: { languages: ['en-GB', 'en-IN', 'en'], sounds: 'male', rate: 0.98, pitch: 0.85 },
  },
  {
    id: 'dadi',
    name: 'Dadi Ji',
    about: 'Grandmother knows best',
    hello: 'Come, sit, beta. Have you eaten? The match is about to start.',
    card: 'bg-butter',
    manner: { languages: ['en-IN', 'hi-IN', 'en'], sounds: 'female', rate: 0.96, pitch: 1.3 },
  },
  {
    id: 'babu',
    name: 'Radio Babu',
    about: 'Poetry from the old days of radio',
    hello: 'A very good evening, dear listeners, wherever you may be.',
    card: 'bg-mint',
    manner: { languages: ['en-GB', 'en-IN', 'en'], sounds: 'male', rate: 0.92, pitch: 0.7 },
  },
  {
    id: 'stumpy',
    name: 'Stumpy',
    about: 'A robot behind the stumps',
    hello: 'Beep. I am Stumpy. I am the stumps. Please do not hit me.',
    card: 'bg-violet',
    manner: { languages: ['en-US', 'en-GB', 'en'], rate: 1.05, pitch: 0.4 },
  },
];

export const characterOf = (id: VoiceId): Character => CHARACTERS.find((c) => c.id === id)!;
