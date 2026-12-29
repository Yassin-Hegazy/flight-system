# Aeron: brand and interface rules

This document defines how the Aeron web application looks and the rules every screen follows. The tokens are in `apps/web/app/globals.css`, the building blocks in `apps/web/components/ui.ts`, `components/sky.tsx` and `components/drawing/`.

**The idea.** The landing page is a painting: a boy called John dreams of thirteen places, walks up a hill and has seen them all when he is old. This airline made that journey possible. Everything after the walk is **his sketchbook**: ink lines and watercolour on cream paper. The pictures, the boxes, the buttons and the ticks are all drawn by the same hand, and on two occasions you see that hand at work.

The motto is **Aeron makes dreams come true**. The name is written Aeron, with a capital A.

## 1. Colour

| Token      | Value     | Role                                                                        |
| ---------- | --------- | --------------------------------------------------------------------------- |
| Paper      | `#fff6e6` | The page.                                                                   |
| Sheet      | `#fffdf8` | Inside a drawn box: cards, form fields, the search box.                     |
| Cream      | `#fcefd9` | A wash inside a card: something new, something good to know.                |
| Ink        | `#1d2142` | Text, headings, secondary buttons, night cards.                             |
| Ink soft   | `#5a5470` | Secondary text.                                                             |
| Haze       | `#d6cfe2` | Secondary text on a night card.                                             |
| Line       | `#ead9bf` | The thin lines between the rows of a table.                                 |
| Scarf      | `#d8281f` | Action: the red of the traveler's scarf. Primary buttons, the current page. |
| Scarf deep | `#b51d15` | The same under the pointer.                                                 |
| Blush      | `#f9dfd8` | The soft background of an irreversible action (cancel a flight).            |
| Danger     | `#8a1238` | Errors, and the confirm button of an irreversible action.                   |

A stamp has the colour of its news: green `#1d5a3b`, ochre `#6f4a08`, or the danger wine.

Rules:

1. Red marks what can be done, where you are and what is new (the count beside Inbox), never decoration. Prices and headings are ink. In a picture red is free: the scarf, the balloon, the bus.
2. One red button per view where possible. Further actions are ink or quiet (only the drawn line).
3. An action repeated on every row of a list (View, Manage, Select flight, E-ticket) is ink or quiet, never red.
4. Words stand on the paper, beside a picture and never on it. The one exception is the footer, whose sky is painted light enough for ink. Text on a night card is white or haze.
5. A status is always a word. Colour alone never carries it.

## 2. Type

| Typeface     | Used for                                                                                                                                                 |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Caveat**   | What he writes large: titles, headings, times and prices.                                                                                                |
| **Kalam**    | What he writes small: labels, buttons, navigation, answers in a form, short sentences.                                                                   |
| **Inter**    | What has to be read closely: tables, small print, how a price is made up.                                                                                |
| **Damion**   | The handwriting of the walk's last words, in four places only: the logo, the motto in the footer, the city under a picture, the red buttons on the walk. |
| **Fraunces** | The headlines of the walk, and nowhere else.                                                                                                             |

| Use                    | Size and weight                            |
| ---------------------- | ------------------------------------------ |
| Landing headline       | Fraunces, `clamp(2.9rem, 7vw, 108px)`      |
| Page title             | Caveat, `clamp(3.25rem, 6vw, 100px)`, bold |
| Section heading        | Caveat, 34px, bold                         |
| Body                   | Kalam, 16–20px                             |
| Label above a value    | Kalam, 15px                                |
| Navigation and buttons | Kalam, 16–18px, bold                       |
| Tables, small print    | Inter, 13–16px                             |

Everything is in sentence case. Handwriting is never smaller than 14px.

## 3. The drawn line

Every shape is a drawing in `public/sketch/`, stretched to fit by the utilities in `globals.css`. Under each drawing lies a plain colour of the same shape: the words can be read before the drawing arrives, or without it.

| What                            | Utility                        | How it looks                                                |
| ------------------------------- | ------------------------------ | ----------------------------------------------------------- |
| Card, search box, menu          | `drawn-box`                    | A box in ink; two drawings take turns, so neighbours differ |
| The emphasis card of a screen   | `night`                        | A piece of the night sky with torn edges and stars          |
| Something new or good to know   | `wash-cream`                   | A wash without a line                                       |
| An irreversible action          | `wash-blush`                   | An apricot wash with a wine line                            |
| Button                          | `drawn-button` and a `paint-*` | Coloured in by hand; it tilts under the pointer             |
| Form field                      | `drawn-field`                  | A box in ink; in red pencil when the answer is wrong        |
| Answer in the search box        | `dotted-line`                  | A dotted line to write on; red while it is written on       |
| Error                           | `drawn-alert`                  | A note in red pencil                                        |
| State of a flight, trip, ticket | `stamp`                        | A rubber stamp, a little crooked, always with its word      |
| Page you are on                 | `red-line`                     | A red pencil line under the word                            |
| Link inside words               | `drawn-link`                   | Underlined by hand                                          |
| Chosen option                   | `ringed`                       | A red circle around the word                                |
| Between two parts               | `line-top`                     | A pencil line                                               |
| Tick, choice, list, date, price | on the browser's own controls  | A pencil tick, a red dot, an arrow, a calendar, a balloon   |

The calendar and the list that open from a date or a choice are the browser's own and cannot be drawn.
The airports under a From or To are ours: a `drawn-box`, with cream behind the one pointed at.

## 4. The pictures

