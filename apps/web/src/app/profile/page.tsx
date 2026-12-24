import type { Metadata } from 'next';
import { Page } from '@/components/shell/page';
import { PageHeader } from '@/components/shell/page-header';
import { ProfileScreen } from '@/features/profile/profile-screen';

export const metadata: Metadata = {
  title: 'Your profile',
  description: 'Your picture, your points and your favourite commentator.',
};

export default function ProfilePage() {
  return (
    <Page>
      <PageHeader title="Your profile" />
      <ProfileScreen />
    </Page>
  );
}
