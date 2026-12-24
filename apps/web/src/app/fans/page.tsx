import type { Metadata } from 'next';
import { Page } from '@/components/shell/page';
import { PageHeader } from '@/components/shell/page-header';
import { FansScreen } from '@/features/leaderboard/fans-screen';

export const metadata: Metadata = {
  title: 'Leaderboard',
  description: 'Predict the runs in the next over and climb the leaderboard.',
};

export default function FansPage() {
  return (
    <Page>
      <PageHeader title="Leaderboard" />
      <FansScreen />
    </Page>
  );
}
