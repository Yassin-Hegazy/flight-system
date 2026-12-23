'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

interface AreaNavProps {
  label: string;
  links: { href: string; label: string }[];
}

/** The pages of an area (account, administration), written in its sky under the header. */
export function AreaNav({ label, links }: AreaNavProps) {
  const pathname = usePathname();
  // A section is current on its own page and below it; the area's first page only on itself.
  const isCurrent = (href: string) =>
    pathname === href || (href !== links[0].href && pathname.startsWith(`${href}/`));
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap gap-x-7 gap-y-1">
        {links.map(({ href, label: name }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={isCurrent(href) ? 'page' : undefined}
              className="group flex h-11 items-center text-[17px] font-semibold [text-shadow:0_1px_10px_rgb(8_10_44/0.8)] hover:underline hover:underline-offset-8 focus-visible:outline-white aria-[current=page]:no-underline"
            >
              <span className="py-1 group-aria-[current=page]:brush-line">{name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
