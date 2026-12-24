import Link from 'next/link';
import { Suspense } from 'react';
import { PageHeading } from '@/components/page-parts';
import { MAIN_BUTTON, QUIET_BUTTON } from '../admin-parts';
import { FlightsView } from './flights-view';

export default function AdminFlightsPage() {
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageHeading title="Every flight" />
        <div className="flex flex-wrap gap-x-5 gap-y-4">
          <Link href="/admin/flights/recurring" className={QUIET_BUTTON}>
            Schedule a series
          </Link>
          <Link href="/admin/flights/new" className={MAIN_BUTTON}>
            Create a flight
          </Link>
        </div>
      </div>
      <Suspense fallback={<p role="status">Loading flights…</p>}>
        <FlightsView />
      </Suspense>
    </>
  );
}
