import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PAGE_WIDE } from '@/components/page-parts';
import { Sky } from '@/components/sky';
import { AdminGate, AdminNav } from './admin-nav';

export const metadata: Metadata = { title: 'Administration · Aeron' };

export default function AdminLayout({ children }: LayoutProps<'/admin'>) {
  return (
    <main className="flex-1">
      <Sky hour="night" className="pb-24 md:pb-32 xl:pt-[130px]">
        <Suspense fallback={<div className="h-11" />}>
          <AdminNav />
        </Suspense>
      </Sky>
      <div className={PAGE_WIDE}>
        <Suspense fallback={<p role="status">Checking your access…</p>}>
          <AdminGate>{children}</AdminGate>
        </Suspense>
      </div>
    </main>
  );
}
