'use client';

import Link from 'next/link';
import type { FormEvent } from 'react';
import { Field, INPUT_CLASS } from '@/app/search/field';
import { FormAlert, SUBMIT_CLASS } from '@/components/auth-card';
import { BUTTON_QUIET, SIZE_LG, TEXT_LINK } from '@/components/ui';
import { errorMessage, fieldErrorsOf, formText } from '@/lib/api';
import { useRequestPasswordReset } from '@/lib/auth';

export function ForgotPasswordForm() {
  const request = useRequestPasswordReset();
  const errors = fieldErrorsOf(request.error);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    request.mutate(formText(new FormData(event.currentTarget), 'email').trim());
  };

  if (request.isSuccess) {
    return (
      <div className="flex flex-col gap-5">
        {/* "If": whether an address has an account is nobody else's business. */}
        <p role="status" className="text-lg">
          If <strong className="break-words">{request.variables}</strong> has an account, a link is
          on its way there. It works once, for 30 minutes.
        </p>
        <p className="text-lg">Nothing after a few minutes? Look in the spam folder too.</p>
        <button
          type="button"
          onClick={() => request.reset()}
          className={`${BUTTON_QUIET} ${SIZE_LG} w-full`}
        >
          Ask again
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate aria-label="Forgot password" className="flex flex-col gap-5">
      <FormAlert message={request.isError && !errors.email ? errorMessage(request.error) : null} />
      <Field id="email" label="Email" error={errors.email} hint="The one you signed up with.">
        {(control) => (
          <input
            {...control}
            name="email"
            type="email"
            autoComplete="email"
            className={INPUT_CLASS}
          />
        )}
      </Field>
      <button type="submit" disabled={request.isPending} className={SUBMIT_CLASS}>
        {request.isPending ? 'Sending…' : 'Send the link'}
      </button>
      <p className="text-lg">
        Remembered it?{' '}
        <Link href="/sign-in" className={TEXT_LINK}>
          Sign in
        </Link>
      </p>
    </form>
  );
}
