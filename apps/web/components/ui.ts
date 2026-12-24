// The aeron building blocks as class lists (docs/BRAND.md). Pages compose these rather than
// writing their own card, button or label styles, so the whole site stays one sketchbook. The
// drawn lines and colours themselves are utilities in app/globals.css.

/** The one card: a box he drew on the page. */
export const CARD = 'drawn-box p-5 sm:p-7';
/** The emphasis card: a piece of the night sky, for one feature per screen (a summary, a countdown). */
export const CARD_DARK = 'night p-5 text-white sm:p-7';
/** What opens over the page: the menu, the travelers. */
export const POPOVER = 'drawn-box p-5 text-ink drop-shadow-[0_18px_22px_rgb(40_24_50/0.22)]';

/** A section's heading, in his large handwriting. */
export const HEADING = 'font-title text-[34px] leading-none font-bold [word-spacing:0.1em]';
/** Something written large inside a card: a route, a time, a price. */
export const FIGURE = 'font-title leading-none font-bold [word-spacing:0.12em]';
/** The small label above a value. */
export const LABEL = 'text-[15px] leading-tight text-ink-soft';
export const LABEL_ON_DARK = 'text-[15px] leading-tight text-haze';

const BUTTON_BASE =
  'drawn-button inline-flex cursor-pointer items-center justify-center gap-2 text-center font-pen leading-tight font-bold ' +
  'disabled:cursor-not-allowed disabled:opacity-60';

/** Sizes: 44px for actions inside cards and tables, 54px for a page's main action. */
export const SIZE_MD = 'h-11 px-5 text-base';
export const SIZE_LG = 'h-[54px] px-7 text-lg';

/** The red of the scarf: the main action of a view, and only that. One per screen where possible. */
export const BUTTON_PRIMARY = `${BUTTON_BASE} paint-red text-white focus-visible:outline-ink`;
/** Ink: every other action that matters. */
export const BUTTON_SECONDARY = `${BUTTON_BASE} paint-ink text-white`;
/** Only a drawn line: back, cancel, clear, secondary links. */
export const BUTTON_QUIET = `${BUTTON_BASE} paint-none text-ink`;
/** The same on the night. */
export const BUTTON_QUIET_ON_DARK = `${BUTTON_BASE} paint-night text-white focus-visible:outline-white`;
/** On the painting of the walk: its brush's own red, with the handwriting of its sky. */
export const BUTTON_BRUSHED =
  'brushed-button inline-flex h-[1.75em] items-center justify-center px-[1.2em] font-hand leading-none whitespace-nowrap ' +
  'text-[#fff6e2] [-webkit-text-stroke:0.022em] [text-shadow:0.03em_0.06em_0_#6d0d0c] focus-visible:outline-white';
/** Wine: an action that cannot be undone. */
export const BUTTON_DANGER = `${BUTTON_BASE} paint-wine text-white`;

/** A link inside words, underlined by hand in red. */
export const TEXT_LINK = 'drawn-link inline-block';
