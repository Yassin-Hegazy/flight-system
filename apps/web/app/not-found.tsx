import type { Metadata } from 'next';
import Link from 'next/link';
import { MAIN_LINK } from '@/components/page-parts';
import { Sky } from '@/components/sky';
import { TEXT_LINK } from '@/components/ui';

export const metadata: Metadata = { title: 'Not found · Aeron' };

export default function NotFound() {
  return (
    <main className="flex-1">
      <Sky
        narrow
        title="This place is not on the map."
        hint="The address may be mistyped, or the page has moved."
        picture="lost"
        beside
        className="pb-16"
      >
        <div className="mt-8 flex flex-wrap items-center gap-7">
          <Link href="/search" className={MAIN_LINK}>
            Search flights
          </Link>
          <Link href="/" className={`${TEXT_LINK} text-lg`}>
            Back to the beginning
          </Link>
        </div>
      </Sky>
    </main>
  );
}
