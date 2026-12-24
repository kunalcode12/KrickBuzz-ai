import type { Metadata } from 'next';
import Link from 'next/link';
import { Page } from '@/components/shell/page';
import { PageHeader } from '@/components/shell/page-header';
import { buttonClass } from '@/components/ui/button';
import { LiveScorecard } from '@/features/scorecard/live-scorecard';

export const metadata: Metadata = {
  title: 'Scorecard',
  description: 'The full scorecard of the live match. Works offline too.',
};

export default function ScorecardPage() {
  return (
    <Page>
      <PageHeader title="Scorecard">
        <Link href="/matches" className={buttonClass('soft', 'bg-card lg:hidden')}>
          Matches
        </Link>
      </PageHeader>
      <LiveScorecard />
    </Page>
  );
}
