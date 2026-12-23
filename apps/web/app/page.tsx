import { Fraunces } from 'next/font/google';
import Link from 'next/link';
import { TheWalk } from '@/components/walk/the-walk';
import { TripSearch } from './trip-search';

const story = Fraunces({ variable: '--font-fraunces', subsets: ['latin'], axes: ['SOFT', 'opsz'] });

export default function Home() {
  return (
    <main className={`${story.variable} flex-1 bg-[#fff6e6]`}>
      <TheWalk />
      <div className="bg-linear-to-b from-[#f6cfb4] to-[#fff6e6] to-55%">
        {/* The search box in the colours of the painting: ink, paper and the red of his scarf. */}
        <div className="[--color-mist:#e4d3bb] [--color-navy-soft:#5a5470] [--color-navy:#1d2142] [--color-pink:#d8281f] [--color-teal:#ffffff] mx-auto w-full max-w-[1440px] px-5 py-20 md:px-10 lg:py-28 xl:px-[72px]">
          <TripSearch />
          <p className="mt-8 text-[15px] font-medium text-navy-soft">
            Not sure of the day?{' '}
            <Link
              href="/search"
              className="font-bold text-navy underline underline-offset-4 hover:text-pink"
            >
              Search flights with flexible dates
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
