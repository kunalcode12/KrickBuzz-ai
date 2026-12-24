import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Camera } from './director';

interface StadiumSettings {
  /** Where the fan watches from. Kept between visits. */
  camera: Camera;
  /** Off at every visit, because a browser only plays sound after a tap. */
  hasSound: boolean;
  /** The ball that has been bowled but not landed yet. Nothing on screen may tell how it ends. */
  inTheAir: number | null;
  /** The stadium covers the whole page. */
  isFull: boolean;
}

export const useStadium = create<StadiumSettings>()(
  persist(
    (): StadiumSettings => ({ camera: 'tv', hasSound: false, inTheAir: null, isFull: false }),
    { name: 'krikbuzz.stadium', partialize: ({ camera }) => ({ camera }) },
  ),
);
