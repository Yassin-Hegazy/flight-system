import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PAGE_WIDE } from '@/components/page-parts';
import { Sky } from '@/components/sky';
import { AccountGate, AccountNav } from './account-nav';

export const metadata: Metadata = { title: 'Your account · Aeron' };

export default function AccountLayout({ children }: LayoutProps<'/account'>) {
  return (
    <main className="flex-1">
      <Sky hour="late" className="pb-24 md:pb-32 xl:pt-[130px]">
        <Suspense fallback={<div className="h-11" />}>
          <AccountNav />
        </Suspense>
      </Sky>
      <div className={PAGE_WIDE}>
        <Suspense fallback={<p role="status">Loading your account…</p>}>
          <AccountGate>{children}</AccountGate>
        </Suspense>
      </div>
    </main>
  );
}
