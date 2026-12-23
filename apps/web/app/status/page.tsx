import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Sky } from '@/components/sky';
import { StatusView } from './status-view';

export const metadata: Metadata = { title: 'Flight status · Aeron' };

export default function StatusPage() {
  return (
    <main className="flex-1">
      {/* The route and the day are read from the URL, so the view sits in Suspense. */}
      <Suspense fallback={<Sky narrow title="Flight status" />}>
        <StatusView />
      </Suspense>
    </main>
  );
}
