import type { Metadata } from 'next';
import { Page } from '@/components/shell/page';
import { ChatScreen } from '@/features/chat/chat-screen';

export const metadata: Metadata = {
  title: 'Fan chat',
  description: 'Talk about the live match with everyone who is watching it.',
};

export default function ChatPage() {
  return (
    <Page withDock={false}>
      <ChatScreen />
    </Page>
  );
}