- **Page top** (`Sky`): the title on the paper, and beside it a picture that says where in the journey the page is. On a phone the picture is above the title. The account and admin pages have work to do first, so theirs is small.

  | Hour     | Picture                                   | Pages                                              |
  | -------- | ----------------------------------------- | -------------------------------------------------- |
  | `night`  | The boy under the stars with his paper    | Setting out: search, flight status, sign in, admin |
  | `late`   | Balloons and a paper plane between clouds | On the way: a flight, passengers, payment, account |
  | `dusk`   | The old man before the places he has seen | Looking back: my trips, a booking, a ticket        |
  | `valley` | The boy before the places he wants to see | Destinations                                       |

- **Places** (`PlaceLink`, `PlacePicture`): the thirteen places, straight on the paper without a frame, each with the traveler in it. Where a flight goes to one of them, its picture is shown.
- **Footer:** all the places in a row, with the motto in their sky. It starts below the first screen on every page, so a page that is still loading never shows it and then pushes it away.
- **Nothing here** (`BlankPage`): a page he has not drawn on yet. An unknown address shows him before a map.
- **Where the walk ends** (`PaintEdge`): the painting of the walk runs out in brushstrokes onto the paper.

Pictures are decoration for a screen reader unless they show the place a flight goes to. They are not printed. Every picture is drawn from strokes; a render or a photograph with a filter does not belong in the sketchbook.

## 5. Components

- **Search box** (`RAIL`): one box with a dotted line for each answer. It is the same on the landing page, the search and the flight status.
- **Card** (`CARD`), **night card** (`CARD_DARK`): see the drawn line.
- **Route:** two times or two airports with a dotted line between them, and a paper plane on it.
- **Buttons:** primary (red), secondary (ink), quiet (only a line), danger (wine), in two heights: 44px inside cards and tables, 54px for a page's main action.
- **Navigation:** Flights, Destinations and Flight status are three different things and lead to three different pages. No two links with different names lead to the same place.
- **Empty pages** say what to do next: places to start from, what the words mean, the days around a day without flights.
- **Tables** stay plain inside their drawn box: straight thin lines and Inter, because they are there to be compared.
- **On a phone** the flights come before the filters, which open with a button.

Which page uses which part of the API is in [SCREENS.md](SCREENS.md).

## 6. Motion

Movement explains a change and never only decorates. With reduced motion requested, every change is immediate.

On the landing page the visitor's scroll is what moves: the traveler walks as far as the page is scrolled and stops when it stops. Nothing walks, falls or turns on its own. Three things do play by themselves, because the visitor has arrived somewhere: the clouds are brushed on once at the start, the closing words are written once at the end, and a small plane then flies round them. The plane can be taken and moved by hand.

**His hand.** After the walk, one thing moves by itself: his hand draws the footer, and the places on Destinations, when you reach them. A picture starts small and grows while he works. The rules:

1. He has one hand. Pictures are drawn one after another, in the order of the page; the one under the pointer goes first.
2. A picture is drawn once in a visit. If it leaves the screen before half of it is drawn, he starts again when it is next reached: a page often grows while it loads, and pushes its footer down.
3. The links in and on a picture work from the start. Nothing waits for the hand.
4. The finished picture is shown at once with reduced motion, and also if the strokes do not load.
5. What he draws is the picture itself: the strokes are the ones our scripts made it with (`public/sketch/*.json`).

## 7. The landing page: the walk

**The story.** Every journey starts with a dream. Through the clouds the visitor finds John, a boy on a sidewalk at night, the places he dreams of drawn in chalk in the sky. As he climbs the hill he grows up, day comes, and one by one the drawings turn into painted places. At the top he is an old man with a cane, smiling, and at sunset sees everywhere he has been. Then a brush writes in the sky: Aeron makes dreams come true.

**The voice.** The story is about John, in the third person and the past tense, from his name to "Look how far John went." The visitor is spoken to only where there is something to do: a place to click, a button, the search. A line never moves from "he" to "you".

**The picture.**

1. One look: brush strokes on canvas. What is still a dream is a chalk line; what has been reached is painted.
2. The sidewalk is grey, with visible joints. The hours go from night through day to sunset.
3. The traveler's red scarf (`#d8281f`) is the one accent, from the first step to the last. It lies over his left shoulder, in a deeper red than the buttons, and never flies: the eye should go to the places.
4. During the walk the camera stays behind him at one distance and angle. It leaves that place only once he stands still.
5. Every place stands free: none touches or covers another, in the sky, on the way down or at the end. A test measures it (`e2e/places.spec.ts`). A phone has an arrangement of its own, over each other instead of side by side, and shows all twelve whole: at "He drew the whole world" and at the end.

**The interface on it.**

1. Every painted place is a link to its flights, with a pin and a label. Choosing a place is always possible without the picture too: the same places are buttons, reached with the Tab key.
2. "Skip to search" is on the first screen. Nobody has to walk to book a flight.
3. The picture never holds up the page. Without a graphics card the story is told in five stills with the same words and links. Nor does it try its luck: while a still is up, the device draws a few pictures out of sight, and keeps the stills if it is too slow for more (`audition` in `components/walk/pace.ts`).
4. The last picture runs out onto the paper, where the search box asks: Where to next?
5. A red button on the painting (`BUTTON_BRUSHED`) is a stroke of the same brush: short dabs of scarf red that run dry at the ends, lettered in cream like the words in the sky. The pins and the plane's label are name tags, not buttons, and stay plain cream.

Where the models, the paintings, the handwriting and the fonts come from is in [ASSETS.md](ASSETS.md).
