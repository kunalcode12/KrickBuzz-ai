'use client';

import { AlertsButton } from '@/components/shell/header-actions';
import { PageHeader } from '@/components/shell/page-header';
import { CompactScoreboard } from '@/features/scoreboard/scoreboard';
import { ChatPanel } from './chat-panel';

export function ChatScreen() {
  return (
    <div className="mx-auto grid h-[calc(100dvh-env(safe-area-inset-bottom))] w-full max-w-3xl grid-rows-[auto_auto_1fr] pb-3.5 lg:h-[calc(100dvh-6.25rem)]">
      <PageHeader title="Fan chat">
        <span className="lg:hidden">
          <AlertsButton />
        </span>
      </PageHeader>
      <CompactScoreboard className="mb-2" />
      <ChatPanel onPage />
    </div>
  );
}
