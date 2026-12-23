'use client';

import { type FormEvent, useEffect, useRef, useState } from 'react';
import { AirportInput } from './airport-input';
import { RAIL, RAIL_BUTTON, RAIL_CELL, RAIL_CONTROL, RAIL_LABEL, RailCell } from './field';

/** The query parameters the form owns. Filters, sort and pages belong to the results. */
const FORM_PARAMS = [
  'origin',
  'destination',
  'date',
  'dateFrom',
  'dateTo',
  'returnDate',
  'adults',
  'children',
  'infants',
  'cabin',
];
/** A new trip starts with no filters and on the first page. */
const RESET_PARAMS = [
  'maxTotal',
  'departFrom',
  'departTo',
  'airlines',
  'connections',
  'page',
  'outboundPage',
  'inboundPage',
];
const PARTY_FIELDS = ['adults', 'children', 'infants', 'cabin'];

interface SearchFormProps {
  params: URLSearchParams;
  errors: Record<string, string>;
  pending: boolean;
  onSearch: (next: URLSearchParams) => void;
}

/** Builds the next URL from the form. Empty fields are left out, so the API applies its defaults. */
function nextParams(form: HTMLFormElement, current: URLSearchParams): URLSearchParams {
  const data = new FormData(form);
  const next = new URLSearchParams(current);
  for (const name of [...FORM_PARAMS, ...RESET_PARAMS, 'dates']) next.delete(name);
  for (const name of FORM_PARAMS) {
    const value = data.get(name);
    if (typeof value !== 'string' || value.trim() === '') continue;
    const text = value.trim();
    next.set(name, ['origin', 'destination'].includes(name) ? text.toUpperCase() : text);
  }
  return next;
}

/**
 * The search box over the results: one sheet with From, To, the dates and the travelers, and the
 * button. Errors from the API are shown inside their cell. A link with `dates=flexible` opens it on
 * a range of days.
 */
export function SearchForm({ params, errors, pending, onSearch }: SearchFormProps) {
  const value = (name: string, fallback = '') => params.get(name) ?? fallback;
  const [flexible, setFlexible] = useState(
    params.has('dateFrom') || params.get('dates') === 'flexible',
  );

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSearch(nextParams(event.currentTarget, params));
  };

  return (
    <form onSubmit={submit} noValidate aria-label="Search flights" className="flex flex-col gap-3">
      <div className={RAIL}>
        <div className="flex flex-col lg:flex-1 lg:flex-row">
          <RailCell id="origin" label="From" error={errors.origin}>
            {(control) => (
              <AirportInput
                {...control}
                name="origin"
                defaultValue={value('origin')}
                className={`${RAIL_CONTROL} uppercase placeholder:normal-case`}
              />
            )}
          </RailCell>
          <RailCell id="destination" label="To" error={errors.destination}>
            {(control) => (
              <AirportInput
                {...control}
                name="destination"
                defaultValue={value('destination')}
                className={`${RAIL_CONTROL} uppercase placeholder:normal-case`}
              />
            )}
          </RailCell>
          {flexible ? (
            <>
              <RailCell id="dateFrom" label="From date" error={errors.dateFrom}>
                {(control) => (
                  <input
                    {...control}
                    name="dateFrom"
                    type="date"
                    defaultValue={value('dateFrom', value('date'))}
                    className={RAIL_CONTROL}
                  />
                )}
              </RailCell>
              <RailCell id="dateTo" label="To date (max 7 days)" error={errors.dateTo}>
                {(control) => (
                  <input
                    {...control}
                    name="dateTo"
                    type="date"
                    defaultValue={value('dateTo', value('dateFrom', value('date')))}
                    className={RAIL_CONTROL}
                  />
                )}
              </RailCell>
            </>
          ) : (
            <>
              <RailCell id="date" label="Departure date" error={errors.date}>
                {(control) => (
                  <input
                    {...control}
                    name="date"
                    type="date"
                    defaultValue={value('date', value('dateFrom'))}
                    className={RAIL_CONTROL}
                  />
                )}
              </RailCell>
              <RailCell id="returnDate" label="Return (optional)" error={errors.returnDate}>
                {(control) => (
                  <input
                    {...control}
                    name="returnDate"
                    type="date"
                    defaultValue={value('returnDate')}
                    className={RAIL_CONTROL}
                  />
                )}
              </RailCell>
            </>
          )}
          <Travelers params={params} errors={errors} />
        </div>
        <button type="submit" disabled={pending} className={RAIL_BUTTON}>
          {pending ? 'Searching…' : 'Search flights'}
        </button>
      </div>
      <button
        type="button"
        aria-pressed={flexible}
        onClick={() => setFlexible((value) => !value)}
        className="cursor-pointer self-start rounded-full px-2 py-1 text-[15px] font-semibold text-white underline decoration-white/60 decoration-2 underline-offset-4 [text-shadow:0_1px_12px_rgb(8_10_44/0.9)] hover:decoration-white focus-visible:outline-white"
      >
        {flexible ? 'Use exact dates' : 'Flexible dates ±'}
      </button>
    </form>
  );
}

