'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { Field, INPUT_CLASS } from '@/app/search/field';
import { FormAlert, SUBMIT_CLASS } from '@/components/auth-card';
import {
  BUTTON_DANGER,
  BUTTON_QUIET,
  CARD,
  HEADING,
  LABEL,
  SIZE_LG,
  SIZE_MD,
} from '@/components/ui';
import { addTraveler, removeTraveler, updateTraveler } from '@/lib/account-api';
import { errorMessage, fieldErrorsOf, formText } from '@/lib/api';
import { listSavedTravelers, type SavedTraveler } from '@/lib/booking-api';

const KEY = ['saved-travelers'];
const QUIET = `${BUTTON_QUIET} ${SIZE_MD}`;

/** "Omar Hassan" → ["Omar", "Hassan"]: the API keeps one name, first name then last. */
function split(name: string): [string, string] {
  const space = name.indexOf(' ');
  return space < 0 ? [name, ''] : [name.slice(0, space), name.slice(space + 1)];
}

/** Saved travelers: list, add, edit and remove (US-USR-06). */
export function TravelersView() {
  const travelers = useQuery({ queryKey: KEY, queryFn: listSavedTravelers, retry: false });
  const [editing, setEditing] = useState<SavedTraveler | null>(null);

  if (travelers.isPending) return <p role="status">Loading your travelers…</p>;
  if (travelers.isError) return <FormAlert message={errorMessage(travelers.error)} />;

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <section aria-label="Your saved travelers" className={`${CARD} flex flex-col gap-4`}>
        <p className={LABEL}>{travelers.data.length} of 10 saved</p>
        {travelers.data.length === 0 ? (
          <p className="text-base font-bold">No saved travelers yet.</p>
        ) : (
          <ul aria-label="Saved travelers" className="flex flex-col gap-3">
            {travelers.data.map((traveler) => (
              <Row key={traveler.id} traveler={traveler} onEdit={() => setEditing(traveler)} />
            ))}
          </ul>
        )}
        <p className="rounded-inset bg-cream p-4 text-[15px] text-ink-soft">
          A saved traveler fills in passenger details when you book. Editing one never changes an
          existing booking.
        </p>
      </section>
      <TravelerForm key={editing?.id ?? 'new'} editing={editing} onDone={() => setEditing(null)} />
    </div>
  );
}

function Row({ traveler, onEdit }: { traveler: SavedTraveler; onEdit: () => void }) {
  const client = useQueryClient();
  const [asking, setAsking] = useState(false);
  const remove = useMutation({
    mutationFn: () => removeTraveler(traveler.id),
    onSuccess: () => client.invalidateQueries({ queryKey: KEY }),
  });
  const initials = split(traveler.name)
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase();

  return (
    <li className="flex flex-col gap-3 rounded-inset border border-line bg-sheet p-4">
      <div className="flex items-center gap-4">
        <span
          aria-hidden="true"
          className="night grid size-[52px] shrink-0 place-items-center rounded-full font-story text-lg font-semibold text-white"
        >
          {initials}
        </span>
        <div className="min-w-0">
          <p className="truncate font-story text-xl font-semibold">{traveler.name}</p>
          <p className={LABEL}>Born {traveler.dateOfBirth}</p>
        </div>
      </div>
      <FormAlert message={remove.isError ? errorMessage(remove.error) : null} />
      <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-3">
        {asking ? (
          <>
            <button
              type="button"
              onClick={() => remove.mutate()}
              disabled={remove.isPending}
              className={`${BUTTON_DANGER} ${SIZE_MD}`}
            >
              Yes, remove {traveler.name}
            </button>
            <button type="button" onClick={() => setAsking(false)} className={QUIET}>
              Keep
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onEdit}
              aria-label={`Edit ${traveler.name}`}
              className={QUIET}
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => setAsking(true)}
              aria-label={`Remove ${traveler.name}`}
              className={QUIET}
            >
              Remove
            </button>
          </>
        )}
      </div>
    </li>
  );
}

function TravelerForm({ editing, onDone }: { editing: SavedTraveler | null; onDone: () => void }) {
  const client = useQueryClient();
  const [first, last] = editing ? split(editing.name) : ['', ''];
  const save = useMutation({
    mutationFn: (input: { name: string; dateOfBirth: string }) =>
      editing ? updateTraveler(editing.id, input) : addTraveler(input),
    onSuccess: () => client.invalidateQueries({ queryKey: KEY }),
  });
  const errors = fieldErrorsOf(save.error);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const name =
      `${formText(data, 'firstName').trim()} ${formText(data, 'lastName').trim()}`.trim();
    save.mutate(
      { name, dateOfBirth: formText(data, 'dateOfBirth') },
      {
        onSuccess: () => {
          form.reset();
          onDone();
        },
      },
    );
  };

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label={editing ? 'Edit traveler' : 'Add a traveler'}
      className={`${CARD} flex flex-col gap-5`}
    >
      <h2 className={HEADING}>{editing ? `Update ${editing.name}` : 'Add a traveler'}</h2>
      <FormAlert
        message={
          save.isError && !errors.name && !errors.dateOfBirth ? errorMessage(save.error) : null
        }
      />
      <div className="flex flex-col gap-5">
        <Field id="tr-first" label="First name">
          {(control) => (
            <input
              {...control}
              name="firstName"
              type="text"
              autoComplete="off"
              defaultValue={first}
              className={INPUT_CLASS}
            />
          )}
        </Field>
        {/* The API checks the two names as one, so its message sits under the second of them. */}
        <Field id="tr-last" label="Last name" error={errors.name}>
          {(control) => (
            <input
              {...control}
              name="lastName"
              type="text"
              autoComplete="off"
              defaultValue={last}
              className={INPUT_CLASS}
            />
          )}
        </Field>
        <Field id="tr-birth" label="Date of birth" error={errors.dateOfBirth}>
          {(control) => (
            <input
              {...control}
              name="dateOfBirth"
              type="date"
              defaultValue={editing?.dateOfBirth ?? ''}
              className={INPUT_CLASS}
            />
          )}
        </Field>
      </div>
      <button type="submit" disabled={save.isPending} className={SUBMIT_CLASS}>
        {save.isPending ? 'Saving…' : 'Save traveler'}
      </button>
      {editing && (
        <button type="button" onClick={onDone} className={`${BUTTON_QUIET} ${SIZE_LG}`}>
          Cancel edit
        </button>
      )}
    </form>
  );
}
