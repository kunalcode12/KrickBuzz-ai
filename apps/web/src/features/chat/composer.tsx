'use client';

import { ballMark, CHAT_MAX_LENGTH, type ChatInput, type ChatMessage } from '@krikbuzz/shared';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowUp, Plus, X } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { BallDot } from '@/components/ui/ball';
import { IconButton } from '@/components/ui/button';
import { Loader } from '@/components/ui/loader';
import { whenSignedIn } from '@/features/auth/prompt';
import { useUser } from '@/features/auth/session';
import { ApiError, errorText } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useCountdown } from '@/lib/hooks';
import { CHAT_KEY, recentFans } from './chat-data';
import { attachBall, clearDraft, useDraft } from './draft';
import { hasGifs } from './gifs';
import { complete, suggest, type Suggestion } from './mentions';
import { inShort } from './quote';
import { Tray } from './tray';
import { Umpire } from './umpire';
import { sendMessage } from './use-chat';

interface AttachedProps {
  onRemove: () => void;
  label: string;
  children: ReactNode;
}

/** Something that goes along with the message, and a cross to take it off again. */
const Attached = ({ onRemove, label, children }: AttachedProps) => (
  <div className="flex animate-rise items-center gap-3 rounded-2xl bg-raised py-1.5 pr-1.5 pl-3 text-sm shadow-[0_2px_12px_rgb(0_0_0/0.1)]">
    <div className="flex min-w-0 flex-1 items-center gap-2.5">{children}</div>
    <IconButton label={label} tone="plain" onClick={onRemove} className="size-9">
      <X className="size-4.5" />
    </IconButton>
  </div>
);

interface SuggestionsProps {
  options: Suggestion[];
  active: number;
  onPick: (option: Suggestion) => void;
}

const Suggestions = ({ options, active, onPick }: SuggestionsProps) => (
  <ul
    id="chat-tags"
    role="listbox"
    aria-label="Who to tag"
    className="animate-rise rounded-3xl bg-raised p-1.5 shadow-[0_4px_24px_rgb(0_0_0/0.16)]"
  >
    {options.map((option, i) => (
      <li
        key={option.id}
        id={`chat-tag-${i}`}
        role="option"
        aria-selected={i === active}
        // Before the text box loses the focus, or the keyboard of a phone would close.
        onPointerDown={(event) => {
          event.preventDefault();
          onPick(option);
        }}
        className={cn(
          'flex cursor-pointer items-center gap-2.5 rounded-2xl px-2 py-1.5',
          i === active && 'bg-sunken',
        )}
      >
        {option.isAi ? (
          <Umpire className="size-8" />
        ) : (
          <Avatar id={option.id} name={option.name} picture={option.picture} className="size-8" />
        )}
        <b className="truncate font-semibold">{option.name}</b>
        {option.isAi && <span className="truncate text-sm text-muted">checks cricket facts</span>}
      </li>
    ))}
  </ul>
);

