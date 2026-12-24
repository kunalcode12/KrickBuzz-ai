import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** The same match can be watched as numbers or as a game in a stadium. */
export type View = 'score' | 'stadium';

/** Kept between visits. */
export const useView = create<{ view: View }>()(
  persist((): { view: View } => ({ view: 'score' }), { name: 'krikbuzz.view' }),
);

export const setView = (view: View) => useView.setState({ view });
