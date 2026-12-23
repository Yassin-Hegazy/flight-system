'use client';

import { type FormEvent, useState } from 'react';
import { formText } from '@/lib/api';
import { fromMinorUnits, toMinorUnits } from '@/lib/format';
import { cn } from '@/lib/utils';
import { BUTTON_QUIET, BUTTON_SECONDARY, CARD, SIZE_MD } from '@/components/ui';
import { Field, INPUT_CLASS } from './field';

export const FILTER_PARAMS = ['maxTotal', 'departFrom', 'departTo', 'airlines', 'connections'];
/** The API's answer names one of these filters as wrong. */
export const rejectsFilter = (errors: Record<string, string>) =>
  FILTER_PARAMS.some((name) => name in errors);
const PAGE_PARAMS = ['page', 'outboundPage', 'inboundPage'];

interface FiltersPanelProps {
  params: URLSearchParams;
  errors: Record<string, string>;
  /** Airline code → name, for every airline seen in this search's results. */
  airlines: Record<string, string>;
  /** The dearest total among the results, in minor units: the top of the price slider. */
  highestTotal: number;
  onChange: (updates: Record<string, string | null>) => void;
}

const SECTION = 'flex flex-col gap-3 border-t border-line pt-4';
const HEADING = 'text-base leading-tight font-bold';

/**
 * "Refine your search": the price limit, the departure window, the airlines and whether to include
 * one-stop connections (US-FS-08), sent to the API as its filters.
 */
export function FiltersPanel({
  params,
  errors,
  airlines,
  highestTotal,
  onChange,
}: FiltersPanelProps) {
  const current = params.get('maxTotal');
  const [price, setPrice] = useState(fromMinorUnits(current));
  const chosen = new Set((params.get('airlines') ?? '').split(',').filter(Boolean));
  const ceiling = Math.max(
    1000,
    Math.ceil(Math.max(highestTotal, Number(current) || 0) / 100 / 1000) * 1000,
  );
  const on = FILTER_PARAMS.filter((name) => params.has(name)).length;
  // Only a phone has the button: there the flights come first, unless a filter needs correcting.
  const [open, setOpen] = useState(rejectsFilter(errors));

  const apply = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = price.trim();
    // An amount that does not parse is sent as typed, so the API reports it beside the field.
    const maxTotal = text ? String(toMinorUnits(text) ?? text) : null;
    const codes = data.getAll('airline').filter((code): code is string => typeof code === 'string');
    onChange({
      maxTotal,
      departFrom: formText(data, 'departFrom') || null,
      departTo: formText(data, 'departTo') || null,
      airlines: codes.length ? codes.join(',') : null,
      connections: data.get('connections') === 'true' ? 'true' : null,
      ...Object.fromEntries(PAGE_PARAMS.map((name) => [name, null])),
    });
  };
  const clear = () =>
    onChange(Object.fromEntries([...FILTER_PARAMS, ...PAGE_PARAMS].map((name) => [name, null])));

  return (
    <form
      onSubmit={apply}
      noValidate
      aria-label="Refine your search"
      className={`${CARD} flex flex-col gap-5 sm:p-5`}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-story text-[21px] leading-tight font-semibold lg:text-2xl">
          Refine your search
        </h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="filters"
          onClick={() => setOpen((value) => !value)}
          className={`${BUTTON_QUIET} ${SIZE_MD} shrink-0 lg:hidden`}
        >
          {open ? 'Hide' : 'Show'}
          <span className="sr-only"> filters</span>
          {on > 0 && ` · ${on} on`}
        </button>
      </div>

      <div id="filters" className={cn('flex flex-col gap-5', !open && 'max-lg:hidden')}>
        <div className={SECTION}>
          <p className={HEADING}>Stops</p>
          <label className="flex cursor-pointer items-center gap-3 text-sm font-semibold">
            <input
              type="checkbox"
              name="connections"
              value="true"
              defaultChecked={params.get('connections') === 'true'}
              className="size-[17px] cursor-pointer accent-scarf"
            />
            Include one-stop connections
          </label>
          <p className="text-sm text-ink-soft">Nonstop flights are always shown.</p>
        </div>

        <div className={SECTION}>
          <p className={HEADING}>Price</p>
          <input
            type="range"
            aria-label="Price limit slider"
            min={0}
            max={ceiling}
            step={100}
            value={Number(price) || ceiling}
            onChange={(event) => setPrice(event.target.value)}
            className="w-full accent-scarf"
          />
          <Field
            id="maxPrice"
            label="Maximum total price (EGP)"
            error={errors.maxTotal}
            hint="For the whole party."
          >
            {(control) => (
              <input
                {...control}
                name="maxPrice"
                inputMode="decimal"
                placeholder="No limit"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                className={INPUT_CLASS}
              />
            )}
          </Field>
        </div>

        <div className={SECTION}>
          <p className={HEADING}>Departure time</p>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-1 xl:grid-cols-2">
            <Field id="departFrom" label="Departing from" error={errors.departFrom}>
              {(control) => (
                <input
                  {...control}
                  name="departFrom"
                  type="time"
                  defaultValue={params.get('departFrom') ?? ''}
                  className={INPUT_CLASS}
                />
              )}
            </Field>
            <Field id="departTo" label="Departing until" error={errors.departTo}>
              {(control) => (
                <input
                  {...control}
                  name="departTo"
                  type="time"
                  defaultValue={params.get('departTo') ?? ''}
                  className={INPUT_CLASS}
                />
              )}
            </Field>
          </div>
        </div>

        <fieldset className={SECTION}>
          <legend className={`${HEADING} float-left mb-3 w-full`}>Airlines</legend>
          {Object.keys(airlines).length === 0 ? (
            <p className="text-sm text-ink-soft">No airlines to choose from yet.</p>
          ) : (
            Object.entries(airlines)
              .sort(([, a], [, b]) => a.localeCompare(b))
              .map(([code, name]) => (
                <label
                  key={code}
                  className="flex cursor-pointer items-center gap-3 text-sm font-semibold"
                >
                  <input
                    type="checkbox"
                    name="airline"
                    value={code}
                    defaultChecked={chosen.has(code)}
                    className="size-[17px] cursor-pointer accent-scarf"
                  />
                  {name} ({code})
                </label>
              ))
          )}
          {errors.airlines && <p className="text-sm text-destructive">{errors.airlines}</p>}
        </fieldset>

        <div className="flex flex-wrap gap-3 border-t border-line pt-4">
          <button type="submit" className={`${BUTTON_SECONDARY} ${SIZE_MD}`}>
            Apply filters
          </button>
          {on > 0 && (
            <button type="button" onClick={clear} className={`${BUTTON_QUIET} ${SIZE_MD}`}>
              Clear filters
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