/** The box to write in, with replies, tags, GIFs, stickers and balls. */
export function Composer({ onSent }: { onSent: (message: ChatMessage) => void }) {
  const user = useUser();
  const queryClient = useQueryClient();
  const { replyTo, ball } = useDraft();
  const [text, setText] = useState('');
  const [trayOpen, setTrayOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [wait, setWait] = useCountdown();
  const [tags, setTags] = useState<Suggestion[] | null>(null);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  // Whoever wants to answer wants to write next.
  useEffect(() => {
    if (replyTo || ball) input.current?.focus();
  }, [replyTo, ball]);

  const write = (next: string) => {
    setText(next);
    setActive(0);
    const messages = queryClient.getQueryData<ChatMessage[]>(CHAT_KEY);
    setTags(suggest(next, recentFans(messages, user?.id)));
  };

  const pickTag = (option: Suggestion) => {
    setText(complete(text, option));
    setTags(null);
    input.current?.focus();
  };

  const send = async (message: ChatInput) => {
    if (sending || wait > 0) return;
    setSending(true);
    setProblem(null);
    try {
      onSent(await sendMessage({ ...message, ...(replyTo && { replyTo: replyTo.id }) }));
      if (message.text) setText('');
      setTags(null);
      setTrayOpen(false);
      clearDraft();
    } catch (error) {
      // The text stays in the box, so a blocked message can be reworded and sent again.
      if (error instanceof ApiError && error.status === 429) setWait(error.retryAfter || 10);
      setProblem(
        error instanceof ApiError && error.code === 'MESSAGE_BLOCKED'
          ? "Your message wasn't sent, because it read as abuse. Edit it and try again."
          : errorText(error),
      );
    }
    setSending(false);
    if (message.text) input.current?.focus();
  };

  const words = text.trim();
  const sendText = () => {
    if (!words && !ball) return;
    whenSignedIn(
      'to chat with other fans',
      () =>
        void send({ text: words, ...(ball && { attachment: { kind: 'ball', seq: ball.seq } }) }),
    );
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && (tags || replyTo || ball)) {
      event.preventDefault();
      if (tags) setTags(null);
      else clearDraft();
    }
    if (!tags?.length) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) {
      event.preventDefault();
      setActive((active + step + tags.length) % tags.length);
    } else if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault();
      pickTag(tags[active]!);
    }
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        sendText();
      }}
      className="grid gap-2 *:min-w-0"
    >
      {(wait > 0 || problem) && (
        <p
          role="alert"
          className="animate-rise rounded-2xl border border-line bg-card px-4 py-2.5 text-sm text-muted"
        >
          {wait > 0
            ? `That was a lot of messages at once. You can write again in ${wait} s.`
            : problem}
        </p>
      )}
      {tags && tags.length > 0 && <Suggestions options={tags} active={active} onPick={pickTag} />}
      {trayOpen && (
        <Tray
          onPick={(attachment) => void send({ text: '', attachment })}
          onPickBall={(picked) => {
            attachBall(picked);
            setTrayOpen(false);
          }}
        />
      )}
      {replyTo && (
        <Attached label="Don't reply" onRemove={() => useDraft.setState({ replyTo: null })}>
          <p className="min-w-0 border-l-3 border-coral pl-2.5 leading-snug">
            <b className="block truncate font-semibold">Reply to {replyTo.name}</b>
            <span className="block truncate text-muted">{inShort(replyTo)}</span>
          </p>
        </Attached>
      )}
      {ball && (
        <Attached label="Remove the ball" onRemove={() => useDraft.setState({ ball: null })}>
          <BallDot mark={ballMark(ball)} />
          <p className="min-w-0 leading-snug">
            <b className="figures block font-semibold">
              Ball {ball.over}.{ball.ball}
            </b>
            <span className="block truncate text-muted">{ball.commentary}</span>
          </p>
        </Attached>
      )}
      <div className="flex items-center gap-1.5 rounded-full bg-(--bubble) p-1.5 focus-within:ring-2 focus-within:ring-text">
        <IconButton
          label={hasGifs ? 'Add a GIF, a sticker or a ball' : 'Add a sticker or a ball'}
          tone="plain"
          aria-expanded={trayOpen}
          onClick={() => whenSignedIn('to chat with other fans', () => setTrayOpen(!trayOpen))}
        >
          <Plus
            className={cn(
              'size-5.5 transition-transform duration-300 ease-spring',
              trayOpen && 'rotate-45',
            )}
          />
        </IconButton>
        <input
          ref={input}
          value={text}
          onChange={(event) => write(event.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => setTrayOpen(false)}
          onBlur={() => setTags(null)}
          maxLength={CHAT_MAX_LENGTH}
          enterKeyHint="send"
          autoComplete="off"
          aria-label="Your message"
          aria-controls={tags?.length ? 'chat-tags' : undefined}
          aria-activedescendant={tags?.length ? `chat-tag-${active}` : undefined}
          placeholder={user ? 'Say something, or tag @ai' : 'Sign in to say something'}
          className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
        />
        {text.length > CHAT_MAX_LENGTH - 50 && (
          <span className="figures text-sm text-muted">{CHAT_MAX_LENGTH - text.length}</span>
        )}
        <IconButton
          type="submit"
          label="Send"
          tone="ink"
          disabled={wait > 0 || sending || (user !== null && !words && !ball)}
          className="disabled:opacity-40"
        >
          {sending ? (
            <Loader balls={3} label="Checking your message" className="text-base" />
          ) : (
            <ArrowUp className="size-5" />
          )}
        </IconButton>
      </div>
    </form>
  );
}
