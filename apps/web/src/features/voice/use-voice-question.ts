import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { toast } from '@/components/ui/toast';

/* TypeScript has no types for this browser API yet, so these are the few parts we use. */
interface RecognitionEvent extends Event {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
}
interface Recognition extends EventTarget {
  lang: string;
  interimResults: boolean;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: Event & { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type RecognitionClass = new () => Recognition;

const findRecognition = (): RecognitionClass | undefined => {
  const scope = window as {
    SpeechRecognition?: RecognitionClass;
    webkitSpeechRecognition?: RecognitionClass;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
};

const PROBLEMS: Record<string, string> = {
  'not-allowed': 'Allow the microphone for this site to ask with your voice.',
  'no-speech': "I didn't hear anything. Tap the microphone and try again.",
  network: 'Voice needs an internet connection.',
  'audio-capture': 'No microphone was found.',
};

interface VoiceQuestionOptions {
  /** Called while the fan is still speaking, so they can see what is being understood. */
  onHeard: (text: string) => void;
  onFinished: (text: string) => void;
}

/** Turns speech into a question with the browser's own speech recognition. */
export function useVoiceQuestion({ onHeard, onFinished }: VoiceQuestionOptions) {
  const isSupported = useSyncExternalStore(
    () => () => {},
    () => findRecognition() !== undefined,
    () => false,
  );
  const [isListening, setIsListening] = useState(false);
  const current = useRef<Recognition | null>(null);
  const callbacks = useRef({ onHeard, onFinished });
  useEffect(() => {
    callbacks.current = { onHeard, onFinished };
  });

  useEffect(() => () => current.current?.abort(), []);

  const toggle = useCallback(() => {
    if (current.current) {
      current.current.stop();
      return;
    }
    const recognition = new (findRecognition()!)();
    current.current = recognition;
    recognition.lang = 'en-IN';
    recognition.interimResults = true;
    let heard = '';

    recognition.onresult = ({ results }) => {
      heard = Array.from(results, (result) => result[0]!.transcript).join('');
      callbacks.current.onHeard(heard);
    };
    recognition.onerror = ({ error }) => {
      if (error !== 'aborted')
        toast(PROBLEMS[error] ?? 'Voice did not work. Type it instead.', 'bad');
    };
    recognition.onend = () => {
      current.current = null;
      setIsListening(false);
      if (heard.trim()) callbacks.current.onFinished(heard.trim());
    };
    recognition.start();
    setIsListening(true);
  }, []);

  return { isSupported, isListening, toggle };
}
