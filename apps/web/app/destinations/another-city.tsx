'use client';

import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { AirportInput } from '@/app/search/airport-input';
import { Field } from '@/app/search/field';
import { BUTTON_SECONDARY, CARD, HEADING, SIZE_MD } from '@/components/ui';
import { formText } from '@/lib/api';

/** Any city that is not in the pictures, by name or code. */
export function AnotherCity() {
  const router = useRouter();
  const [missing, setMissing] = useState(false);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const destination = formText(new FormData(event.currentTarget), 'destination').trim();
    setMissing(!destination);
    if (!destination) return;
    router.push(`/search?${new URLSearchParams({ destination: destination.toUpperCase() })}`);
  };

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby="another-city"
      className={`${CARD} mx-auto flex w-full max-w-[720px] flex-col gap-5`}
    >
      <div>
        <h2 id="another-city" className={HEADING}>
          Another city
        </h2>
        <p className="mt-2 text-base text-ink-soft">Not in the pictures? We probably fly there.</p>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <Field
          id="another-destination"
          label="City or airport"
          error={missing ? 'Type a city or an airport code.' : undefined}
          className="flex-1"
        >
          {(control) => <AirportInput {...control} name="destination" defaultValue="" />}
        </Field>
        <button type="submit" className={`${BUTTON_SECONDARY} ${SIZE_MD} sm:mt-[26px]`}>
          See flights
        </button>
      </div>
    </form>
  );
}
