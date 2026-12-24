'use client';

import { usePathname, useRouter } from 'next/navigation';
import { type ReactNode, useEffect } from 'react';
import { AreaNav } from '@/components/area-nav';
import { useMe } from '@/lib/auth';

const LINKS = [
  { href: '/account', label: 'Account settings' },
  { href: '/account/travelers', label: 'Saved travelers' },
  { href: '/bookings', label: 'My bookings' },
  { href: '/account/notifications', label: 'Notifications' },
];

export const AccountNav = () => <AreaNav label="Account" links={LINKS} />;

/** The account pages are for a signed-in traveler; anyone else is sent to sign in and back. */
export function AccountGate({ children }: { children: ReactNode }) {
  const me = useMe();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (me === null) router.replace(`/sign-in?next=${encodeURIComponent(pathname)}`);
  }, [me, pathname, router]);
  // The page is always rendered, only hidden until the account is known, so Next can still
  // check the segment for instant navigation.
  return (
    <>
      {!me && <p role="status">Loading your account…</p>}
      <div className={me ? 'contents' : 'hidden'}>{children}</div>
    </>
  );
}
