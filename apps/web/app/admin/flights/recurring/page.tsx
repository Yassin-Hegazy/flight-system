import { PageHeading } from '@/components/page-parts';
import { RecurringForm } from './recurring-form';

export default function RecurringFlightsPage() {
  return (
    <>
      <PageHeading
        title="Recurring flights"
        hint="Schedule the same flight on chosen weekdays between two dates, up to 90 days apart. The whole series is created together, or not at all."
      />
      <RecurringForm />
    </>
  );
}
