# Art, models and fonts

Everything the painted walk on the landing page loads is in `apps/web/public/walk/`. The drawings of the sketchbook, on all other pages, are in `apps/web/public/sketch/`. The browser fetches nothing from other sites. Apart from the sources below, the pictures are project work: the places, hot-air balloons and planes are modelled in code, and the hill, path, lamps, clouds, scarf and the painting itself are made in `apps/web/components/walk/`.

| File                              | What it is                                                                 |
| --------------------------------- | -------------------------------------------------------------------------- |
| `places.bin`                      | The twelve landmarks, the palms, the balloons and the plane. Project work. |
| `young.bin`, `grown.bin`          | The traveler as a boy and as a man; each file holds two ages of one body.  |
| `walk.json`                       | How his hips, back, head and arms move when he walks and stands.           |
| `motto.json`                      | The closing words, as the strokes of a hand.                               |
| `brushes.png`, `canvas.png`       | Brush marks and canvas weave, from the author's portfolio. Project work.   |
| `stroke.webp`                     | The brush stroke under the red buttons, painted by our own script.         |
| `clouds`, `boy`, `man`, … `.webp` | Stills of the walk: shown while it loads and where it cannot be drawn.     |
| `clouds-tall`, … `.webp`          | The same stills for upright screens. Project work, like the others.        |

The picture that a shared link shows, `apps/web/app/opengraph-image.jpg`, is a photo of the end of the walk. Project work too.

## The sketchbook on the other pages

All project work: drawn stroke by stroke by our own scripts, in ink and watercolour. No model, photograph or downloaded picture is used.

| File in `public/sketch/`                            | What it is                                                                             |
| --------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `night`, `late`, `dusk`, `valley` `.webp`           | The pictures at the top of the pages.                                                  |
| `places/*.webp`, `places/small/*.webp`              | The thirteen places; the small ones are cut out of the paper, for cards.               |
| `footer.webp`, `footer-phone.webp`                  | All the places in a row, with the motto in the sky.                                    |
| `footer.json`, `footer-phone.json`, `places/*.json` | The strokes of those pictures in the order they were made. His hand repeats them.      |
| `hand.webp`                                         | The hand.                                                                              |
| `blank.webp`, `lost.webp`                           | The empty page, and the boy before a map.                                              |
| `night-card.webp`, `night-inside.webp`              | The torn edge of a night card, and its stars.                                          |
| All others                                          | Boxes, buttons, stamps, lines, ticks and icons; `globals.css` says where each is used. |

One file is left of the painting: `public/paint/edge.webp`, the brushstrokes in which the walk ends.

## The traveler

He is a fictional person. His parts are from MakeHuman and its asset packs, all released as [CC0](https://creativecommons.org/publicdomain/zero/1.0/).

| Source                                                                                                          | Used for                                                                                                                                         |
| --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| [MakeHuman data](https://github.com/makehumancommunity/makehuman/tree/master/makehuman/data)                    | The body, its shapes from child to old man, the smile, the eyes.                                                                                 |
| [MPFB standard rigs](https://github.com/makehumancommunity/mpfb2/tree/master/src/mpfb/data/rigs/standard)       | Joints and skin weights: `rig.mixamo.json`, `weights.mixamo.json`. The name describes the bone names; no Adobe character or animation is used.   |
| [MakeHuman system assets](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html) | `short02` hair, `eyebrow003`, `male_casualsuit02`, `fedora01`, and the colours of the skins `young_caucasian_male` and `old_caucasian_male`.     |
| [Margaret Toigo, Suits 01](https://static.makehumancommunity.org/assets/assetpacks/suits01.html)                | `toigo_male_suit_3`, lengthened into a coat.                                                                                                     |
| [Margaret Toigo, Shoes 01](https://static.makehumancommunity.org/assets/assetpacks/shoes01.html)                | `toigo_ankle_boots_male`.                                                                                                                        |
| [Quaternius, Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html)          | `Walk_Loop` and `Idle_Loop` (CC0), taken over through the author's portfolio. The legs are worked out in `gait.ts`, so the feet hold the ground. |

## Lettering

| Source                                                         | Licence               | Used for                                                                                                                                     |
| -------------------------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| [Damion](https://github.com/google/fonts/tree/main/ofl/damion) | SIL Open Font License | The handwriting of the closing words, traced stroke by stroke. The r and the A are redrawn. As a font, for the logo and the names of cities. |
| [Caveat](https://github.com/googlefonts/caveat)                | SIL Open Font License | Titles, headings, times and prices in the sketchbook.                                                                                        |
| [Kalam](https://github.com/itfoundry/kalam)                    | SIL Open Font License | Labels, buttons and short text in the sketchbook.                                                                                            |
| [Fraunces](https://github.com/undercasetype/Fraunces)          | SIL Open Font License | The headlines of the walk.                                                                                                                   |

These fonts, and [Inter](https://github.com/rsms/inter) (SIL Open Font License) for tables and small print, are served by the site itself through `next/font`.

The scene is drawn with [three.js](https://threejs.org) (MIT).
