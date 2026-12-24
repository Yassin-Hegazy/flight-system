import { PageHeading } from '@/components/page-parts';
import { AirportsView } from './airports-view';

export default function AdminAirportsPage() {
  return (
    <>
      <PageHeading title="Airports" />
      <AirportsView />
    </>
  );
}
