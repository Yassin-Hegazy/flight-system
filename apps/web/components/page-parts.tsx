import type { ReactNode } from 'react';
import { BUTTON_PRIMARY, BUTTON_SECONDARY, CARD, HEADING, SIZE_LG } from './ui';

/** The width and rhythm of a page's content, under its sky. */
export const PAGE =
  'mx-auto flex w-full max-w-[1100px] flex-1 flex-col gap-8 px-5 pt-6 pb-20 md:px-10';
export const PAGE_WIDE =
  'mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-8 px-5 pt-6 pb-20 md:px-10 xl:px-[72px]';
/** A page's main action, and its other actions, as links (see components/ui.ts). */
export const MAIN_LINK = `${BUTTON_PRIMARY} ${SIZE_LG}`;
export const INK_LINK = `${BUTTON_SECONDARY} ${SIZE_LG}`;

/** The title of a page inside an area (account, administration), where the sky holds the links. */
export function PageHeading({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="flex flex-col gap-3">
      <h1 className="font-story text-[clamp(2.25rem,4vw,52px)] leading-[1.05] font-semibold tracking-[-0.02em]">
        {title}
      </h1>
      {hint && <p className="max-w-[65ch] text-[17px] font-medium text-ink-soft">{hint}</p>}
    </div>
  );
}

/** A named card: the name is the region's accessible name and its visible heading. */
export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className={`${CARD} flex flex-col gap-4`}>
      <h2 className={HEADING}>{title}</h2>
      {children}
    </section>
  );
}

/** A status spelled out in a pill; the colour is decoration, the word is the information. */
export function StatusPill({ label, testId }: { label: string; testId?: string }) {
  return (
    <span
      data-testid={testId}
      className="inline-flex items-center rounded-full bg-ink px-3 py-1.5 text-xs font-bold whitespace-nowrap text-white"
    >
      {label}
    </span>
  );
}
