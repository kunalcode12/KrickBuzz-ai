import type { Metadata } from 'next';
import { Page } from '@/components/shell/page';
import { PageHeader } from '@/components/shell/page-header';
import { Credits } from '@/features/credits/credits';

export const metadata: Metadata = {
  title: 'Credits',
  description: 'Where the match data, the player photos and everything else in here come from.',
};

export default function CreditsPage() {
  return (
    <Page>
      <PageHeader title="Credits" />
      <Credits />
    </Page>
  );
}
