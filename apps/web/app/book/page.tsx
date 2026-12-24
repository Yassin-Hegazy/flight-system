import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DEMO, PAGE_WIDE } from '@/components/page-parts';
import { Sky } from '@/components/sky';
import { BookingForm } from './booking-form';

export const metadata: Metadata = { title: 'Passengers · Aeron' };

export default function BookPage() {
  return (
    <main className="flex-1">
      <Sky hour="late" title="Passengers" hint="Who is flying?" />
      <div className={PAGE_WIDE}>
        <p className="wash-cream p-5 text-lg leading-snug">
          {DEMO} <span className="font-bold">Made-up names are fine.</span>
        </p>
        {/* The trip is read from the URL, so the form sits in Suspense (Cache Components). */}
        <Suspense fallback={<p role="status">Loading your trip…</p>}>
          <BookingForm />
        </Suspense>
      </div>
    </main>
  );
}
