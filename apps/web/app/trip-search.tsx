'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, type MouseEvent as ClickEvent, useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { DEMO } from '@/components/page-parts';
import { POPOVER, TEXT_LINK } from '@/components/ui';
import { formText } from '@/lib/api';
import { AirportInput } from './search/airport-input';
import {
  INPUT_CLASS,
  RAIL,
  RAIL_BUTTON,
  RAIL_CELL,
  RAIL_CONTROL,
  RAIL_LABEL,
  RailCell,
} from './search/field';
import { useAirportCodes } from './search/use-airport-codes';

type Trip = 'round' | 'oneway';
type Party = { adults: number; children: number; infants: number };
type Cabin = 'ECONOMY' | 'BUSINESS';

const NO_AIRPORT = {
  origin: 'Choose where you are flying from.',
  destination: 'Choose where you are flying to.',
};
/** What a search needs, in the order of the page. */
const REQUIRED = ['origin', 'destination', 'date'];

/**
 * The landing page's search rail. It only collects the trip and hands it to /search as query
 * parameters, the same ones the API takes; the search itself, its errors and filters live there.
 */
export function TripSearch() {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [trip, setTrip] = useState<Trip>('round');
  const [party, setParty] = useState<Party>({ adults: 1, children: 0, infants: 0 });
  const [cabin, setCabin] = useState<Cabin>('ECONOMY');
  const [errors, setErrors] = useState<Record<string, string>>({});
  // The airport inputs keep their own text; swapping remounts them with each other's value.
  const [route, setRoute] = useState({ origin: '', destination: '', swaps: 0 });
  const swap = () => {
    const value = (id: string) => (document.getElementById(id) as HTMLInputElement).value;
    setRoute(({ swaps }) => ({
      origin: value('rail-destination'),
      destination: value('rail-origin'),
      swaps: swaps + 1,
    }));
  };

  const readAirports = useAirportCodes();
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const { codes, problems } = await readAirports(data, NO_AIRPORT);
    const date = formText(data, 'date');
    if (!date) problems.date = 'Choose a departure date.';
    setErrors(problems);
    const first = REQUIRED.find((name) => problems[name]);
    if (first) {
      document.getElementById(`rail-${first}`)?.focus();
      return;
    }

    const next = new URLSearchParams({ ...codes, date });
    const returnDate = formText(data, 'returnDate');
    if (trip === 'round' && returnDate) next.set('returnDate', returnDate);
    go(next);
  };

  const go = (next: URLSearchParams) => {
    for (const [name, count] of Object.entries(party)) next.set(name, String(count));
    next.set('cabin', cabin);
    router.push(`/search?${next.toString()}`);
  };

  /** The link opens the search with flexible dates on; what is already filled in goes along. */
  const flexible = async (event: ClickEvent) => {
    if (!form.current || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    const data = new FormData(form.current);
    const { codes } = await readAirports(data, NO_AIRPORT);
    const date = formText(data, 'date');
    go(new URLSearchParams({ dates: 'flexible', ...codes, ...(date && { date }) }));
  };

  return (
    <section id="search" aria-labelledby="search-title" className="relative scroll-mt-16">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <h2
          id="search-title"
          className="font-title text-[clamp(3.25rem,6vw,92px)] leading-[0.92] font-bold"
        >
          Where to next?
        </h2>
        <TripToggle value={trip} onChange={setTrip} />
      </div>

      <form
        ref={form}
        noValidate
        onSubmit={(event) => void submit(event)}
        aria-label="Find a flight"
        className={cn(RAIL, 'mt-8')}
      >
        <div className="flex flex-col lg:flex-1 lg:flex-row">
          <RailCell id="rail-origin" label="From" error={errors.origin} className="lg:pr-9">
            {(control) => (
              <>
                <AirportInput
                  key={route.swaps}
                  {...control}
                  name="origin"
                  defaultValue={route.origin}
                  className={RAIL_CONTROL}
                />
                <button
                  type="button"
                  onClick={swap}
                  aria-label="Swap origin and destination"
                  className="absolute right-2 bottom-[-30px] z-30 size-12 cursor-pointer rounded-full bg-sheet bg-[url(/sketch/swap.webp)] bg-contain bg-center transition-transform hover:rotate-6 max-lg:rotate-90 lg:top-1/2 lg:right-[-24px] lg:bottom-auto lg:-translate-y-1/2"
                />
              </>
            )}
          </RailCell>
          <RailCell
            id="rail-destination"
            label="To"
            error={errors.destination}
            // Clear of the swap button.
            className="lg:pl-9"
          >
            {(control) => (
              <AirportInput
                key={route.swaps}
                {...control}
                name="destination"
                defaultValue={route.destination}
                className={RAIL_CONTROL}
              />
            )}
          </RailCell>
          <RailCell id="rail-date" label="Depart" error={errors.date}>
            {(control) => <input {...control} name="date" type="date" className={RAIL_CONTROL} />}
          </RailCell>
          {trip === 'round' ? (
            <RailCell id="rail-return" label="Return">
              {(control) => (
                <input {...control} name="returnDate" type="date" className={RAIL_CONTROL} />
              )}
            </RailCell>
          ) : (
            <div className={RAIL_CELL}>
              <span className={RAIL_LABEL}>Return</span>
              <button
                type="button"
                onClick={() => setTrip('round')}
                className={`${RAIL_CONTROL} cursor-pointer text-left`}
              >
                Add a return
              </button>
            </div>
          )}
          <Travelers party={party} cabin={cabin} onParty={setParty} onCabin={setCabin} />
        </div>

        <button type="submit" className={RAIL_BUTTON}>
          Search flights
        </button>
      </form>
      <p className="mt-7 text-lg text-ink-soft">
        Not sure of the day? John never knew it either.{' '}
        <Link
          href="/search?dates=flexible"
          onClick={(event) => void flexible(event)}
          className={`${TEXT_LINK} text-ink`}
        >
          Search flights with flexible dates
        </Link>
      </p>
      <p className="mt-3 text-lg text-ink-soft">{DEMO}</p>
    </section>
  );
}

