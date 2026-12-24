/* Plain values the browser needs too. They are kept away from the schemas so that a page can use
   them without loading the validation library. */

export const NAME_MAX_LENGTH = 40;
export const PASSWORD_MIN_LENGTH = 8;
export const CHAT_MAX_LENGTH = 280;
export const ASK_MAX_LENGTH = 300;

/** Stands where a model's name would, when an answer was computed without one. */
export const FROM_SCORECARD = 'scorecard';

/** What an admin can order the simulator to bowl. */
export const FORCED_OUTCOMES = [
  'dot',
  'single',
  'four',
  'six',
  'wicket',
  'wide',
  'noball',
] as const;
export type ForcedOutcome = (typeof FORCED_OUTCOMES)[number];

/** What fans can throw at a ball or put under a message. Anything else is refused. */
export const EMOJI = [
  '🔥',
  '👏',
  '😂',
  '😮',
  '😭',
  '❤️',
  '💯',
  '🏏',
  '🙏',
  '😡',
  '👎',
  '🤯',
  '🎯',
  '💃',
  '🐐',
  '🦆',
] as const;
export type Emoji = (typeof EMOJI)[number];

/** The ones under the thumb while a match is on. */
export const QUICK_EMOJI: readonly Emoji[] = ['🔥', '👏', '😂', '😮', '😭', '😡'];

/** Animated stickers drawn for this app. */
export const STICKERS = [
  'six',
  'four',
  'out',
  'howzat',
  'duck',
  'catch',
  'dhol',
  'chai',
  'noball',
  'finish',
] as const;
export type StickerName = (typeof STICKERS)[number];

/** Drawn pictures for fans who do not want to upload one. */
export const AVATARS = [
  'lion',
  'tiger',
  'elephant',
  'peacock',
  'bull',
  'cobra',
  'helmet',
  'cap',
  'ball',
  'trophy',
  'auto',
  'mango',
] as const;
export type AvatarName = (typeof AVATARS)[number];

/** A square of 256 pixels needs 15 to 30 kB. */
export const PHOTO_MAX_BYTES = 100_000;
export const PHOTO_TYPES = ['image/webp', 'image/jpeg', 'image/png'] as const;

/** Who tells the story. The desk is neutral, the others are characters made up for this app. */
export const VOICES = ['desk', 'professor', 'toofan', 'dadi', 'babu', 'stumpy'] as const;
export type VoiceId = (typeof VOICES)[number];

/** The AI in the chat answers to this name. */
export const AI_NAME = 'Third umpire';
export const CALLS_THE_AI = /(^|[^\p{L}\p{N}])@(ai|umpire)\b/iu;
