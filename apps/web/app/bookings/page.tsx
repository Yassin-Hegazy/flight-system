import type { Metadata } from 'next';
import { PAGE } from '@/components/page-parts';
import { Sky } from '@/components/sky';
import { BookingsList } from './bookings-list';

export const metadata: Metadata = { title: 'My trips · Aeron' };

export default function BookingsPage() {
  return (
    <main className="flex-1">
      <Sky
        hour="dusk"
        title="My trips"
        hint="Where you are going, and everywhere you have been."
        narrow
      />
      <div className={PAGE}>
        <BookingsList />
      </div>
    </main>
  );
}
