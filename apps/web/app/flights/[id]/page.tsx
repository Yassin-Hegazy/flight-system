import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Sky } from '@/components/sky';
import { FlightView } from './flight-view';

export const metadata: Metadata = { title: 'Flight · Aeron' };

/** The flight is read in the browser from the id in the URL, so the view sits in Suspense. */
export default function FlightPage() {
  return (
    <main className="flex-1">
      <Suspense fallback={<Sky hour="late" title="Your flight" />}>
        <FlightView />
      </Suspense>
    </main>
  );
}
