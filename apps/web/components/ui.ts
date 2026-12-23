// The aeron building blocks as class lists (docs/BRAND.md). Pages compose these rather than
// writing their own card, button or label styles, so the whole site stays one system.

/** The one card: a sheet lying on the paper. */
export const CARD = 'rounded-card border border-line bg-sheet p-5 shadow-sheet sm:p-7';
/** The emphasis card: a piece of the night sky, for one feature per screen (a summary, a countdown). */
export const CARD_DARK = 'night rounded-card p-5 text-white shadow-sheet sm:p-7';
/** A surface inside a card: a flight leg, a group of fields. */
export const INSET = 'rounded-inset bg-cream';

/** A section's heading, in the storybook serif. */
export const HEADING = 'font-story text-[26px] leading-tight font-semibold tracking-[-0.01em]';
/** The small label above a value. */
export const LABEL = 'text-[13px] leading-tight font-medium text-ink-soft';
export const LABEL_ON_DARK = 'text-[13px] leading-tight font-medium text-haze';

const BUTTON_BASE =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-full font-bold ' +
  'transition-colors disabled:cursor-not-allowed disabled:opacity-60';

/** Sizes: 44px for actions inside cards and tables, 52px for a page's main action. */
export const SIZE_MD = 'h-11 px-5 text-sm';
export const SIZE_LG = 'h-[52px] px-7 text-base';

/** The red of the scarf: the main action of a view, and only that. One per screen where possible. */
export const BUTTON_PRIMARY = `${BUTTON_BASE} bg-scarf text-white hover:bg-scarf-deep focus-visible:outline-ink`;
/** Ink: every other action that matters. */
export const BUTTON_SECONDARY = `${BUTTON_BASE} bg-ink text-white hover:bg-ink-soft`;
/** A sheet with a hairline: back, cancel, clear, secondary links. */
export const BUTTON_QUIET = `${BUTTON_BASE} border border-input bg-sheet text-ink hover:border-ink`;
/** The same on a night card. */
export const BUTTON_QUIET_ON_DARK = `${BUTTON_BASE} border border-white/50 text-white hover:border-white hover:bg-white/10 focus-visible:outline-white`;
/** Wine: an action that cannot be undone. */
export const BUTTON_DANGER = `${BUTTON_BASE} bg-danger text-white hover:brightness-125`;
