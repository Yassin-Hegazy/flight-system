import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Sky } from '@/components/sky';
import { SearchView } from './search-view';

export const metadata: Metadata = {
  title: 'Search flights · Aeron',
};

/**
 * The static shell prerenders; the search itself reads the URL, so it sits in a Suspense boundary
 * (useSearchParams under Cache Components).
 */
export default function SearchPage() {
  return (
    <main className="flex-1">
      <Suspense fallback={<Sky title="Search flights" />}>
        <SearchView />
      </Suspense>
    </main>
  );
}
