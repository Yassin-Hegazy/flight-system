'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { type ReactNode, useEffect } from 'react';
import { AreaNav } from '@/components/area-nav';
import { INK_LINK, PageHeading } from '@/components/page-parts';
import { useMe } from '@/lib/auth';

const LINKS = [
  { href: '/admin', label: 'Dashboard' },
  { href: '/admin/flights', label: 'Flights' },
  { href: '/admin/airports', label: 'Airports' },
  { href: '/admin/audit', label: 'Audit trail' },
  { href: '/admin/admins', label: 'Admin users' },
];

export const AdminNav = () => <AreaNav label="Administration" links={LINKS} />;

/**
 * The admin pages are for a signed-in administrator. Nobody signed in is sent to sign in and
 * back; a traveler is told the area is not theirs. The API checks the role again on every call.
 */
export function AdminGate({ children }: { children: ReactNode }) {
  const me = useMe();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (me === null) router.replace(`/sign-in?next=${encodeURIComponent(pathname)}`);
  }, [me, pathname, router]);

  if (me && me.role !== 'ADMIN') {
    return (
      <>
        <PageHeading
          title="For administrators only"
          hint={`You are signed in as ${me.name}, a traveler. This area is for Aeron administrators.`}
        />
        <div>
          <Link href="/" className={INK_LINK}>
            Back to Aeron
          </Link>
        </div>
      </>
    );
  }
  // Rendered but hidden until the account is known, so Next can still check the segment.
  return (
    <>
      {!me && <p role="status">Checking your access…</p>}
      <div className={me ? 'contents' : 'hidden'}>{children}</div>
    </>
  );
}
