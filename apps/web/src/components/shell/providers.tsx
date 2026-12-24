'use client';

import { QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Toaster } from '@/components/ui/toaster';
import { AuthSheet } from '@/features/auth/auth-sheet';
import { Commentator } from '@/features/commentators/commentator';
import { VoiceSheet } from '@/features/commentators/voice-sheet';
import { Announcer } from '@/features/live/announcer';
import { LiveProvider } from '@/features/live/live-provider';
import { createQueryClient } from '@/lib/query-client';
import { BrowserFeatures } from './browser-features';

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <LiveProvider />
      {children}
      <Announcer />
      <Commentator />
      <VoiceSheet />
      <AuthSheet />
      <Toaster />
      <BrowserFeatures />
    </QueryClientProvider>
  );
}
