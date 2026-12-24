import Link from 'next/link';
import type { ReactNode } from 'react';

import {
  BUTTON_DANGER,
  BUTTON_PRIMARY,
  BUTTON_QUIET,
  BUTTON_SECONDARY,
  CARD,
  CARD_DARK,
  FIGURE,
  HEADING,
  LABEL_ON_DARK,
  SIZE_LG,
  SIZE_MD,
} from '@/components/ui';

// The admin pages use the site's building blocks (components/ui.ts) at the in-card size.
/** One sentence in a box: a list with nothing in it. */
export const NOTE = `${CARD} text-lg font-bold`;
export const ADMIN_CARD = `${CARD} flex flex-col gap-5`;
export const MAIN_BUTTON = `${BUTTON_PRIMARY} ${SIZE_MD}`;
export const INK_BUTTON = `${BUTTON_SECONDARY} ${SIZE_MD}`;
export const DANGER_BUTTON = `${BUTTON_DANGER} ${SIZE_MD}`;
export const QUIET_BUTTON = `${BUTTON_QUIET} ${SIZE_MD}`;

/** The name of a group of fields in a form. */
export const LEGEND = `${FIGURE} mb-3 text-[28px]`;
export const BIG_BUTTON = `${BUTTON_PRIMARY} ${SIZE_LG}`;

/** A card's heading. */
export function CardHeading({ title, id }: { title: string; id?: string }) {
  return (
    <h2 id={id} className={HEADING}>
      {title}
    </h2>
  );
}

/**
 * A data table with its name as a caption. On a narrow screen the table scrolls inside its own
 * focusable region, so the page itself never scrolls sideways.
 */
export function AdminTable({
  name,
  head,
  children,
}: {
  name: string;
  head: string[];
  children: ReactNode;
}) {
  return (
    <div
      role="region"
      aria-label={`${name} (scrolls sideways on small screens)`}
      tabIndex={0}
      className="drawn-box relative max-w-full overflow-x-auto p-1.5 focus-visible:outline-ink"
    >
      <table className="w-full min-w-[640px] border-collapse text-left font-sans text-[15px]">
        <caption className="sr-only">{name}</caption>
        <thead>
          <tr className="border-b border-input">
            {head.map((label) => (
              <th
                key={label || 'actions'}
                scope="col"
                className="px-4 py-3 font-pen text-base font-bold text-ink-soft"
              >
                {label || <span className="sr-only">Actions</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&_td]:px-4 [&_td]:py-3 [&_tr]:border-b [&_tr]:border-line [&_tr:last-child]:border-0">
          {children}
        </tbody>
      </table>
    </div>
  );
}

/** Previous and next page links; either is left out where there is no such page. */
export function Pager({
  previous,
  next,
  label,
}: {
  previous?: string;
  next?: string;
  label: string;
}) {
  if (!previous && !next) return null;
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center gap-x-5 gap-y-4">
      {previous && (
        <Link href={previous} className={QUIET_BUTTON}>
          Previous page
        </Link>
      )}
      <span className="text-base text-ink-soft">{label}</span>
      {next && (
        <Link href={next} className={INK_BUTTON}>
          Next page
        </Link>
      )}
    </nav>
  );
}

/** A big number with what it counts. */
export function Stat({
  label,
  value,
  testId,
}: {
  label: string;
  value: ReactNode;
  testId: string;
}) {
  return (
    <div className={`${CARD_DARK} flex flex-col gap-2 sm:p-6`}>
      <p className={LABEL_ON_DARK}>{label}</p>
      <p data-testid={testId} className={`${FIGURE} text-[72px]`}>
        {value}
      </p>
    </div>
  );
}