function TripToggle({ value, onChange }: { value: Trip; onChange: (trip: Trip) => void }) {
  const options: { value: Trip; label: string }[] = [
    { value: 'round', label: 'Round trip' },
    { value: 'oneway', label: 'One way' },
  ];
  return (
    <div
      role="radiogroup"
      aria-label="Trip type"
      className="flex items-center gap-6 self-start pl-2 lg:self-auto lg:pr-3"
    >
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => {
              if (!event.key.startsWith('Arrow')) return;
              event.preventDefault();
              onChange(value === 'round' ? 'oneway' : 'round');
              event.currentTarget.parentElement
                ?.querySelector<HTMLElement>('[aria-checked="false"]')
                ?.focus();
            }}
            className={cn(
              'h-11 cursor-pointer rounded-field px-4 text-xl leading-none font-bold',
              // His choice is the one he circled.
              selected ? 'ringed text-ink' : 'text-ink-soft hover:text-ink',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

const PARTY_ROWS: { key: keyof Party; label: string; plural: string; hint: string; min: number }[] =
  [
    { key: 'adults', label: 'Adults', plural: 'adults', hint: '12 years and over', min: 1 },
    { key: 'children', label: 'Children', plural: 'children', hint: '2 to 11 years', min: 0 },
    { key: 'infants', label: 'Infants', plural: 'infants', hint: 'Under 2, on a lap', min: 0 },
  ];
const MAX_PARTY = 9;

interface TravelersProps {
  party: Party;
  cabin: Cabin;
  onParty: (party: Party) => void;
  onCabin: (cabin: Cabin) => void;
}

/** The travelers cell: a button that opens a small panel with a stepper per age group and the cabin. */
function Travelers({ party, cabin, onParty, onCabin }: TravelersProps) {
  const [open, setOpen] = useState(false);
  const cell = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const total = party.adults + party.children + party.infants;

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

  const stepper =
    'size-11 cursor-pointer rounded-full bg-contain bg-center transition-transform hover:scale-105 disabled:cursor-not-allowed disabled:opacity-35';

  return (
    <div ref={cell} className={RAIL_CELL}>
      <span id="rail-travelers-label" className={RAIL_LABEL}>
        Travelers
      </span>
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls="rail-travelers-panel"
        aria-labelledby="rail-travelers-label rail-travelers-value"
        onClick={() => setOpen((value) => !value)}
        className={`${RAIL_CONTROL} cursor-pointer truncate text-left`}
      >
        <span id="rail-travelers-value">
          {total} · {cabin === 'ECONOMY' ? 'Economy' : 'Business'}
        </span>
      </button>
      {open && (
        <div
          id="rail-travelers-panel"
          role="group"
          aria-label="Travelers and cabin"
          className={`${POPOVER} absolute top-full right-0 left-0 z-40 mt-4 flex flex-col gap-4 lg:left-auto lg:w-[330px]`}
        >
          {PARTY_ROWS.map(({ key, label, plural, hint, min }) => (
            <div key={key} className="flex items-center justify-between gap-3">
              <div>
                <p className="text-lg leading-tight font-bold">{label}</p>
                <p className="text-[15px] text-ink-soft">{hint}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label={`Fewer ${plural}`}
                  disabled={party[key] <= min}
                  onClick={() => onParty({ ...party, [key]: party[key] - 1 })}
                  className={`${stepper} bg-[url(/sketch/less.webp)]`}
                />
                <span aria-live="polite" className="w-4 text-center text-xl font-bold">
                  {party[key]}
                </span>
                <button
                  type="button"
                  aria-label={`More ${plural}`}
                  disabled={total >= MAX_PARTY}
                  onClick={() => onParty({ ...party, [key]: party[key] + 1 })}
                  className={`${stepper} bg-[url(/sketch/more.webp)]`}
                />
              </div>
            </div>
          ))}
          <div className="flex flex-col gap-2">
            <label htmlFor="rail-cabin" className="text-lg leading-tight font-bold">
              Cabin
            </label>
            <select
              id="rail-cabin"
              value={cabin}
              onChange={(event) => onCabin(event.target.value as Cabin)}
              className={INPUT_CLASS}
            >
              <option value="ECONOMY">Economy</option>
              <option value="BUSINESS">Business</option>
            </select>
          </div>
        </div>
      )}
    </div>
  );
}
