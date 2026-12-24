import type { Metadata } from 'next';
import { Page } from '@/components/shell/page';
import { AskScreen } from '@/features/ask/ask-screen';

export const metadata: Metadata = {
  title: 'Ask the match',
  description: 'Ask anything about the live match and get an answer from its scorecard.',
};

export default function AskPage() {
  return (
    <Page withDock={false}>
      <AskScreen />
    </Page>
  );
}
