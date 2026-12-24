import type { AuthResponse, PublicUser } from '@krikbuzz/shared';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface Session {
  token: string | null;
  user: PublicUser | null;
  signIn: (auth: AuthResponse) => void;
  signOut: () => void;
}

/** Who is signed in, kept in this browser between visits. */
export const useSession = create<Session>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      signIn: ({ token, user }) => set({ token, user }),
      signOut: () => set({ token: null, user: null }),
    }),
    { name: 'krikbuzz.session', partialize: ({ token, user }) => ({ token, user }) },
  ),
);

export const useUser = () => useSession((s) => s.user);
