import { PaintEdge } from '@/components/paint-edge';
import { TheWalk } from '@/components/walk/the-walk';
import { TripSearch } from './trip-search';

export default function Home() {
  return (
    <main className="flex-1">
      {/* The night behind the header's white words, until the walk has painted its own. */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[89px] bg-ink xl:h-[107px] print:hidden"
      />
      <div className="contents font-sans">
        <TheWalk />
      </div>
      {/* The painting runs out in brushstrokes onto the paper the search is written on. */}
      <div className="relative z-[1002] bg-paper">
        <PaintEdge className="bottom-full -mb-px h-[110px] md:h-[180px]" />
        <div className="mx-auto w-full max-w-[1440px] px-5 pt-10 pb-24 md:px-10 lg:pt-14 lg:pb-32 xl:px-[72px]">
          <TripSearch />
        </div>
      </div>
    </main>
  );
}
