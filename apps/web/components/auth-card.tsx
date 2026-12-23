import type { ReactNode } from 'react';
import { Sky } from './sky';
import { BUTTON_PRIMARY, CARD, SIZE_LG } from './ui';

/** A form's submit button: the view's one primary action, full width. */
export const SUBMIT_CLASS = `${BUTTON_PRIMARY} ${SIZE_LG} w-full`;

/** The frame shared by the sign-in and register pages: the title in the sky, the form on a sheet. */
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
      <Sky title={title} hint={hint} className="max-w-[640px] md:px-5 md:pb-52 xl:px-5" />
      <div className="relative mx-auto -mt-12 w-full max-w-[640px] px-5 pb-24 md:-mt-32">
        <div className={CARD}>{children}</div>
      </div>
    </main>
  );
}

/** An error that belongs to no single field, announced when it appears. */
export function FormAlert({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="rounded-field border border-danger bg-sheet p-3 text-sm font-semibold text-danger"
    >
      {message}
    </p>
  );
}
