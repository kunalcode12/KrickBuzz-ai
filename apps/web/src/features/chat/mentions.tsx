import { AI_NAME, CALLS_THE_AI } from '@krikbuzz/shared';
import { Fragment } from 'react';
import { cn } from '@/lib/cn';

const TAG = /(@[\p{L}\p{N}_]+)/u;

/** What somebody is called after an "@": the first name, or all of it when that is only a letter. */
export function handleOf(name: string): string {
  const [first = '', ...rest] = name
    .split(/\s+/)
    .map((part) => part.replace(/[^\p{L}\p{N}_]/gu, ''));
  return first.length > 1 ? first : first + rest.join('');
}

export const mentions = (text: string, name: string) =>
  text
    .toLowerCase()
    .split(TAG)
    .includes(`@${handleOf(name).toLowerCase()}`);

/** A message with everybody who is tagged in it made to stand out. */
export function ChatText({ text, me }: { text: string; me: string | null }) {
  return text.split(TAG).map((part, i) => {
    if (i % 2 === 0) return <Fragment key={i}>{part}</Fragment>;
    const isMe = me !== null && part.slice(1).toLowerCase() === handleOf(me).toLowerCase();
    return (
      <b
        key={i}
        className={cn(
          'font-semibold',
          CALLS_THE_AI.test(part) && 'rounded-md bg-lilac px-1 text-ink',
          isMe && 'rounded-md bg-butter px-1 text-ink',
        )}
      >
        {part}
      </b>
    );
  });
}

/** Somebody who can be tagged. */
export interface Fan {
  id: string;
  name: string;
  picture?: string;
}

export interface Suggestion extends Fan {
  handle: string;
  isAi: boolean;
}

const UMPIRE: Suggestion = { id: 'ai', handle: 'ai', name: AI_NAME, isAi: true };
const MOST = 4;

/** Who could be meant while the last word is an unfinished "@ra". Null when it is not a tag. */
export function suggest(text: string, fans: Fan[]): Suggestion[] | null {
  const typed = /(?:^|\s)@([\p{L}\p{N}_]*)$/u.exec(text)?.[1]?.toLowerCase();
  if (typed === undefined) return null;
  const options = fans.map((fan) => ({ ...fan, handle: handleOf(fan.name), isAi: false }));
  const found = [
    ...(['ai', 'umpire', 'third'].some((word) => word.startsWith(typed)) ? [UMPIRE] : []),
    ...options.filter(({ handle }) => handle && handle.toLowerCase().startsWith(typed)),
  ];
  return found.slice(0, MOST);
}

export const complete = (text: string, { handle }: Suggestion) =>
  text.replace(/@[\p{L}\p{N}_]*$/u, `@${handle} `);
