import type { Metadata } from 'next';
import { AuthCard } from '@/components/auth-card';
import { ResetPasswordForm } from './reset-password-form';

export const metadata: Metadata = { title: 'New password · Aeron' };

export default function ResetPasswordPage() {
  return (
    <AuthCard title="Choose a new password" hint="Then every trip is back where you left it.">
      <ResetPasswordForm />
    </AuthCard>
  );
}
