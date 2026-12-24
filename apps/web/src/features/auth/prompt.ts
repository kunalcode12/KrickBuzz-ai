import { create } from 'zustand';
import { useSession } from './session';

interface AuthPrompt {
  /** Why the fan is asked to sign in, for example "to predict the next over". Null when closed. */
  reason: string | null;
  /** What they were about to do. It runs as soon as they are signed in. */
  then: (() => void) | null;
  close: () => void;
}

export const useAuthPrompt = create<AuthPrompt>()((set) => ({
  reason: null,
  then: null,
  close: () => set({ reason: null, then: null }),
}));

/** Runs the action now if someone is signed in, and otherwise right after they have signed in. */
export function whenSignedIn(reason: string, action: () => void): void {
  if (useSession.getState().user) action();
  else useAuthPrompt.setState({ reason, then: action });
}
