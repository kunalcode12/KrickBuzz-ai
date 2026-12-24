import type { Metadata } from 'next';
import { Page } from '@/components/shell/page';
import { AuthScreen } from '@/features/auth/auth-screen';

export const metadata: Metadata = { title: 'Create an account' };

export default function SignupPage() {
  return (
    <Page withDock={false}>
      <AuthScreen mode="signup" />
    </Page>
  );
}
