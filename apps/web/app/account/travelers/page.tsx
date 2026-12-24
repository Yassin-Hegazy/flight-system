import { PageHeading } from '@/components/page-parts';
import { TravelersView } from './travelers-view';

export default function TravelersPage() {
  return (
    <>
      <PageHeading title="The people you fly with" />
      <TravelersView />
    </>
  );
}
