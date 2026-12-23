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
