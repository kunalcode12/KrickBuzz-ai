import type { Metadata } from 'next';
import { Page } from '@/components/shell/page';
import { AuthScreen } from '@/features/auth/auth-screen';

export const metadata: Metadata = { title: 'Sign in' };

export default function LoginPage() {
  return (
    <Page withDock={false}>
      <AuthScreen mode="login" />
    </Page>
  );
}
