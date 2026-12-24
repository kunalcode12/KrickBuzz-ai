import type { AuthResponse, AvatarName } from '@krikbuzz/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/features/auth/session';
import { CHAT_KEY } from '@/features/chat/chat-data';
import { LEADERBOARD_KEY } from '@/features/leaderboard/leaderboard';
import { api, errorText } from '@/lib/api';

export type Change = { name: string } | { avatar: AvatarName | null } | { photo: Blob };

const save = (change: Change) =>
  'photo' in change
    ? api<AuthResponse>('/api/profile/photo', { method: 'PUT', body: change.photo })
    : api<AuthResponse>('/api/profile', { method: 'PUT', body: change });

/** Saves a new name or picture. Other fans see it in the chat and on the leaderboard. */
export function useChangeProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: save,
    onSuccess: (session) => {
      useSession.getState().signIn(session);
      for (const key of [CHAT_KEY[0], LEADERBOARD_KEY]) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
    },
    onError: (error) => toast(errorText(error), 'bad'),
  });
}
