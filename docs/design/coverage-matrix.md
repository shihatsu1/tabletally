# Coverage matrix (template)

Every UI change must pass this matrix for all four games before it is called done. No sampling.
`node tools/coverage.mjs` fills it in (dev server only; images go to a temp folder, never the repo).
Each cell is one of: `OK`, `PROBLEM (finding id)`, `N/A (reason)`, `UNREACHABLE (why)`.

## Sizes (CSS px, deviceScaleFactor 2)

| Name | Size | Touch | Notes |
|---|---|---|---|
| small phone | 568x320 | yes | iPhone SE class, held sideways |
| small phone | 667x375 | yes | |
| medium phone | 740x340, 844x390 | yes | only 844x390 has simulated notch insets (59 px at the sides, 21 px at the bottom) |
| large phone | 932x430 | yes | |
| upright phone | 375x667, 390x844 | yes | the app draws the rotated landscape stage |
| tablet | 1180x820, 820x1180 | yes | the owner's device is an iPad Air M2 |
| desktop | 1280x800 | no | catches width-bound sizing bugs |

Reduced subset, also dark/light and English/Filipino: the smallest and the largest phone, at the most crowded state of each game.

## Player counts

Pusoy Dos 2, 3, 4. Pusoy 2, 3, 4. Tong-its 3 only. Poker 2 to 6 in the app (the score tracker allows up to 10; 8 and 10 cannot be played in the app, so they are N/A).

## Edge data on every screen

20+ character names (24 is the limit), the largest hand, totals of 999,999 and above and negative totals, many melds or played combinations, empty piles, reconnecting banner.

## Automatic checks per cell (`tools/lib/layout-check.mjs`)

text over text; label, badge or icon over a card; crossing the table rim; covered captions; contrast (enabled and disabled); tap target under 44x44; clipped text; off-stage; empty boxes; missing own score; duplicate tiles (a seat tile plus a separate "you" panel, or one name as the title of two tiles); inputs with no visible label; axe (a skip is announced). Known detector blind spots: contrast under textured or translucent backgrounds, the hit-testable area of overlapped cards, keyboard focus and reduced motion. Edge data runs through `?names=long`, `?totals=big|neg` (plays whole hands at the maximum stake first) and `?conn=reconnecting`.

## Shared screens

Home, More sheet, create, game and options for each game, invite (QR and code), join and lobby (open, full, started), waiting room, rename, host key and reclaim, How to play, Points and History (void and restore confirmations), quick phrases, voice button and clip, toasts and banners, callouts, confetti, refused-move shake, turn ring and countdown, connecting and reconnecting.

N/A by decision (see CLAUDE.md): export, who-pays-whom settlement, free-text chat, a separate continue-another-day screen.

## Per game

Pusoy Dos: deal, 3 of clubs lead, my turn and others' turns, single, pair, triple and five-card plays, pass, trick to beat, new trick after all pass, cards left, player out, finishing order, results under each scoring option.

Pusoy: deal, arrange 3/5/5, foul warning, confirm, waiting for others, reveal row by row, specials and bonuses, scoop, results.

Tong-its: deal, draw from stock, take the discard, meld, lay off, discard, fight and response, burned, Tong-its win, stock out, results, pot.

Poker: blinds, chip counts, betting actions, pot and side pots, all-in, folded players, showdown, uncontested win, busted and re-buy, chips in vs out (History and Points), result.
