'use client';

import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { AirportInput } from '@/app/search/airport-input';
import { Field } from '@/app/search/field';
import { useAirportCodes } from '@/app/search/use-airport-codes';
import { BUTTON_SECONDARY, CARD, HEADING, SIZE_MD } from '@/components/ui';

/** Any city that is not in the pictures, by name or code. */
export function AnotherCity() {
  const router = useRouter();
  const [problem, setProblem] = useState<string>();
  const readAirports = useAirportCodes();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { codes, problems } = await readAirports(new FormData(event.currentTarget), {
      destination: 'Type a city or an airport code.',
    });
    setProblem(problems.destination);
    if (codes.destination) router.push(`/search?${new URLSearchParams(codes)}`);
  };

  return (
    <form
      onSubmit={(event) => void submit(event)}
      noValidate
      aria-labelledby="another-city"
      className={`${CARD} mx-auto flex w-full max-w-[720px] flex-col gap-5`}
    >
      <div>
        <h2 id="another-city" className={HEADING}>
          Another city
        </h2>
        <p className="mt-2 text-lg text-ink-soft">Not in the pictures? We probably fly there.</p>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <Field id="another-destination" label="City or airport" error={problem} className="flex-1">
          {(control) => <AirportInput {...control} name="destination" defaultValue="" />}
        </Field>
        <button type="submit" className={`${BUTTON_SECONDARY} ${SIZE_MD} sm:mt-[32px]`}>
          See flights
        </button>
      </div>
    </form>
  );
}
