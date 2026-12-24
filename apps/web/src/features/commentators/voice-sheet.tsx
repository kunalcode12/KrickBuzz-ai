'use client';

import { Check } from 'lucide-react';
import { create } from 'zustand';
import { Sheet } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/cn';
import { CHARACTERS, type Character } from './characters';
import { useCommentator } from './choice';
import { introduce, toggleCommentator } from './commentator';
import { Portrait } from './portrait';

export const useVoiceSheet = create<{ open: boolean }>()(() => ({ open: false }));

export const chooseVoice = () => useVoiceSheet.setState({ open: true });

function choose({ id }: Character): void {
  const { on } = useCommentator.getState();
  useCommentator.setState({ voice: id });
  if (on) introduce(id);
}

/** Where a fan picks who tells the match. */
export function VoiceSheet() {
  const open = useVoiceSheet((s) => s.open);
  const { voice, on } = useCommentator();
  return (
    <Sheet
      open={open}
      onClose={() => useVoiceSheet.setState({ open: false })}
      title="Who tells the match?"
    >
      <div role="radiogroup" aria-label="Commentator" className="grid grid-cols-2 gap-2.5">
        {CHARACTERS.map((character) => {
          const chosen = character.id === voice;
          return (
            <button
              key={character.id}
              type="button"
              role="radio"
              aria-checked={chosen}
              onClick={() => choose(character)}
              className={cn(
                'relative grid justify-items-start overflow-hidden rounded-3xl pt-2 text-left text-ink transition-[scale,box-shadow] duration-300 active:scale-[0.97]',
                character.card,
                chosen && 'shadow-[inset_0_0_0_4px_var(--color-ink)]',
              )}
            >
              <Portrait
                voice={character.id}
                mood={chosen ? 'thrilled' : 'calm'}
                className="mx-auto size-26 rounded-none"
              />
              <span className="w-full bg-white/55 px-3.5 py-2.5">
                <span className="display block text-lg leading-tight">{character.name}</span>
                <span className="block text-sm leading-snug">{character.about}</span>
              </span>
              {chosen && (
                <span className="absolute top-2.5 right-2.5 grid size-7 animate-pop place-items-center rounded-full bg-ink text-white">
                  <Check className="size-4" strokeWidth={3} />
                </span>
              )}
            </button>
          );
        })}
      </div>
      <Switch
        label="Read it out loud"
        hint="Uses the voices on your device"
        checked={on}
        onChange={toggleCommentator}
      />
    </Sheet>
  );
}
