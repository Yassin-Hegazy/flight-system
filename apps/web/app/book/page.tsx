import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PAGE_WIDE } from '@/components/page-parts';
import { Sky } from '@/components/sky';
import { BookingForm } from './booking-form';

export const metadata: Metadata = { title: 'Passengers · Aeron' };

export default function BookPage() {
  return (
    <main className="flex-1">
      <Sky
        hour="late"
        title="Passengers"
        hint="Who is flying? Names as they are on the passport."
      />
      <div className={PAGE_WIDE}>
        {/* The trip is read from the URL, so the form sits in Suspense (Cache Components). */}
        <Suspense fallback={<p role="status">Loading your trip…</p>}>
          <BookingForm />
        </Suspense>
      </div>
    </main>
  );
}
