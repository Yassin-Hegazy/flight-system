import { PageHeading } from '@/components/page-parts';
import { EmailPreferences, InboxView } from './inbox-view';

export default function NotificationsPage() {
  return (
    <>
      <PageHeading title="Notifications" />
      <InboxView />
      <EmailPreferences />
    </>
  );
}