const PARTY = [
  { name: 'adults', label: 'Adults', hint: '12 years and over', fallback: '1' },
  { name: 'children', label: 'Children', hint: '2 to 11 years', fallback: '0' },
  { name: 'infants', label: 'Infants', hint: 'Under 2, on a lap', fallback: '0' },
];
const PANEL_INPUT =
  'h-10 w-16 rounded-field border border-input bg-sheet px-2 text-center text-sm font-bold ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ' +
  'aria-invalid:border-destructive';

/**
 * The travelers cell: a button opening a small panel with the party and the cabin. The panel is
 * hidden, never removed, so its fields are always sent with the form.
 */
function Travelers({
  params,
  errors,
}: {
  params: URLSearchParams;
  errors: Record<string, string>;
}) {
  const failed = PARTY_FIELDS.some((name) => errors[name]);
  const [open, setOpen] = useState(failed);
  const cell = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const total = PARTY.reduce(
    (sum, { name, fallback }) => sum + (Number(params.get(name) ?? fallback) || 0),
    0,
  );
  const cabin = params.get('cabin') === 'BUSINESS' ? 'Business' : 'Economy';

  useEffect(() => {
    if (!open) return;
    // Closing on click, not pointerdown: on a phone the open panel sits above the Search button,
    // so closing it on pointerdown moves the button before the tap ends and the tap misses.
    const onOutside = (event: MouseEvent) => {
      if (!cell.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener('click', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={cell} className={RAIL_CELL}>
      <span id="travelers-label" className={RAIL_LABEL}>
        Travelers
      </span>
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls="travelers-panel"
        aria-labelledby="travelers-label travelers-value"
        onClick={() => setOpen((value) => !value)}
        className={`${RAIL_CONTROL} cursor-pointer truncate text-left`}
      >
        <span id="travelers-value">
          {total} · {cabin}
        </span>
      </button>
      {failed && <p className="text-[13px] font-semibold text-danger">Check the travelers.</p>}
      <div
        id="travelers-panel"
        role="group"
        aria-label="Travelers and cabin"
        hidden={!open}
        className="mt-2 flex-col gap-4 rounded-card border border-line bg-sheet p-5 shadow-float [&:not([hidden])]:flex lg:absolute lg:top-full lg:right-0 lg:z-40 lg:w-[320px]"
      >
        {PARTY.map(({ name, label, hint, fallback }) => (
          <div key={name} className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor={name}>
                <span className="block text-sm font-bold text-ink">{label}</span>
                <span className="block text-xs font-medium text-ink-soft">{hint}</span>
              </label>
              <input
                id={name}
                name={name}
                type="number"
                inputMode="numeric"
                min={0}
                max={9}
                defaultValue={params.get(name) ?? fallback}
                aria-invalid={errors[name] ? true : undefined}
                aria-describedby={errors[name] ? `${name}-error` : undefined}
                className={PANEL_INPUT}
              />
            </div>
            {errors[name] && (
              <p id={`${name}-error`} className="text-xs font-semibold text-danger">
                {errors[name]}
              </p>
            )}
          </div>
        ))}
        <div className="flex flex-col gap-2">
          <label htmlFor="cabin" className="text-sm font-bold text-ink">
            Cabin
          </label>
          <select
            id="cabin"
            name="cabin"
            defaultValue={params.get('cabin') ?? 'ECONOMY'}
            className="h-11 rounded-field border border-input bg-sheet px-3 text-sm font-semibold text-ink"
          >
            <option value="ECONOMY">Economy</option>
            <option value="BUSINESS">Business</option>
          </select>
        </div>
      </div>
    </div>
  );
}
