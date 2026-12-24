import { PageHeading } from '@/components/page-parts';
import { CreateFlightForm } from './create-flight-form';

export default function NewFlightPage() {
  return (
    <>
      <PageHeading title="Create flight" />
      <CreateFlightForm />
    </>
  );
}
