import { create } from 'zustand';

export interface Toast {
  id: number;
  text: string;
  tone: 'plain' | 'good' | 'bad';
}

interface ToastStore {
  toasts: Toast[];
  dismiss: (id: number) => void;
}

const VISIBLE_MS = 4_500;
const MOST_AT_ONCE = 3;
let nextId = 1;

export const useToasts = create<ToastStore>()((set) => ({
  toasts: [],
  dismiss: (id) => set(({ toasts }) => ({ toasts: toasts.filter((t) => t.id !== id) })),
}));

/** Shows a short message at the top of the screen. Screen readers hear it too. */
export function toast(text: string, tone: Toast['tone'] = 'plain'): void {
  const id = nextId++;
  useToasts.setState(({ toasts }) => ({
    toasts: [...toasts.filter((t) => t.text !== text), { id, text, tone }].slice(-MOST_AT_ONCE),
  }));
  setTimeout(() => useToasts.getState().dismiss(id), VISIBLE_MS);
}
