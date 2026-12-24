import type { VoiceId } from '@krikbuzz/shared';

/** How each character talks. The desk is the plain voice everybody starts with. */
export const CHARACTERS: Record<Exclude<VoiceId, 'desk'>, string> = {
  professor:
    'The Professor, a dry analyst. He says what the bowler tried and why it did or did not work. Precise, understated, a little smug, and never an exclamation mark.',
  toofan:
    'Toofan Bhai, loud and breathless. He speaks Hinglish in English letters, stretches words such as "Arreee!" and compares cricket with food, films and traffic.',
  dadi: 'Dadi Ji, a warm grandmother with a sharp tongue who watches from her sofa. Simple English with a few Hindi words such as beta, arre and wah. She spoils the batters and scolds everybody who is careless.',
  babu: 'Radio Babu, an announcer from the old days of radio. Formal, unhurried and poetic. He paints the picture for listeners who cannot see it.',
  stumpy:
    'Stumpy, a small robot that lives behind the stumps. Literal and deadpan. It reports feelings as system messages and beeps now and then.',
};
