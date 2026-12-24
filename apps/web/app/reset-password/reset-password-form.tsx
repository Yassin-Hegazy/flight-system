'use client';

import Link from 'next/link';
import type { FormEvent } from 'react';
import { Field, INPUT_CLASS } from '@/app/search/field';
import { FormAlert, SUBMIT_CLASS } from '@/components/auth-card';
import { TEXT_LINK } from '@/components/ui';
import { ApiError, errorMessage, fieldErrorsOf, formText } from '@/lib/api';
import { useResetPassword } from '@/lib/auth';

/** The secret in the emailed link. It comes after "#", so the browser never sends it by itself. */
const tokenInAddress = () => new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '';

export function ResetPasswordForm() {
  const reset = useResetPassword();
  const errors = fieldErrorsOf(reset.error);
  const badLink = reset.error instanceof ApiError && reset.error.body.code === 'RESET_LINK_INVALID';

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const password = formText(new FormData(event.currentTarget), 'password');
    reset.mutate({ token: tokenInAddress(), password });
  };

  if (reset.isSuccess) {
    return (
      <div className="flex flex-col gap-5">
        <p role="status" className="text-lg">
          Your password is changed, and every device is signed out.
        </p>
        <Link href="/sign-in" className={SUBMIT_CLASS}>
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate aria-label="Reset password" className="flex flex-col gap-5">
      <FormAlert message={reset.isError && !errors.password ? errorMessage(reset.error) : null} />
      {badLink && (
        <p className="text-lg">
          <Link href="/forgot-password" className={TEXT_LINK}>
            Send me a new link
          </Link>
        </p>
      )}
      <Field
        id="password"
        label="New password"
        error={errors.password}
        hint="At least 10 characters."
      >
        {(control) => (
          <input
            {...control}
            name="password"
            type="password"
            autoComplete="new-password"
            className={INPUT_CLASS}
          />
        )}
      </Field>
      <button type="submit" disabled={reset.isPending} className={SUBMIT_CLASS}>
        {reset.isPending ? 'Saving…' : 'Save the new password'}
      </button>
    </form>
  );
}
