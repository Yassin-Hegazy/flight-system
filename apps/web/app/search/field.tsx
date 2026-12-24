import type { ReactNode } from 'react';
import { BUTTON_PRIMARY, SIZE_LG } from '@/components/ui';
import { cn } from '@/lib/utils';

export const INPUT_CLASS =
  'drawn-field h-12 w-full px-4 text-lg placeholder:text-ink-soft ' +
  'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring';

// The search box, on the landing page and over the results: one drawn box, with a dotted line for
// each answer. The line turns red while it is written on.
export const RAIL =
  'drawn-box flex flex-col gap-4 p-4 text-ink sm:p-5 lg:flex-row lg:items-center lg:gap-5 lg:py-4 lg:pr-5 lg:pl-3';
export const RAIL_CELL =
  'relative flex flex-col justify-start gap-1 px-2 py-2 focus-within:z-20 lg:min-w-0 lg:flex-1 lg:px-3';
export const RAIL_LABEL = 'text-[15px] leading-tight text-ink-soft';
export const RAIL_CONTROL =
  'dotted-line w-full min-w-0 pb-2.5 text-xl leading-[1.3] font-bold text-ink outline-none ' +
  'placeholder:font-normal placeholder:text-ink-soft';
export const RAIL_BUTTON = `${BUTTON_PRIMARY} ${SIZE_LG} shrink-0`;

export interface ControlProps {
  id: string;
  'aria-invalid'?: true;
  'aria-describedby'?: string;
}

interface CellProps {
  id: string;
  label: string;
  error?: string;
  className?: string;
  children: (control: ControlProps) => ReactNode;
}

/** One cell of the search box: a small label over its control, with the error right under it. */
export function RailCell({ id, label, error, className, children }: CellProps) {
  const errorId = `${id}-error`;
  return (
    <div className={cn(RAIL_CELL, className)}>
      <label htmlFor={id} className={RAIL_LABEL}>
        {label}
      </label>
      {children({
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': error ? errorId : undefined,
      })}
      {error && (
        <p id={errorId} className="text-[15px] leading-tight font-bold text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

interface FieldProps extends CellProps {
  hint?: string;
}

/**
 * A label, its control, and the control's error right below it (NFR-USAB-01). The error and hint
 * are tied to the control with aria-describedby, so a screen reader reads them with the field.
 */
export function Field({ id, label, error, hint, className, children }: FieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`relative flex flex-col gap-1.5 ${className ?? ''}`}>
      <label htmlFor={id} className="text-base font-bold">
        {label}
      </label>
      {children({
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': describedBy,
      })}
      {hint && (
        <p id={hintId} className="text-[15px] leading-snug text-ink-soft">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-base leading-snug font-bold text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
