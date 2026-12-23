import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Sky } from '@/components/sky';
import { TicketView } from './ticket-view';

export const metadata: Metadata = { title: 'E-ticket · Aeron' };

export default function TicketPage() {
  return (
    <main className="flex-1">
      {/* The ticket is read in the browser from the number in the URL. */}
      <Suspense fallback={<Sky hour="dusk" title="Your ticket" />}>
        <TicketView />
      </Suspense>
    </main>
  );
}
