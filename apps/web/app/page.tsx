import { PaintEdge } from '@/components/sky';
import { TheWalk } from '@/components/walk/the-walk';
import { TripSearch } from './trip-search';

export default function Home() {
  return (
    <main className="flex-1">
      <TheWalk />
      {/* The painting runs out in brushstrokes onto the paper the search is written on. */}
      <div className="relative z-[1002] bg-paper">
        <PaintEdge className="top-auto bottom-full -mb-px h-[110px] md:h-[180px]" />
        <div className="mx-auto w-full max-w-[1440px] px-5 pt-10 pb-24 md:px-10 lg:pt-14 lg:pb-32 xl:px-[72px]">
          <TripSearch />
        </div>
      </div>
    </main>
  );
}
