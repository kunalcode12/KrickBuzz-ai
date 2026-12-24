/** Reads text out loud with the voices that come with the phone. Nothing is sent to our server. */

export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

export interface Manner {
  /** In this order. The first one that the phone has a voice for is used. */
  languages: string[];
  /** A voice does not say whose it is, so this goes by the names the makers gave them. */
  sounds?: 'male' | 'female';
  rate: number;
  pitch: number;
}

const PLAIN: Manner = { languages: ['en-IN', 'en-GB', 'en-AU', 'en'], rate: 1, pitch: 1 };

const NAMES = {
  male: /ravi|prabhat|rishi|hemant|madhur|daniel|george|ryan|thomas|david|mark|guy|alex|\bmale/i,
  female: /heera|neerja|veena|kalpana|swara|lekha|sangeeta|sonia|hazel|susan|libby|zira|female/i,
};

function chooseVoice({ languages, sounds }: Manner): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  const speaking = (language: string) =>
    voices.filter((voice) => voice.lang.replace('_', '-').startsWith(language));
  if (sounds) {
    for (const language of languages) {
      const match = speaking(language).find((voice) => NAMES[sounds].test(voice.name));
      if (match) return match;
    }
  }
  return languages.flatMap(speaking)[0] ?? null;
}

interface SpeakOptions {
  /** Cuts off whatever is being said, so a wicket is never announced late. */
  interrupt?: boolean;
  manner?: Manner;
}

export function speak(text: string, { interrupt = true, manner = PLAIN }: SpeakOptions = {}): void {
  if (!canSpeak()) return;
  const { speechSynthesis } = window;
  if (speechSynthesis.speaking && !interrupt) return;
  speechSynthesis.cancel();
  const line = new SpeechSynthesisUtterance(text);
  const voice = chooseVoice(manner);
  if (voice) line.voice = voice;
  line.lang = voice?.lang ?? manner.languages[0]!;
  line.rate = manner.rate;
  line.pitch = manner.pitch;
  speechSynthesis.speak(line);
}

export const stopSpeaking = () => {
  if (canSpeak()) window.speechSynthesis.cancel();
};
