import type { Metadata } from 'next';
import { AuthCard } from '@/components/auth-card';
import { ForgotPasswordForm } from './forgot-password-form';

export const metadata: Metadata = { title: 'Forgot password · Aeron' };

export default function ForgotPasswordPage() {
  return (
    <AuthCard title="Forgot your password?" hint="It happens. A link by email gets you a new one.">
      <ForgotPasswordForm />
    </AuthCard>
  );
}
