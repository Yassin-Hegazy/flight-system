import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Sky } from '@/components/sky';
import { BookingView } from './booking-view';

export const metadata: Metadata = { title: 'Booking · Aeron' };

export default function BookingPage() {
  return (
    <main className="flex-1">
      {/* The booking is read in the browser from the reference in the URL. */}
      <Suspense fallback={<Sky narrow hour="dusk" title="Your booking" />}>
        <BookingView />
      </Suspense>
    </main>
  );
}
