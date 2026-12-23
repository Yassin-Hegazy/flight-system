import { PageHeading } from '@/components/page-parts';
import { CARD_DARK, HEADING } from '@/components/ui';
import { CreateAdministratorForm } from './create-administrator-form';

const SCOPE = [
  'Manage flights and fares',
  'Maintain airport records',
  'Review administrative audit logs',
  'Create other administrators',
];

export default function AdminUsersPage() {
  return (
    <>
      <PageHeading
        title="Administrators"
        hint="Give a trusted teammate an administrator account."
      />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_324px]">
        <CreateAdministratorForm />
        <aside aria-label="What administrators can do" className="flex flex-col gap-6">
          <section className={CARD_DARK}>
            <h2 className={HEADING}>What administrators can do</h2>
            <ul className="mt-5 flex flex-col gap-3">
              {SCOPE.map((item) => (
                <li key={item} className="text-[15px] font-medium">
                  {item}
                </li>
              ))}
            </ul>
          </section>
          <section className="rounded-card bg-blush p-6">
            <h2 className="font-story text-[22px] font-semibold">No invitations yet</h2>
            <p className="mt-2 text-[15px]">
              The account is created directly. There is no admin directory, invitation flow or role
              editor yet, so share the initial password safely and ask them to change it.
            </p>
          </section>
        </aside>
      </div>
    </>
  );
}
