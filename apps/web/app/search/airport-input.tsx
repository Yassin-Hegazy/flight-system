'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { type KeyboardEvent, useState } from 'react';
import { POPOVER } from '@/components/ui';
import {
  airportLabel,
  airportsLike,
  cityName,
  isLookedUp,
  labelledCode,
  pickAirport,
} from '@/lib/airports';
import type { AirportSuggestion } from '@/lib/search-api';
import { cn } from '@/lib/utils';
import { type ControlProps, INPUT_CLASS } from './field';

interface AirportInputProps extends ControlProps {
  name: string;
  /** A code or a label; a code turns into its label once it is looked up. */
  defaultValue: string;
  /** Replaces the default input styling (the landing rail has its own). */
  className?: string;
}

/** The airports for a text, and what the field shows for it. */
function useAirports(text: string, focused: boolean) {
  const lookup = useQuery({ ...airportsLike(text), placeholderData: keepPreviousData });
  const found = lookup.data ?? [];
  const settled = lookup.isSuccess && !lookup.isPlaceholderData;
  const understood = settled && !labelledCode(text) ? pickAirport(text, found) : undefined;
  return {
    found,
    // The last answers stay in view until the next ones are here; before the first, nothing opens.
    answered: found.length > 0 || settled,
    // The text is left alone while it is being typed.
    shown: !focused && understood ? airportLabel(understood) : text,
  };
}

/**
 * A text field for a place, with the airports that match under it (a combobox: arrows, Enter and
 * Escape work). It holds "Paris (CDG)" once an airport is chosen, or when the field is left and the
 * text can only mean one. The form reads the code with useAirportCodes().
 */
export function AirportInput({
  name,
  defaultValue,
  className = INPUT_CLASS,
  ...control
}: AirportInputProps) {
  const [text, setText] = useState(defaultValue);
  const [focused, setFocused] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const { found, answered, shown } = useAirports(text, focused);

  const asking = open && answered && isLookedUp(text);
  const listed = asking && found.length > 0;
  const pointed = listed ? found[active] : undefined;

  const write = (value: string, opened: boolean) => {
    setText(value);
    setOpen(opened);
    setActive(-1);
  };
  const choose = (airport: AirportSuggestion) => write(airportLabel(airport), false);
  const move = (step: number) => {
    if (listed) setActive((active + step + found.length) % found.length);
    else setOpen(true);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const act = {
      ArrowDown: () => move(1),
      ArrowUp: () => move(active < 0 ? 0 : -1),
      Enter: pointed && (() => choose(pointed)),
      Escape: () => setOpen(false),
    }[event.key];
    if (!act) return;
    event.preventDefault();
    act();
  };

  return (
    <>
      <input
        {...control}
        name={name}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={listed}
        aria-controls={listed ? `${control.id}-options` : undefined}
        aria-activedescendant={pointed && optionId(control.id, pointed)}
        autoComplete="off"
        spellCheck={false}
        maxLength={60}
        placeholder="City or airport"
        className={className}
        value={shown}
        onChange={(event) => write(event.target.value, true)}
        onFocus={(event) => {
          setFocused(true);
          // React repeats a focus from before the page was ready, when letters may already be typed:
          // those are left alone. An answer is selected, so the next letter replaces all of it.
          if (shown !== text) setText(shown);
          if (labelledCode(shown)) event.target.select();
          if (found.length > 0) setOpen(true);
        }}
        onClick={() => setOpen(true)}
        onBlur={(event) => {
          setFocused(false);
          setOpen(false);
          // Letters from before the page was ready are in the field, but React never heard of them.
          setText(event.target.value);
        }}
        onKeyDown={onKeyDown}
      />
      {asking && (
        <div
          // Pressing the list must not take the focus from the field.
          onMouseDown={(event) => event.preventDefault()}
          className={cn(POPOVER, 'absolute top-full left-0 z-40 w-full min-w-[290px] p-2 lg:w-max')}
        >
          {listed ? (
            <AirportList id={control.id} found={found} pointed={pointed} onChoose={choose} />
          ) : (
            <p role="status" className="px-3 py-2 text-lg leading-snug">
              No airport found for “{text.trim()}”.
            </p>
          )}
        </div>
      )}
    </>
  );
}

const optionId = (id: string, airport: AirportSuggestion) => `${id}-option-${airport.code}`;

interface AirportListProps {
  id: string;
  found: readonly AirportSuggestion[];
  pointed: AirportSuggestion | undefined;
  onChoose: (airport: AirportSuggestion) => void;
}

/** City and country first, since that is what people know; then the airport and its code. */
function AirportList({ id, found, pointed, onChoose }: AirportListProps) {
  return (
    <ul
      id={`${id}-options`}
      role="listbox"
      aria-label="Airports"
      className="max-h-[min(340px,45vh)] overflow-y-auto"
    >
      {found.map((airport) => (
        <li
          key={airport.code}
          id={optionId(id, airport)}
          role="option"
          aria-selected={airport === pointed}
          ref={airport === pointed ? (row) => row?.scrollIntoView({ block: 'nearest' }) : null}
          onClick={() => onChoose(airport)}
          className="flex cursor-pointer items-baseline justify-between gap-5 rounded-field px-3 py-2 hover:bg-cream aria-selected:bg-cream"
        >
          <span className="min-w-0">
            <span className="block text-lg leading-tight font-bold">
              {cityName(airport.city)}, {airport.country}
            </span>
            <span className="block text-[15px] leading-snug text-ink-soft">{airport.name}</span>
          </span>
          <span className="text-base font-bold">{airport.code}</span>
        </li>
      ))}
    </ul>
  );
}
