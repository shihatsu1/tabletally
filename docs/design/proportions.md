# Card and control proportions

Measured on 2026-12-03 from screen recordings of four commercial card-game apps (Tong-its, Pusoy Dos, Pusoy, Poker). Only numbers and principles are kept here: no frames, names, art, colours, fonts or sounds were copied, and the recordings are never committed. All values are fractions of the stage (the landscape play area). Tong-its and Poker were letterboxed to 2.00 and 1.71; Pusoy Dos and Pusoy filled a 1.44 tablet screen, so there is no phone-size footage and values are taken relative to the **height**. Single device, one frame per element: expect about +-3%.

## What TableTally uses (`src/web/lib/card-layout.ts`)

| Role | Card width / stage height | Card height / stage height | Reference |
|---|---|---|---|
| Hand | 0.151 | 0.22 | hand cards 0.216-0.223 tall, 0.157-0.167 wide |
| Table (piles, board, played) | 0.098 | 0.14 | piles 0.103-0.109, board 0.121 wide |
| Result and meld cards | 0.08 | 0.12 | melds 0.5-0.6 of a hand card |

The share is taken from `min(stage height, 0.68 x stage width)`, and the older fixed minimums stay as a floor.

## Measurements (fractions)

| Element | Tong-its | Pusoy Dos | Pusoy | Poker |
|---|---|---|---|---|
| Hand card width / height (of W / of H) | 0.079 / >=0.196 (cropped) | 0.113 / 0.216 | 0.113 / 0.223 | 0.098 / ~0.21 (hole) |
| Card height : width | ~1.34 | 1.34 | 1.37 | ~1.26 visible |
| Visible strip of a hand card | 74% | 44% | no overlap (gap 0.011 H) | ~58% |
| Selected card lift | ~14% of card height | 18% | n/a | n/a |
| Table card width / W | 0.052 stock, 0.055 discard | 0.123 played | n/a | 0.071 community |
| Meld card width / W | 0.039-0.048 | n/a | n/a | n/a |
| Hand span (13 or 10 cards) | 0.20-0.80 W | 0.16-0.86 W | rows 0.26-0.88 W | n/a |
| Avatar (diameter / W) | 0.072 | 0.070 opp., 0.122 own | n/a | 0.102 opp., 0.118 own |
| Primary action button (w x h) | 0.127 W x 0.087 H | 0.213 W x 0.094 H | 0.157 W x 0.073 H | 0.133 W x 0.078 H |
| Side circles (sort, points, auto) | 0.066-0.069 W | 0.087 W | 0.062 W | n/a |
| Turn timer ring | n/a | 0.066 W | 0.095 W | n/a |

Principles: hand cards are the biggest cards on screen and sit flush to the bottom (top at 0.76-0.80 H); the card just played is as big as a hand card; hands are straight rows; the hand is not centred when side controls exist; actions are 6-9% of the height tall (TableTally still keeps 44 px tap targets).

## Motion (60 fps)

Deal: one card about every 90 ms for your own hand, all seats at once, each flight 0.35-0.45 s, 1.2-2 s in all. Draw 0.4-0.65 s. Discard and play 0.22-0.26 s, a played card swells to about 1.25x half-way. Combination caption fades in at landing and stays 1.5-2 s. Poker: winner ribbon 0.5 s fade then about 2.5 s; pot award about 2 s; board clears about 1 s; next deal about 7 s after the showdown.
