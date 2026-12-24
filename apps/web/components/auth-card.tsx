import type { ReactNode } from 'react';
import { Sky } from './sky';
import { BUTTON_PRIMARY, CARD, SIZE_LG } from './ui';

/** A form's submit button: the view's one primary action, full width. */
export const SUBMIT_CLASS = `${BUTTON_PRIMARY} ${SIZE_LG} w-full`;

/** The frame shared by the pages for visitors who have no session yet: the title and the form, beside his drawing. */
export function AuthCard({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <main className="flex-1">
      <Sky title={title} hint={hint} beside narrow className="pb-14">
        <div className={`${CARD} mt-8 max-w-[520px]`}>{children}</div>
      </Sky>
    </main>
  );
}

/** A note in red pencil: an error that belongs to no single field, announced when it appears. */
export function FormAlert({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="drawn-alert p-3 px-4 text-base font-bold text-danger">
      {message}
    </p>
  );
}
