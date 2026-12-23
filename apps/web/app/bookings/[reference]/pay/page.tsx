import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Sky } from '@/components/sky';
import { PayView } from './pay-view';

export const metadata: Metadata = { title: 'Payment · Aeron' };

export default function PayPage() {
  return (
    <main className="flex-1">
      {/* The booking is read in the browser from the reference in the URL. */}
      <Suspense fallback={<Sky narrow hour="late" title="Payment" className="max-w-[880px]" />}>
        <PayView />
      </Suspense>
    </main>
  );
}
