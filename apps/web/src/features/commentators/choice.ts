import type { VoiceId } from '@krikbuzz/shared';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface Choice {
  /** Who tells the match, in writing as well as out loud. Kept between visits. */
  voice: VoiceId;
  /** Whether they are heard. Off at every visit, because sound needs a tap first. */
  on: boolean;
}

export const useCommentator = create<Choice>()(
  persist((): Choice => ({ voice: 'desk', on: false }), {
    name: 'krikbuzz.voice',
    partialize: ({ voice }) => ({ voice }),
  }),
);

export const useVoice = () => useCommentator((s) => s.voice);
