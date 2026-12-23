import type { Metadata } from 'next';
import Link from 'next/link';
import { MAIN_LINK, PAGE } from '@/components/page-parts';
import { Sky } from '@/components/sky';

export const metadata: Metadata = { title: 'Not found · Aeron' };

export default function NotFound() {
  return (
    <main className="flex-1">
      <Sky
        narrow
        title="This place is not on the map."
        hint="The address may be mistyped, or the page has moved."
      />
      <div className={PAGE}>
        <div className="flex flex-wrap items-center gap-6">
          <Link href="/search" className={MAIN_LINK}>
            Search flights
          </Link>
          <Link href="/" className="text-base font-semibold underline underline-offset-4">
            Back to the beginning
          </Link>
        </div>
      </div>
    </main>
  );
}
