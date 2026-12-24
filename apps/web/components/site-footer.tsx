import { getImageProps } from 'next/image';
import Link from 'next/link';
import { Drawn, PHONE } from './drawing/drawn';

const LINKS = [
  { href: '/search', label: 'Flights' },
  { href: '/destinations', label: 'Destinations' },
  { href: '/status', label: 'Flight status' },
  { href: '/bookings', label: 'My trips' },
];

const { props: wide } = getImageProps({
  src: '/sketch/footer.webp',
  alt: '',
  width: 2560,
  height: 800,
  sizes: '(min-width: 1180px) 100vw, 1180px',
});
const { srcSet: tall } = getImageProps({
  src: '/sketch/footer-phone.webp',
  alt: '',
  width: 900,
  height: 1240,
  sizes: '100vw',
}).props;

/**
 * The end of every page: the places of the walk in a row, drawn by his hand as you get there, with
 * the words of its sky written over them. The links are on the paper under the words from the start.
 */
export function SiteFooter() {
  return (
    <footer className="relative mt-auto overflow-clip pt-10 print:hidden">
      <p className="sr-only">Aeron makes dreams come true</p>
      <div className="relative left-1/2 w-full min-w-[1180px] -translate-x-1/2 max-sm:min-w-0">
        <Drawn
          name="footer"
          manner={{ score: '/sketch/footer.json', seconds: 13, from: 0.42, hand: 0.27 }}
          phone={{ score: '/sketch/footer-phone.json', hand: 0.62 }}
        >
          <picture>
            <source media={PHONE} srcSet={tall} sizes="100vw" width={900} height={1240} />
            {/* Art direction needs <picture>; the attributes are next/image's own. */}
            <img {...wide} alt="" className="block h-auto w-full" />
          </picture>
        </Drawn>
        <nav
          aria-label="Footer"
          className="absolute inset-x-0 top-[41%] z-30 flex justify-center sm:top-[36.5%]"
        >
          <ul className="grid grid-cols-2 justify-items-center gap-x-6 sm:flex lg:gap-x-[2.4vw]">
            {LINKS.map(({ href, label }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="inline-flex h-11 items-center px-1 text-[clamp(1.125rem,1.25vw,1.9rem)] font-bold hover:drawn-link"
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
