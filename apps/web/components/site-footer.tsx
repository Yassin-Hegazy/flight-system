import Image from 'next/image';
import Link from 'next/link';
import { PAINT_SIZES } from './sky';

const LINKS = [
  { href: '/search', label: 'Flights' },
  { href: '/destinations', label: 'Destinations' },
  { href: '/status', label: 'Flight status' },
  { href: '/bookings', label: 'My trips' },
];

/** The end of every page: the places of the walk at night, and the words of its sky. */
export function SiteFooter() {
  return (
    <footer className="relative overflow-hidden bg-ink text-white print:hidden">
      <Image
        src="/paint/valley-night.webp"
        alt=""
        fill
        sizes={PAINT_SIZES}
        className="object-cover object-[50%_100%]"
      />
      <div
        aria-hidden="true"
        className="brushed-edge absolute inset-x-0 -top-px h-[72px] -scale-y-100 bg-paper md:h-[100px]"
      />
      <div className="relative mx-auto flex min-h-[420px] w-full max-w-[1440px] flex-col items-center gap-6 px-5 pt-[104px] pb-10 text-center md:min-h-[520px] md:px-10 md:pt-[136px]">
        <p className="font-hand text-[clamp(2.1rem,4.6vw,62px)] leading-none text-balance [text-shadow:0_2px_24px_rgb(8_10_44/0.8)]">
          Aeron makes dreams come true
        </p>
        <nav aria-label="Footer">
          <ul className="grid grid-cols-2 gap-x-7 sm:flex">
            {LINKS.map(({ href, label }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="inline-flex h-11 items-center text-[15px] font-semibold underline-offset-4 [text-shadow:0_1px_10px_rgb(8_10_44/0.9)] hover:underline focus-visible:outline-white"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
