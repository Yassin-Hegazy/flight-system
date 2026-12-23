# aeron: brand and interface rules

This document defines the visual identity of the aeron web application and the rules every screen follows. The tokens are implemented in `apps/web/app/globals.css` (colours, corners, shadow) and `apps/web/components/ui.ts` (cards, buttons, labels).

## 1. Colour

| Token     | Value     | Role                                                                                                |
| --------- | --------- | --------------------------------------------------------------------------------------------------- |
| Navy      | `#072d50` | The brand ink: text, headings, the header, sidebars, the footer, emphasis cards, secondary buttons. |
| Pink      | `#fe5c8d` | Action. The primary button of a view, focus rings and the logo dot.                                 |
| Teal      | `#dbf2fc` | The page background.                                                                                |
| White     | `#ffffff` | Cards.                                                                                              |
| Ice       | `#f4fbff` | Surfaces inside a card.                                                                             |
| Line      | `#b5d8e9` | Borders and dividers.                                                                               |
| Navy soft | `#0c4676` | Secondary text.                                                                                     |
| Mist      | `#8fc9e0` | Secondary text on navy.                                                                             |
| Blush     | `#ffe0ea` | The soft background of an irreversible action (cancel a flight).                                    |
| Danger    | `#b8124a` | Errors and the confirm button of an irreversible action.                                            |

Rules:

1. Pink marks what can be done, never decoration. Prices, arrows, accent bars, selected states and headings are not pink.
2. A selected item on navy (navigation, toggles) is white with navy text.
3. One primary (pink) button per view where possible. Further actions are secondary (navy) or quiet (white).
4. An action repeated on every row of a list (View, Manage, Select flight, E-ticket) is secondary (navy), never pink: a column of pink buttons has no primary left.
5. Text on a navy surface is white or mist, never navy. Prices on navy cards are white.
6. The landing page is a painting and brings its own colours (section 6). They stay on that page.

## 2. Type

The typeface is Inter. The headlines of the landing page are in Fraunces, a storybook serif; nothing else is.

| Use                    | Size and weight                                  | Case          |
| ---------------------- | ------------------------------------------------ | ------------- |
| Landing headline       | Fraunces, `clamp(2.9rem, 7vw, 108px)`, semi bold | Sentence case |
| Page title (h1)        | `clamp(2.25rem, 5vw, 56px)`, extra bold          | Sentence case |
| Section title (h2)     | 24–28px, extra bold                              | Sentence case |
| Overline               | 11px, bold, tracked                              | Upper case    |
| Body                   | 15–17px, medium                                  | Sentence case |
| Field label            | 13px, semi bold                                  | Sentence case |
| Navigation and buttons | 13–15px, bold                                    | Sentence case |

## 3. Shape

| Element                                  | Corners                |
| ---------------------------------------- | ---------------------- |
| Buttons, chips, navigation items, badges | Pill (`rounded-full`)  |
| Cards                                    | 22px (`rounded-card`)  |
| Surfaces inside a card                   | 14px (`rounded-inset`) |
| Form fields and the search rail          | 12px (`rounded-field`) |

A control joined to the search rail takes the rail's corners, so the rail reads as one object.

## 4. Components

- **Card:** white, hairline border, 22px corners (`CARD`).
- **Emphasis card:** navy (`CARD_DARK`); at most one or two per screen.
- **Buttons:** primary (pink), secondary (navy), quiet (white with a hairline), danger (red), in two heights: 44px inside cards and tables, 52px for a page's main action.
- **Overline:** the small upper-case label above a heading (`OVERLINE`).

## 5. Motion

Movement explains a change and never only decorates. With reduced motion requested, every change is immediate.

On the landing page the visitor's scroll is what moves: the traveler walks as far as the page is scrolled and stops when it stops. Nothing walks, falls or turns on its own. Three things do play by themselves, because the visitor has arrived somewhere: the clouds are brushed on once at the start, the closing words are written once at the end, and a small plane then flies round them. The plane can be taken and moved by hand.

## 6. The landing page: the walk

**The story.** Every journey starts with a dream. Through the clouds the visitor finds a boy on a sidewalk at night, the places he dreams of drawn in chalk in the sky. As he climbs the hill he grows up, day comes, and one by one the drawings turn into painted places. At the top he is an old man with a cane, smiling, and at sunset sees everywhere he has been. Then a brush writes in the sky: Aeron. Make dreams come true.

**The picture.**

1. One look: brush strokes on canvas. What is still a dream is a chalk line; what has been reached is painted.
2. The sidewalk is grey, with visible joints. The hours go from night through day to sunset.
3. The traveler's red scarf (`#d8281f`) is the one accent, from the first step to the last. It flies clear of his shoulders.
4. During the walk the camera stays behind him at one distance and angle. It leaves that place only once he stands still.

**The interface on it.**

| Colour | Value     | Role                                                  |
| ------ | --------- | ----------------------------------------------------- |
| Scarf  | `#d8281f` | Action on this page, in place of pink: buttons, pins. |
| Paper  | `#fff6e6` | Labels in the picture and the page under it.          |
| Ink    | `#1d2142` | Text on paper, and the panel for choosing a place.    |

1. Every painted place is a link to its flights, with a pin and a label. Choosing a place is always possible without the picture too: the same places are buttons, reached with the Tab key.
2. "Skip to search" is on the first screen. Nobody has to walk to book a flight.
3. The picture never holds up the page. Without a graphics card the story is told in five stills with the same words and links.

Where the models, the handwriting and the fonts come from is in [ASSETS.md](ASSETS.md).
