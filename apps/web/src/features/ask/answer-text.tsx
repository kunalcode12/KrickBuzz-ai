'use client';

import { useEffect, useRef, useState } from 'react';

/** Letters per second, and how much of the backlog to catch up on each second. */
const SPEED = 48;
const CATCH_UP = 3.5;

/** Whole numbers, scores like 124/4 and overs like 14.3. Not "15th", which is just a word. */
const NUMBERS = /(\d+(?:\.\d+)?(?:\/\d+)?(?![\w]))/;

/**
 * Types text out at an even pace. The network delivers it in lumps, and showing those as they come
 * looks jumpy, so this runs a little behind and speeds up when it falls too far back.
 */
function useTyping(text: string, skip: boolean, onEnd: () => void): string {
  const [length, setLength] = useState(skip ? text.length : 0);
  const latest = useRef({ text, onEnd });
  useEffect(() => {
    latest.current = { text, onEnd };
  });

  useEffect(() => {
    if (skip) return;
    let position = 0;
    let before = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const goal = latest.current.text.length;
      const backlog = Math.max(0, goal - position);
      position = Math.min(goal, position + ((now - before) / 1000) * (SPEED + backlog * CATCH_UP));
      before = now;
      setLength(Math.floor(position));
      if (goal > 0 && position >= goal) latest.current.onEnd();
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [skip]);

  return skip ? text : text.slice(0, length);
}

interface AnswerTextProps {
  text: string;
  /** Still being written on the server. */
  writing: boolean;
  revealed: boolean;
  onRevealed: () => void;
}

/** The answer itself. Every number in it was checked on the server, so numbers are highlighted. */
export function AnswerText({ text, writing, revealed, onRevealed }: AnswerTextProps) {
  const shown = useTyping(text, revealed, () => {
    if (!writing) onRevealed();
  });
  return (
    <p>
      {/* The full text goes to screen readers at once, instead of letter by letter. */}
      {!writing && <span className="sr-only">{text}</span>}
      <span aria-hidden>
        {shown.split(NUMBERS).map((part, i) =>
          i % 2 === 1 ? (
            <span
              key={i}
              className="figures rounded-md bg-butter px-1.5 py-px font-semibold text-ink"
            >
              {part}
            </span>
          ) : (
            part
          ),
        )}
        {!revealed && (
          <span className="ml-0.5 inline-block h-[1.05em] w-2 animate-live rounded-xs bg-violet align-[-0.18em]" />
        )}
      </span>
    </p>
  );
}
