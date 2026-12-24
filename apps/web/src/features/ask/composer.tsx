'use client';

import { ASK_MAX_LENGTH } from '@krikbuzz/shared';
import { ArrowUp, Mic, Square } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { IconButton } from '@/components/ui/button';
import { whenSignedIn } from '@/features/auth/prompt';
import { speak } from '@/features/voice/speech';
import { useVoiceQuestion } from '@/features/voice/use-voice-question';
import { cn } from '@/lib/cn';
import { ask, isBusy, useConversation } from './conversation';

/** Asks as soon as the fan is signed in. A question that was spoken gets a spoken answer. */
export function askWhenSignedIn(question: string, spoken = false): void {
  whenSignedIn('to ask about the match', () => {
    void ask(question).then((turn) => {
      if (spoken && turn?.status === 'done') speak(turn.answer);
    });
  });
}

function SoundBars() {
  return (
    <span aria-hidden className="flex h-5 items-center gap-0.5">
      {[0.5, 1, 0.7, 0.9, 0.4].map((size, i) => (
        <span
          key={i}
          className="w-[3px] animate-[bars_0.7s_ease-in-out_infinite_alternate] rounded-full bg-current"
          style={{ height: `${size * 100}%`, animationDelay: `${i * 0.11}s` }}
        />
      ))}
    </span>
  );
}

interface ComposerProps {
  className?: string;
  /** Called right after a question goes out, for example to scroll down to it. */
  onAsked?: () => void;
}

export function AskComposer({ className, onAsked }: ComposerProps) {
  const [text, setText] = useState('');
  const busy = useConversation(isBusy);
  const input = useRef<HTMLInputElement>(null);

  const submit = (question: string, spoken = false) => {
    if (!question.trim() || busy) return;
    askWhenSignedIn(question, spoken);
    setText('');
    onAsked?.();
  };
  const voice = useVoiceQuestion({
    onHeard: setText,
    onFinished: (question) => submit(question, true),
  });

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    submit(text);
    input.current?.focus();
  };

  return (
    <form
      onSubmit={onSubmit}
      className={cn(
        'flex items-center gap-1.5 rounded-full bg-card p-1.5 pl-5 text-text focus-within:ring-2 focus-within:ring-text',
        className,
      )}
    >
      <input
        ref={input}
        value={text}
        onChange={(event) => setText(event.target.value)}
        maxLength={ASK_MAX_LENGTH}
        enterKeyHint="send"
        autoComplete="off"
        aria-label="Your question"
        placeholder={voice.isListening ? 'Listening…' : 'Ask about this match'}
        className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
      />
      {voice.isSupported && (
        <IconButton
          label={voice.isListening ? 'Stop listening' : 'Ask with your voice'}
          aria-pressed={voice.isListening}
          tone={voice.isListening ? 'lilac' : 'sunken'}
          onClick={voice.toggle}
          disabled={busy}
        >
          {voice.isListening ? <SoundBars /> : <Mic className="size-5" />}
        </IconButton>
      )}
      <IconButton
        type="submit"
        label={busy ? 'Writing an answer' : 'Ask'}
        tone="lilac"
        disabled={busy || !text.trim()}
      >
        {busy ? (
          <Square className="size-4 animate-live fill-current" />
        ) : (
          <ArrowUp className="size-5" />
        )}
      </IconButton>
    </form>
  );
}
