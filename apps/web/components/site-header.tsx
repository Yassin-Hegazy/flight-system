'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { listNotifications } from '@/lib/account-api';
import { type Me, useMe, useSignOut } from '@/lib/auth';
import { cn } from '@/lib/utils';

// Only screens that exist are linked; account and trips links join as their screens are built.
interface NavLink {
  href: string;
  label: string;
  /** The accessible name, when the visible label is not enough. */
  name?: string;
  /** A count shown beside the label. */
  badge?: number;
}

const LINKS: NavLink[] = [
  { href: '/', label: 'Explore' },
  { href: '/search', label: 'Flights' },
  { href: '/#destinations', label: 'Destinations' },
];

/** `light`: for the night sky behind the landing page's header. */
export function Brand({ light = false }: { light?: boolean }) {
  return (
    <span className="flex items-center">
      <span aria-hidden="true" className="mr-2 flex gap-[5px]">
        <span className="size-3 rounded-full bg-pink" />
        <span className={cn('size-3 rounded-full', light ? 'bg-mist' : 'bg-navy')} />
        <span className="size-3 rounded-full bg-white" />
      </span>
      <span
        className={cn(
          'text-[30px] leading-none font-extrabold sm:text-[34px]',
          light ? 'text-white' : 'text-navy',
        )}
      >
        aeron.
      </span>
      <span
        className={cn(
          'ml-7 hidden text-[10px] leading-none font-bold min-[1400px]:inline',
          light ? 'text-teal' : 'text-navy-soft',
        )}
      >
        FLY MORE. WORRY LESS.
      </span>
    </span>
  );
}

/** The signed-in links: an administrator also gets the admin area. */
function signedInLinks(me: Me, unread: number): NavLink[] {
  return [
    LINKS[0],
    LINKS[1],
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

  const home = pathname === '/';
  const current = (href: string) => (href === pathname ? ('page' as const) : undefined);

  return (
    <header className="relative z-30 print:hidden mx-auto w-full max-w-[1440px] px-5 md:px-10 xl:px-[72px]">
      <div className="flex h-[88px] items-center justify-between gap-6 xl:h-[106px]">
        <Link href="/" aria-label="aeron home" className="rounded-lg">
          <Brand light={home} />
        </Link>

        <nav aria-label="Primary" className="hidden lg:block">
          <ul
            className={cn(
              'flex items-center gap-[7px] rounded-full px-3 py-[11px]',
              // On the landing page the sky is the background, so the links sit straight on it.
              home
                ? '[&_a]:!text-white [&_a[aria-current=page]]:!bg-white/15 [&_a[href="/sign-in"]]:!bg-[#d8281f]'
                : 'bg-navy',
            )}
          >
            {links.map(({ href, label, name, badge }) => (
              <li key={href}>
                <Link
                  href={href}
                  aria-label={name}
                  aria-current={current(href)}
                  className="flex h-11 max-w-[170px] items-center gap-2 rounded-full px-5 text-[13px] font-bold text-teal transition-colors hover:text-white focus-visible:outline-teal aria-[current=page]:bg-white aria-[current=page]:text-navy"
                >
                  <span className="truncate">{label}</span>
                  {badge ? (
                    <span
                      data-testid="unread-badge"
                      className="grid h-5 min-w-5 place-items-center rounded-full bg-pink px-1.5 text-[11px] leading-none text-navy"
                    >
                      {badge}
                    </span>
                  ) : null}
                </Link>
              </li>
            ))}
            {me ? (
              <>
                <li>
                  <button
                    type="button"
                    onClick={() => signOut.mutate()}
                    className="flex h-11 cursor-pointer items-center rounded-full bg-teal px-6 text-xs font-bold text-navy transition-colors hover:bg-white"
                  >
                    Sign out
                  </button>
                </li>
              </>
            ) : (
              <li>
                <Link
                  href="/sign-in"
                  className="flex h-11 items-center gap-2 rounded-full bg-teal px-7 text-xs font-bold text-navy transition-colors hover:bg-white"
                >
                  Sign in
                  <span aria-hidden="true">↗</span>
                </Link>
              </li>
            )}
          </ul>
        </nav>

        <button
          ref={menuButton}
          type="button"
          aria-expanded={open}
          aria-controls="mobile-nav"
          onClick={() => setOpen((value) => !value)}
          className="flex h-12 cursor-pointer items-center rounded-full bg-navy px-5 text-xs font-bold text-teal lg:hidden"
        >
          {open ? 'Close' : 'Menu'}
        </button>
      </div>

      <div aria-hidden="true" className={cn('h-px', home ? 'bg-transparent' : 'bg-mist')} />

      {open && (
        <nav
          id="mobile-nav"
          aria-label="Primary"
          className="absolute inset-x-5 top-[80px] rounded-3xl bg-navy p-3 shadow-[0_24px_60px_-20px_rgb(7_45_80/0.6)] md:inset-x-10 lg:hidden"
        >
          <ul className="flex flex-col gap-1">
            {[...links, ...(me ? [] : [{ href: '/sign-in', label: 'Sign in' } as NavLink])].map(
              ({ href, label, name, badge }) => (
                <li key={href}>
                  <Link
                    href={href}
                    aria-label={name}
                    aria-current={current(href)}
                    onClick={() => setOpen(false)}
                    className={cn(
                      'flex h-12 items-center rounded-2xl px-4 text-sm font-bold text-teal hover:bg-white/5',
                      'aria-[current=page]:bg-white aria-[current=page]:text-navy',
                    )}
                  >
                    {label}
                    {badge ? (
                      <span className="ml-2 rounded-full bg-pink px-2 text-xs text-navy">
                        {badge}
                      </span>
                    ) : null}
                  </Link>
                </li>
              ),
            )}
            {me && (
              <li className="flex items-center justify-between gap-3 px-4 pt-2">
                <span className="truncate text-sm font-bold text-mist">Signed in</span>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    signOut.mutate();
                  }}
                  className="h-11 cursor-pointer rounded-full bg-teal px-5 text-xs font-bold text-navy"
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
