import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export const INPUT_CLASS =
  'h-11 w-full rounded-field border border-input bg-sheet px-3 text-[15px] font-medium ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ' +
  'aria-invalid:border-destructive';

// The search box, on the landing page and over the results: one sheet with a cell for each answer.
export const RAIL =
  'flex flex-col gap-2 rounded-[26px] border border-line bg-sheet p-2 text-ink shadow-float lg:flex-row lg:items-stretch';
export const RAIL_CELL =
  'relative flex min-h-[70px] flex-col justify-center gap-1 rounded-[18px] px-4 py-2 transition-shadow ' +
  'focus-within:z-20 focus-within:shadow-[inset_0_0_0_2px_var(--color-scarf)] ' +
  'lg:min-w-0 lg:flex-1 ' +
  // A hairline between two cells, clear of their round corners.
  'not-last:after:absolute not-last:after:inset-x-4 not-last:after:-bottom-px not-last:after:h-px not-last:after:bg-line ' +
  'lg:not-last:after:inset-x-auto lg:not-last:after:inset-y-4 lg:not-last:after:-right-px lg:not-last:after:h-auto lg:not-last:after:w-px';
export const RAIL_LABEL = 'text-[13px] leading-tight font-medium text-ink-soft';
export const RAIL_CONTROL =
  'w-full min-w-0 bg-transparent text-[17px] leading-[1.3] font-semibold text-ink outline-none ' +
  'placeholder:font-normal placeholder:text-ink-soft';
export const RAIL_BUTTON =
  'flex h-14 shrink-0 cursor-pointer items-center justify-center rounded-[18px] bg-scarf px-7 text-[17px] font-bold ' +
  'text-white transition-colors hover:bg-scarf-deep focus-visible:outline-ink disabled:opacity-60 lg:h-auto';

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
        <p id={errorId} className="text-[13px] leading-tight font-semibold text-danger">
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
    <div className={`flex flex-col gap-1.5 ${className ?? ''}`}>
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {children({
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': describedBy,
      })}
      {hint && (
        <p id={hintId} className="text-[13px] text-ink-soft">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
