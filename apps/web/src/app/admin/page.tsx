import type { Metadata } from 'next';
import { Page } from '@/components/shell/page';
import { PageHeader } from '@/components/shell/page-header';
import { AdminScreen } from '@/features/admin/admin-screen';

export const metadata: Metadata = { title: 'Admin', robots: { index: false } };

export default function AdminPage() {
  return (
    <Page>
      <PageHeader title="Admin" />
      <AdminScreen />
    </Page>
  );
}
