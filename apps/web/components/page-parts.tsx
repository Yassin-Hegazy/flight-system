import Image from 'next/image';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { BUTTON_PRIMARY, BUTTON_SECONDARY, CARD, HEADING, SIZE_LG } from './ui';

/** The width and rhythm of a page's content, under its page top. */
export const PAGE =
  'mx-auto flex w-full max-w-[1100px] flex-1 flex-col gap-8 px-5 pt-6 pb-20 md:px-10';
export const PAGE_WIDE =
  'mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-8 px-5 pt-6 pb-20 md:px-10 xl:px-[72px]';
/** A page's main action, and its other actions, as links (see components/ui.ts). */
export const MAIN_LINK = `${BUTTON_PRIMARY} ${SIZE_LG}`;
export const INK_LINK = `${BUTTON_SECONDARY} ${SIZE_LG}`;

/** The title of a page inside an area (account, administration), whose top holds the links. */
export function PageHeading({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="flex flex-col gap-3">
      <h1 className="font-title text-[clamp(3rem,5vw,68px)] leading-[0.95] font-bold">{title}</h1>
      {hint && <p className="max-w-[65ch] text-lg text-ink-soft">{hint}</p>}
    </div>
  );
}

/** Said before anybody is asked for a name: nothing here can really be flown. */
export const DEMO = 'This is a demo: the flights, the seats and the payments are not real.';

/** A named card: the name is the region's accessible name and its visible heading. */
export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className={`${CARD} flex flex-col gap-4`}>
      <h2 className={HEADING}>{title}</h2>
      {children}
    </section>
  );
}

/** The colour of a stamp's rubber: wine for what is over, ochre for what is waiting or late. */
const WINE = /cancel|void|expired|refund|declined|failed|closed/i;
const OCHRE = /delay|pending|held|hold|await/i;
const inkOf = (label: string) =>
  WINE.test(label) ? 'stamp-wine' : OCHRE.test(label) ? 'stamp-ochre' : 'stamp-green';

/** A status, stamped on the page; the colour is decoration, the word is the information. */
export function Stamp({
  label,
  testId,
  className,
}: {
  label: string;
  testId?: string;
  className?: string;
}) {
  return (
    <span
      data-testid={testId}
      className={cn(
        'stamp inline-flex items-center px-4 py-1.5 font-pen text-[15px] leading-tight font-bold whitespace-nowrap',
        inkOf(label),
        className,
      )}
    >
      {label}
    </span>
  );
}

/** The boy with an empty page: what a list shows when there is nothing in it yet. */
export function BlankPage({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 pb-4 text-center">
      <Image
        src="/sketch/blank.webp"
        alt=""
        width={1000}
        height={620}
        sizes="(min-width: 560px) 460px, 75vw"
        className="h-auto w-full max-w-[460px]"
      />
      <p className="font-title text-[34px] leading-none font-bold">{title}</p>
      {children}
    </div>
  );
}

/** The way between two airports: a dashed line and his paper plane. */
export function Route({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cn('flex w-full max-w-[320px] items-center', className)}>
      <span className="h-2.5 min-w-3 flex-1 bg-[url(/sketch/dash.webp)] bg-size-[210px_10px] bg-repeat-x" />
      <Image
        src="/sketch/plane.webp"
        alt=""
        width={150}
        height={110}
        className="mx-1 w-12 sm:w-14"
      />
      <span className="h-2.5 min-w-3 flex-1 bg-[url(/sketch/dash.webp)] bg-size-[210px_10px] bg-repeat-x" />
    </span>
  );
}
