import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AuthCard } from '@/components/auth-card';
import { RegisterForm } from './register-form';

export const metadata: Metadata = { title: 'Create account · Aeron' };

export default function RegisterPage() {
  return (
    <AuthCard title="Create account" hint="One account for every trip you are going to take.">
      <Suspense fallback={<p role="status">Loading…</p>}>
        <RegisterForm />
      </Suspense>
    </AuthCard>
  );
}
