'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { listNotifications } from '@/lib/account-api';
import { type Me, useMe, useSignOut } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { BUTTON_PRIMARY, BUTTON_QUIET, BUTTON_QUIET_ON_DARK, POPOVER, SIZE_MD } from './ui';

interface NavLink {
  href: string;
  label: string;
  /** The accessible name, when the visible label is not enough. */
  name?: string;
  /** A count shown beside the label. */
  badge?: number;
}

const LINKS: NavLink[] = [
  { href: '/search', label: 'Flights' },
  { href: '/destinations', label: 'Destinations' },
  { href: '/status', label: 'Flight status' },
];

/** The signed-in links: an administrator also gets the admin area. */
function signedInLinks(me: Me, unread: number): NavLink[] {
  return [
    ...LINKS,
    { href: '/bookings', label: 'My trips' },
    {
      href: '/account/notifications',
      label: 'Inbox',
      name: unread ? `Inbox, ${unread} unread` : 'Inbox',
      badge: unread,
    },
    ...(me.role === 'ADMIN' ? [{ href: '/admin', label: 'Admin' }] : []),
    { href: '/account', label: me.name, name: `Account, ${me.name}` },
  ];
}

const unreadOf = (page?: { unread: number }) => page?.unread ?? 0;

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const me = useMe();
  const signOut = useSignOut();
  // The inbox page reads the same first page, so marking things read there updates this count.
  const inbox = useQuery({
    queryKey: ['notifications', 1],
    queryFn: () => listNotifications(1),
    enabled: Boolean(me),
    retry: false,
  });
  const unread = unreadOf(inbox.data);
  const links = me ? signedInLinks(me, unread) : LINKS;

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      menuButton.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  // Over the walk the words are white; on his paper they are ink.
  const night = pathname === '/';
  const quiet = `${night ? `${BUTTON_QUIET_ON_DARK} bg-ink/40` : BUTTON_QUIET} ${SIZE_MD}`;
  const current = (href: string) => (href === pathname ? ('page' as const) : undefined);

  return (
    <header
      className={cn(
        'relative z-30 mx-auto w-full max-w-[1440px] px-5 md:px-10 xl:px-[72px] print:hidden',
        night &&
          'text-white [&_a]:[text-shadow:0_1px_12px_rgb(8_10_44/0.8)] [&_a]:focus-visible:outline-white',
      )}
    >
      <div className="flex h-[89px] items-center justify-between gap-6 xl:h-[107px]">
        <Link
          href="/"
          aria-label="Aeron home"
          className="rounded-lg font-hand text-[42px] leading-none xl:text-[48px]"
        >
          Aeron
        </Link>

        <nav aria-label="Primary" className="hidden lg:block">
          <ul className="flex items-center gap-1 xl:gap-3">
            {links.map(({ href, label, name, badge }) => (
              <li key={href}>
                <Link
                  href={href}
                  aria-label={name}
                  aria-current={current(href)}
                  className="group flex h-11 max-w-[200px] items-center gap-2 rounded-field px-3 text-lg font-bold"
                >
                  <span className="truncate py-1 group-hover:overflow-visible group-hover:red-line group-aria-[current=page]:overflow-visible group-aria-[current=page]:red-line">
                    {label}
                  </span>
                  {badge ? <Badge count={badge} testId="unread-badge" /> : null}
                </Link>
              </li>
            ))}
            <li className="ml-2">
              {me ? (
                <button type="button" onClick={() => signOut.mutate()} className={quiet}>
                  Sign out
                </button>
              ) : (
                <Link href="/sign-in" className={`${BUTTON_PRIMARY} ${SIZE_MD}`}>
                  Sign in
                </Link>
              )}
            </li>
          </ul>
        </nav>

        <button
          ref={menuButton}
          type="button"
          aria-expanded={open}
          aria-controls="mobile-nav"
          onClick={() => setOpen((value) => !value)}
          className={`${quiet} lg:hidden`}
        >
          {open ? 'Close' : 'Menu'}
        </button>
      </div>

      {open && (
        <nav
          id="mobile-nav"
          aria-label="Primary"
          className={`${POPOVER} absolute inset-x-5 top-[80px] [text-shadow:none] md:inset-x-10 lg:hidden [&_a]:[text-shadow:none] [&_a]:focus-visible:outline-scarf`}
        >
          <ul className="flex flex-col">
            {[...links, ...(me ? [] : [{ href: '/sign-in', label: 'Sign in' } as NavLink])].map(
              ({ href, label, name, badge }) => (
                <li key={href}>
                  <Link
                    href={href}
                    aria-label={name}
                    aria-current={current(href)}
                    onClick={() => setOpen(false)}
                    className="group flex h-12 items-center gap-2 rounded-field px-4 text-lg font-bold"
                  >
                    <span className="group-hover:red-line group-aria-[current=page]:red-line">
                      {label}
                    </span>
                    {badge ? <Badge count={badge} /> : null}
                  </Link>
                </li>
              ),
            )}
            {me && (
              <li className="line-top mt-3 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    signOut.mutate();
                  }}
                  className={`${BUTTON_QUIET} ${SIZE_MD} w-full`}
                >
                  Sign out
                </button>
              </li>
            )}
          </ul>
        </nav>
      )}
    </header>
  );
}

function Badge({ count, testId }: { count: number; testId?: string }) {
  return (
    <span
      data-testid={testId}
      className="grid h-6 min-w-6 place-items-center rounded-full bg-scarf bg-[url(/sketch/spot.webp)] bg-size-[100%_100%] px-1.5 font-sans text-xs leading-none font-bold text-white [text-shadow:none]"
    >
      {count}
    </span>
  );
}
