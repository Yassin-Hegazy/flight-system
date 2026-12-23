# Aeron: brand and interface rules

This document defines how the Aeron web application looks and the rules every screen follows. The tokens are in `apps/web/app/globals.css`, the building blocks in `apps/web/components/ui.ts` and `components/sky.tsx`.

**The idea.** The landing page is a painting: a boy dreams of thirteen places, walks up a hill and has seen them all when he is old. The rest of the site is the paper that painting is on. Every page starts under a painted sky, which runs out in brushstrokes onto the paper where the work is done, and ends in the valley of the places at night.

The motto is **Aeron makes dreams come true**. The name is written Aeron, with a capital A.

## 1. Colour

| Token      | Value     | Role                                                                        |
| ---------- | --------- | --------------------------------------------------------------------------- |
| Paper      | `#fff6e6` | The page.                                                                   |
| Sheet      | `#fffdf8` | Cards, form fields and the search box: a sheet lying on the paper.          |
| Cream      | `#fcefd9` | Surfaces inside a card, table headings.                                     |
| Ink        | `#1d2142` | Text, headings, secondary buttons, status pills.                            |
| Ink soft   | `#5a5470` | Secondary text.                                                             |
| Haze       | `#d6cfe2` | Secondary text on a night card.                                             |
| Line       | `#ead9bf` | Borders and dividers. Form fields have a darker one, `#a48d6f`.             |
| Scarf      | `#d8281f` | Action: the red of the traveler's scarf. Primary buttons, the current page. |
| Scarf deep | `#b51d15` | The same under the pointer.                                                 |
| Blush      | `#f9dfd8` | The soft background of an irreversible action (cancel a flight).            |
| Danger     | `#8a1238` | Errors, and the confirm button of an irreversible action.                   |

Rules:

1. Red marks what can be done, where you are and what is new (the count beside Inbox), never decoration. Prices and headings are ink. The one exception is the small plane on a flight's line.
2. One red button per view where possible. Further actions are ink or quiet (a sheet with a hairline).
3. An action repeated on every row of a list (View, Manage, Select flight, E-ticket) is ink or quiet, never red.
4. Text on a sky or a night card is white or haze, never ink.
5. A status is always a word. Colour alone never carries it.

## 2. Type

| Typeface     | Used for                                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------ |
| **Fraunces** | Headings, times and prices: the voice of the storybook.                                          |
| **Inter**    | Everything that is read or filled in: text, labels, buttons, navigation.                         |
| **Damion**   | Handwriting, in three places only: the logo, the motto in the footer, the city under a painting. |

| Use                    | Size and weight                                   |
| ---------------------- | ------------------------------------------------- |
| Landing headline       | Fraunces, `clamp(2.9rem, 7vw, 108px)`, semi bold  |
| Page title on the sky  | Fraunces, `clamp(2.5rem, 5.4vw, 76px)`, semi bold |
| Title on the paper     | Fraunces, `clamp(2.25rem, 4vw, 52px)`, semi bold  |
| Section heading        | Fraunces, 26px, semi bold                         |
| Body                   | Inter, 15–18px                                    |
| Label above a value    | Inter, 13px, medium                               |
| Navigation and buttons | Inter, 14–16px, bold                              |

Everything is in sentence case. There are no small upper-case lines above headings.

## 3. Shape

| Element                | Corners                |
| ---------------------- | ---------------------- |
| Buttons, pills, badges | Pill (`rounded-full`)  |
| Cards                  | 20px (`rounded-card`)  |
| Surfaces inside a card | 14px (`rounded-inset`) |
| Form fields            | 12px (`rounded-field`) |
| The search box         | 26px, its cells 18px   |
| Paintings              | None: a brushed edge   |

## 4. The paint

- **Sky** (`Sky`): the top of every page, with its title in white. The hour says where in the journey the page is.

  | Hour     | Pages                                              |
  | -------- | -------------------------------------------------- |
  | `night`  | Setting out: search, flight status, sign in, admin |
  | `late`   | On the way: a flight, passengers, payment, account |
  | `dusk`   | Looking back: my trips, a booking, a ticket        |
  | `valley` | Destinations                                       |

- **Brushed edge** (`brushed-edge`, `PaintEdge`): where a painting meets the paper. A painting never ends in a straight line.
- **Painted patch** (`painted-patch`, `painted-patch-2`): a picture of a place, painted straight onto the paper without a frame. Where a flight goes to one of the thirteen places, its picture is shown.
- **Night card** (`CARD_DARK`): the one emphasis card of a screen, such as the price or the countdown.
- **Brush line** (`brush-line`): one red stroke under the page you are on.

Paintings are decoration for a screen reader unless they show the place a flight goes to. They are not printed.

## 5. Components

- **Search box** (`RAIL`): one sheet with a cell for each answer. It is the same on the landing page, the search and the flight status.
- **Card** (`CARD`): a sheet with a hairline border and a soft shadow.
- **Buttons:** primary (red), secondary (ink), quiet (hairline), danger (wine), in two heights: 44px inside cards and tables, 52px for a page's main action.
- **Navigation:** Flights, Destinations and Flight status are three different things and lead to three different pages. No two links with different names lead to the same place.
- **Empty pages** say what to do next: places to start from, what the words mean, the days around a day without flights.
- **On a phone** the flights come before the filters, which open with a button.

Which page uses which part of the API is in [SCREENS.md](SCREENS.md).

## 6. Motion

Movement explains a change and never only decorates. With reduced motion requested, every change is immediate.

On the landing page the visitor's scroll is what moves: the traveler walks as far as the page is scrolled and stops when it stops. Nothing walks, falls or turns on its own. Three things do play by themselves, because the visitor has arrived somewhere: the clouds are brushed on once at the start, the closing words are written once at the end, and a small plane then flies round them. The plane can be taken and moved by hand.

## 7. The landing page: the walk

**The story.** Every journey starts with a dream. Through the clouds the visitor finds a boy on a sidewalk at night, the places he dreams of drawn in chalk in the sky. As he climbs the hill he grows up, day comes, and one by one the drawings turn into painted places. At the top he is an old man with a cane, smiling, and at sunset sees everywhere he has been. Then a brush writes in the sky: Aeron. Make dreams come true.

**The picture.**

1. One look: brush strokes on canvas. What is still a dream is a chalk line; what has been reached is painted.
2. The sidewalk is grey, with visible joints. The hours go from night through day to sunset.
3. The traveler's red scarf (`#d8281f`) is the one accent, from the first step to the last. It flies clear of his shoulders.
4. During the walk the camera stays behind him at one distance and angle. It leaves that place only once he stands still.

**The interface on it.**

1. Every painted place is a link to its flights, with a pin and a label. Choosing a place is always possible without the picture too: the same places are buttons, reached with the Tab key.
2. "Skip to search" is on the first screen. Nobody has to walk to book a flight.
3. The picture never holds up the page. Without a graphics card the story is told in five stills with the same words and links.
4. The last picture runs out onto the paper, where the search box asks: Where to next?

Where the models, the paintings, the handwriting and the fonts come from is in [ASSETS.md](ASSETS.md).
