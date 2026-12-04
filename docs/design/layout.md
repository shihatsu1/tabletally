# Table-first play layout (2026-12-04)

Normal landscape play uses the felt as the base layer below the header. Seats overlap its upper rim; my status is at bottom left, the hand is at the bottom between the side controls, actions overlap the lower rim, and tools sit at the right edge. Seat names truncate and scores retain their captions. The turn banner remains in the header. The felt centre reserves its upper 15%, side 9%, and the hand height plus 40 px below for overlays. Pusoy arrange instead reserves the side 12% and lower 18% for its controls. Poker places its ordinary actions at the right edge; raise decisions use the central action area. Tong-its places the two opponents' melds at the sides and the player's melds lower left, with piles in the middle. Card minimums and Tong-its bleed remain in card-layout.ts and zones.ts. Results, large text, and narrow upright windows retain their flow layout. These dimensions describe normal play; they do not prove that every game centre fits at every size.

The historical draft and as-built notes below describe the previous stacked layout and are retained for context.

# Layout system (Phase 2 draft, not implemented yet)

Status: **approved 2026-12-04** (the user accepted every recommendation in the decisions list at the end: Tong-its option A, seats leave the rim, compact tile, results lose the bottom Deal row, abbreviated big totals, 24 px strips kept as a standing exception with scrub-select and keyboard arrows, void-last-hand keeps its confirm dialog, Large tiles recorded as a known gap and not built). Phase 3 implemented on branch `layout-zones` (see "As built" at the end). Mockups: `~/Movies/TableTally audit 2026-12-04/phase2/boards/` (BEFORE = real app, AFTER = mockup built from the real tokens, fonts and card sprite; `mockup-source/index.html` regenerates them). Audit evidence: `docs/audit/layout-2026-12-04.md`.

## Why the old layout overlaps

`Table.svelte` draws ONE absolutely positioned rim (`.rail`, inset `54px 0 calc(29cqh + 8px)`) and a separate CSS grid, then places seats, the turn plaque, actions, tools and the hand into that grid with a different set of overrides for each state (`finished`, `expanded`, `straight`, `topOccupied`, each aspect ratio, each height breakpoint). The rim and the grid cells can drift apart, so seats, buttons, piles and melds land on the rim. Nothing stops two things sharing a cell. Opponent tiles live in 17% side columns, so names collapse to "Co...". Tong-its hides the own tile (`tong-its/Play.svelte:376`) to buy room.

## The idea: five zones, one rule

The stage (the landscape play area; an upright phone shows it rotated) is a grid of **zones stacked top to bottom. Every zone owns its box. Nothing is placed across a zone boundary, and the rim belongs to the table zone only** (it is the table zone's own border, not a separate drawing). Things that must not overlap therefore cannot, because they live in different boxes.

```
 H = stage height, W = stage width, pad = 12 px + safe area on each side
 +---------------------------------------------------------------+
 | 1 HEADER     title | turn banner or hand-over actions | tools  |  44 px
 | 2 OPPONENTS  one row of seat tiles (same component)           |  46-60 px
 | 3 TABLE      framed felt: piles, melds, board, pot, played    |  the rest
 | 4 ACTION STRIP  MY STATUS | actions | tools                   |  48-56 px
 | 5 HAND       my cards, straight row, may bleed off the bottom |  card height + 8
 +---------------------------------------------------------------+
```

Result screens swap zones 2 to 5 for one **result zone** (below).

### Zone sizes (proportions of H, with floors and ceilings)

| Zone | Height | Floor | Ceiling | Notes |
|---|---|---|---|---|
| Header | 44 px | 44 | 52 | tap-target height; never shrinks |
| Opponents | 0.15 H | 46 | 60 | 0 when there are no opponents on this row |
| Action strip | 0.13 H | 48 | 56 | same height as an opponent tile so the own tile matches |
| Hand | visible card height + real selection lift (14% of card height) | | | card height = 0.22 H (card-layout.ts hand share, width .151); **Tong-its on phones: 0.30 H today** (e2e rule, `tools/e2e.mjs:128`), see the Tong-its decision below |
| Table | the rest, then minus the bottom safe area | inner content 70 px (a 36 px table card is 52 px tall + a 14 px caption + 4 px) | none | if the inner content falls short, apply the shrink order below |

**Budgets, computed (not estimated)** from the zone formulas with the real card floors from `card-layout.ts`, the bottom notch inset (21 px, only at 844x390 and larger notched phones) and the full 14% lift. "Inner" = table zone minus both rims; "need" = a table card at its floor + caption. Pusoy Dos and Poker fit everywhere with no bleed; Tong-its does not:

| Size (bottom inset) | Tong-its card H, no bleed: inner / need | with 22% bleed: inner / need |
|---|---|---|
| 568x320 (0) | 41 / 70 short | 62 / 70 **short 8** |
| 667x375 (0) | 62 / 75 short | 87 / 75 ok |
| 740x340 (0) | 54 / 72 short | 76 / 72 ok |
| 844x390 (21) | 51 / 76 short | 77 / 76 ok (1 px) |
| 932x430 (21) | 70 / 79 short | 98 / 79 ok |
| 1180x820 (0) | 419 / 132 ok | 459 / 132 ok |
| Pusoy Dos, Poker, any phone | 70 to 109 / 70 to 79 ok | ok |

(Earlier drafts used "about 82 px" and a lift of 8 px; Codex review found both wrong and they are corrected here. 375x667 and 390x844 use the rotated stage, so they equal the 667x375 and 844x390 rows.)

**Tong-its decision.** The 0.30 H hand-height rule came from the app's own e2e check, not from the reference apps (which crop smaller hands, `proportions.md`). At 568x320 it cannot be honoured without crowding the table, even with the bleed. Options, recommended first: (A) at stage height <= 340 use 0.27 H for Tong-its (a 86 px card, still taller than the 70 px of every other game) with the 22% bleed: inner 71 / need 70, fits; (B) keep 0.30 H and drop the opponent row at that size, moving the two opponent tiles into the meld-lane headers inside the table (as the result screens already do), which frees 50 px; (C) bleed up to 30% (a third of the card). A is the smallest change; it relaxes one test constant (`tools/e2e.mjs:128`) and needs your approval.

Hand bleed: a hand may run off the bottom edge by **at most 22% of its card height** (never the index corner, which is top-left). Used only when the table zone would otherwise fall under its inner-content need. Selected cards lift 14% of their height and the zone includes that lift, so a lifted card never crosses into the action strip.

Columns: single column across `W - 2 pad`; content max width 1180 as today. Rim: 8 px, 6 px when H <= 340. The `.rail` element and its inset arithmetic are deleted.

### Shrink order when space runs out (always in this order)

1. Decorative: rim 8 -> 6 px, shadows, gaps 6 -> 4 px.
2. Tile sub-line becomes a short tag ("Fold", "All-in", "Out"), or is dropped on the own tile when the strip is narrower than 150 px (the number and its label word stay).
3. Secondary action buttons lose their words and keep their icon at 44x44 (Hints, Clear, Sort); the accessible name stays.
4. Table cards (piles, melds, board, played) shrink to the floor `cardMinimum(H,'table')` (36 px phone), meld lanes overlap down to a 24 px strip.
5. Still no room: a "+N" chip replaces the overflow melds and opens a sheet; remaining actions go behind a "..." overflow button (44x44).
6. **Never** shrunk or hidden: hand cards below their share, tap targets below 44x44, the own status tile, any label or number the player needs, contrast.
**Nothing on a play screen scrolls.** Sheets (Points, menu, help) may scroll.

## Components and rules (the same everywhere)

### Seat tile (opponents and me; one component, `SeatAvatar`)

`[avatar 34] name (1 line, ellipsis only after ~10 characters) / sub-line  |  score`
- Name gets the full middle column. Tile width = (row width - gaps) / number of tiles. **Compact tile whenever the tile would be narrower than 160 px** (for example 5 opponents on any phone, because notch insets take 118 px at 844): no avatar circle, the name on its own line across the full width, the sub-line and score beneath it, so "Computer 5" never becomes "Co...".
- The number at the right is always the **game score**. In the own tile and in tiles >= 120 px wide it carries the word "Score" beneath it. A second number always has its own label word: "Cards 12", "Chips 100", "Hand 83", "Bet 1". Chips, hand points and game score are never shown as bare, unlabelled numbers.
- States (turn, fold, out, dealer, crown) are tile styling or short tags inside the tile's own box; no floating badges.
- Display only: totals above 5 characters abbreviate (1.2M, -10M), the full exact number is in the Points sheet. Scoring is untouched.

### My status = the first item in the action strip, in every game

Same tile, with a "YOU" tag and a thicker brass border. Same place in all four games, never hidden. Sub-line by game: Pusoy Dos "Cards 11", Pusoy "Ready"/"Setting", Tong-its "Cards 13" (like the opponents), Poker "Chips 100". **One number, one place:** Tong-its hand points appear only in the labelled "Hand 83" chip in the strip (found in the design critique: the first mockup showed it twice).

### Header

Left: table name and game. Centre: the **turn banner** (turn ring + one line) during a hand, or the **hand-over actions** (Options + Deal the next hand, or "Waiting for the host to deal" for everyone else) after it. Right: mic, quick phrases, Points, menu (four 44 px buttons, 4 px gaps = 188 px). **Width budget at the 544 px content width of 568x320: tools 188 + title >= 64 + banner = the rest (about 290 px).** **Truncation priority:** the game line of the title hides first, then the table name ellipsizes down to 64 px, then the banner text ellipsizes; the ring, the tools and the title's first characters never overlap. Banner text is written short ("Your turn", "Computer 2 is thinking"); a phase hint ("discard") appears only when it fits. The ring (countdown) and the text are separate: a refused-move or reconnect message replaces the text only, never the ring, so the remaining time is always visible. The plaque and countdown are no longer in the table zone, so they cannot cover piles or seats.

### Table zone

The frame is the zone's own border. Content is laid out in lanes inside it, sized from the zone's own container (`cqw`/`cqh` of the zone), never from the viewport.
- **Piles and labels**: a pile's caption is a text line under it inside the lane ("Stock 14", "Discard 1", "Pot 5"). Counts are words in the caption, never a badge over a card.
- **Melds** (Tong-its): one lane per player, side lanes for opponents, bottom lane for mine; hidden melds show a small lock glyph in the lane caption, not on a card.
- **Played cards** (Pusoy Dos): the played combination centred, caption beneath ("Computer 3 played a pair").
- **Board and pot** (Poker): five slots centred, caption "Pot 5 - blinds 1/2" under them.
- Cards over cards only where a card row overlaps by design (hands, melds, rows). Text never goes on a card.

### Action strip

`[my status] [actions, centred] [tools]`. Enabled actions are solid fills at full contrast (green go, red stop, brass primary, felt-700 plain). **Disabled actions are opaque, dashed, `--cream-dim` text (>= 4.5:1 on `--felt-900`), never translucent over the felt**, and a one-word reason where it helps ("Pick a card"). Tools are a labelled "Hand 83" chip (Tong-its) and Sort. Tap targets >= 44x44, gaps >= 6 px.

### Result zone (replaces opponents, table, actions and hand)

- One **column per player** (rows when 2 players in portrait): header = avatar, name, crown for the winner (inside the header, no absolute badge), "Round +5 - Score 5". **My column is highlighted and titled "You"; there is no separate tile or "you" panel** (this removes the duplicate).
- Pusoy: three rows per column; each row has a text line above its cards ("Front  Flush  tick") that wraps rather than clips; cards **fit the zone**: width = the largest that fits, never below the result floor (30 px on phones, `cardMinimum(H,'result')`) and never above 0.115 H (the critique found 120 px of unused space at 844x390 when cards stayed at the floor).
- Hand-over actions live in the header centre; the options button reads "Options" from 700 px wide and is an icon with an accessible name below that. The stake and turn-time inputs move into a **Hand options** sheet with visible labels ("Stake per point", "Turn time").
- Tong-its, Pusoy Dos and Poker results use the same zone with their own cell content (hand panels with "Points in hand: 45", finishing order, showdown strip).

### Per-game content

| Game | Opponent tile sub-line | Table zone | Action strip | Hand |
|---|---|---|---|---|
| Pusoy Dos (2-4) | Cards N | played combination + caption | Hints, Play, Clear, Pass | 13 or 17 cards, 24 px strips minimum |
| Pusoy (2-4) | Ready / Setting | my three rows (arrange); reveal columns after | Swap middle/bottom, Confirm | held rows live in the table zone, hand zone is dropped while arranging |
| Tong-its (3) | Cards N | stock + discard with captions, three meld lanes | Draw / Fight, Discard, Hand chip, Sort | 0.30 H tall on phones, bleed if needed |
| Poker (2-6) | Chips N or Bet N or Fold | board, pot caption | Fold, Call/Check, Raise | 2 hole cards centred |

## Screens and states the first draft left out (Codex review, 2026-12-04)

**Pusoy arrange** (mocked: `boards/board_pa_*`). The audit's worst screen. No opponent row and no hand zone: the held 3/5/5 rows are the table content, vertical step 44 px (the interactive minimum, as `HeldRows`), cards at the 48 px hand floor, a text label to the right of each row ("Top - High card", wrapping, never clipped). Opponent status moves into the banner ("Arrange - waiting for 3"); the ordering warning is a glyph + word in the banner, not a text column. Strip: my tile, "Swap middle/bottom", "Confirm my hand" (green, solid). Fits 568x320 with about 30 px to spare.

**Action strip modes.** The strip has two modes. *Standard*: my tile, the centred actions, tools. *Decision*: the centre becomes the decision set and the tools hide: Tong-its take-discard and meld choice (Meld / Cancel), a fight call (Fold / Challenge) and its waiting state; Poker **Raise** (an amount slider 44 px tall, quick-amount chips, Confirm / Cancel, all inside the same 48 to 56 px strip, the board and hand stay visible). Every state of `tong-its/Play.svelte` and `poker/Play.svelte` needs its decision-mode content listed before Phase 3 starts (not yet mocked).

**Seats and order.** The opponent row is ordered clockwise starting with the player after me, left to right, so turn order reads in one direction; with one opponent (2 players) the tile is centred, at most 220 px wide; with two (3 players) they sit at the two ends. The dealer is a "D" tag inside the tile. Transient seat information never floats: a quick phrase replaces the tile's sub-line for 2.5 s ("Well played!" with a small tail glyph); a voice clip replaces it with a waveform while playing, and tapping the tile (46 px tall) replays it; the challenge/fold answers are tags in the sub-line.

**Concurrent feedback.** Decisions (fight, meld choice) live in the strip, not the banner, so a 2 s refused-move or reconnect message can never hide a pending challenge. Result callouts ("Tong-its!", "Scoop!") are the last line of the result zone header, not overlays.

**Result zones for the other three games** (not mocked): Tong-its = three hand panels with "Points in hand: 45" and the winner ribbon in the panel header; Pusoy Dos = finishing order and cards left per player; **Poker showdown and last hand** = the board and pot caption on top, then one lane per shown hand (up to 5: two cards at the 30 px result floor = about 54 px wide, name, hand category, winning cards outlined), mucked and folded players as text tags under the lanes (live showdown and saved old hands keep their different visibility rules). Last hand renders the same zone inside the Sheet, which is shorter, so the zone must be tested at the Sheet's height.

**Waiting room** (not mocked). Same zones: header; the seat row with free seats as dashed tiles (names, rename, mic live in the tile, 44 px targets); the invite card (QR, code) in the table zone; options and host key in a second column that may scroll on its own (it is a page, not a game screen). The reaction row sits in the strip. Acceptance: no overlap at all 10 sizes, free seats never on the rim.

## Interaction rules (interaction-design review of this draft)

Posture: **transient**. A move takes seconds, players are friends at one table and mostly intermediates, so the common path (look, tap a card, tap one action) must cost the fewest taps and the strip sits in thumb reach at the bottom (Fitts).

- **The header banner is the one feedback channel.** Exactly one state at a time, in this priority: Reconnecting (table dims, tile stays visible) > refused move (2 s, `role=alert`, then the previous state returns) > my turn with the countdown ring > "Computer 2 is thinking" > idle > hand-over actions. No overlay ever floats over the table for feedback; the old refused-move overlay is removed.
- **Disabled does not mean silent.** Disabled actions stay focusable (`aria-disabled`); tapping one shows its reason in the banner ("Pick a card first", "Wait for your turn", "Nothing beats the pair"). This is modeless, instant, and replaces guesswork.
- **Selection flow.** Tap lifts a card 14% (120 ms); tap again lowers it; Clear drops all; Play enables when the selection is legal. No double-tap-to-play (accidental plays). After Play the strip is disabled until the server answers; a button that waits more than 400 ms shows "Playing...".
- **Destructive-feeling actions use guards, not confirmation dialogs** (confirmations teach people to tap through): Pass and Fold are stop-red and sit at least 12 px from Play/Call (the strip keeps 6 px gaps elsewhere). **Fold stays available at all times** (Codex review: disabling it when Check is free would change a permitted action, which is out of scope); Poker's fold/check pre-action stays as it is. Voiding the last hand keeps its confirm dialog by the earlier user decision, but note `restore` already exists, so an undo toast would be the lower-excise option: left for you to decide.
- **Hand-over flow.** "Deal the next hand" is one tap in the header (the host only; everyone else sees "Waiting for the host to deal", not a dead button). Stake and turn time are remembered from last time (already stored) and live in the labelled Hand options sheet. No auto-deal (earlier decision).
- **Pusoy reveal can be skipped**: tap the result zone or the banner's "Skip" to show all rows at once. Nothing blocks input for more than 300 ms except this staged reveal, and it is skippable.
- **One Sheet component** for menu, Points, help, hand options, discard pile and last hand: opens with focus inside, closes on Esc, on the scrim, and on a visible Close button (never a gesture alone), scrolls inside itself, never taller than the stage minus the header.
- **Hold-to-talk stays spring-loaded** (active only while held), the safest mode.
- **Feedback timing**: press state under 100 ms, card flight 260 ms (existing), result tick and delta fade 1.5 s, nothing animates longer than 650 ms except the Pusoy reveal.

Open (needs a mockup, not decided): **Pusoy Dos hint chips**. The old UI showed them above the hand; the strip has no spare height. Proposed: a transient popover over the table zone only, dismissed by choosing a chip, never over the hand or the strip.

## Accessibility requirements (WCAG 2.2 AA audit of this draft, 2026-12-04)

Contrast values were computed from the mockup's real colours. Tier 1 = fix before implementation ships, Tier 2 = same phase, Tier 3 = backlog.

| Tier | Finding | WCAG | Requirement written into the system |
|---|---|---|---|
| 1 | Pile and pot captions are 11.5 px `--cream-dim` on the lighter middle of the felt: **3.77:1, fails** | 1.4.3 | Text on felt uses `--cream` (>= 6:1 on `--felt-600`). `--cream-dim` is allowed only on dark surfaces (tiles, buttons, result columns: 8 to 10:1). |
| 1 | Overlays (sheets, Tong-its discard pile, Last hand) open without moving or trapping focus and leave the table reachable behind them | 2.4.3, 2.4.11, 4.1.2 | One shared Sheet: focus moves in, Tab is trapped, Esc closes, focus returns to the opener, everything behind is `inert`. No overlay is built any other way. |
| 1 | Crown, tick, cross, equals and the dealer "D" carry meaning as glyphs | 1.1.1, 4.1.2 | Each has a text equivalent: crown = "Winner", tick/cross/equals = "won/lost/tied this row", visible "Winner" word on columns >= 130 px wide. Colour is never the only cue: signs (+/-) and glyphs are already present. |
| 1 | Icon-only buttons at narrow widths (Hints, Clear, Sort, Options) | 4.1.2, 2.5.3 | Visible label at >= 700 px; below that icon + `aria-label` equal to the visible word, plus a `title`. |
| 2 | State cues on tiles (turn, fold, out) were border/opacity only | 1.4.1, 1.4.11 | Turn = brass-soft ring (>= 3:1) AND the header banner says whose turn; fold/out = a text tag ("Fold", "Out"); disabled action = dashed border AND dim text AND a reason word where useful. |
| 2 | Turn banner changes (your turn, thinking, refused move) are not announced | 4.1.3 | Banner is `role=status` (polite); a refused move replaces the banner text for 2 s as `role=alert`; the countdown is announced at 10 s and 5 s only. |
| 2 | Reveal stagger, glow, ring and shake | 2.3.3, 2.2.2 | Under `prefers-reduced-motion` the ring is a static arc **with the seconds still printed inside it** (so remaining time stays visible), the Pusoy reveal shows all rows at once, glow and shake are off (already true for the old screens; the new components must keep it). |
| 2 | Hand cards that bleed off the bottom edge (Tong-its, <= 22%) | 2.4.11 | The focus ring is drawn inside the visible part; the index corner is never cropped. |
| 2 | Fanned cards expose a 24 px strip, but this task's rule is 44 px targets | 2.5.8, task rule | The existing CLAUDE.md exception (axe target-size on fanned cards) does not resolve the newer 44 px rule. Options: (A) keep the 24 px strip as a standing exception and add keyboard arrows plus a touch **scrub-select** (slide a finger along the fan, an enlarged preview of the card under it floats above the hand, release selects); (B) when the hand is 11 cards or fewer the step is already >= 44 px, so only 12 to 17 card hands rely on the exception. Recommended: A with B's rule. Needs your decision; nothing shrinks or curves the hand either way. |
| 2 | A fixed, no-scroll stage cannot reflow at 200% text zoom on a 320 px-tall screen | 1.4.4, 1.4.10 | **Not met by this design and not provable by it.** The honest position: all text >= 11 px, names 12.5 px, tokens in rem, and a proposed **Large tiles** option (bigger tiles and captions, fewer per row, its own no-scroll budget still to be designed and tested). Until that exists, record 1.4.4 as a known gap, as the app already does for target size. |
| 3 | "Score" caption is 10 px | none (best practice) | Raised to 11 px. |
| 3 | Opponent tile borders are 2.2:1 against the felt | 1.4.11 (decorative) | Allowed because name and score identify the tile; the own tile and turn ring use full brass (>= 3:1). |

Contrast table (computed): go button 7.0:1, stop 5.6:1, brass primary 11.4:1, plain button 7.8:1, disabled text on its fill 8.9:1, sub-lines on tiles 10.1:1, + and - numbers 11.3 and 8.2:1, YOU tag 10.5:1, light mode text 4.9:1 and accent 5.3:1. Only the felt captions failed.

## Edge cases the system must survive (all in the coverage matrix)

24-character names (ellipsis in the tile, full name in Points), 17 cards, totals of 999,999 and negatives, four or more melds, empty piles, reconnecting banner (dims the table, tile stays visible), 5 opponents at 568 px wide, upright phones (rotated stage), tablets (same system, bigger clamps), dark/light, English/Filipino (longer strings: sub-lines are tags, captions may wrap to two lines inside their lane).

## What changes in the code (Phase 3 outline, not done)

- `Table.svelte`: replace the rim + overrides with five named grid areas; the rim becomes the table zone's border; delete `.rail`, `.straight`, `.expanded`, `.finished` row overrides; add a `result` mode that merges zones 2-5.
- `SeatAvatar.svelte`: compact variant; labelled sub-line; "Score" caption.
- `PlayTable.svelte` / each `Play.svelte`: move the plaque and the clock into the header centre slot; move actions, own tile and tools into the action strip; drop `tong-its/Play.svelte:376`.
- `card-layout.ts`: hand share per game and the bleed rule; result floor unchanged.
- Result screens: the result zone and the Hand options sheet.
- Tests (Codex review): the rim check in `layout-check.mjs` targets `.rail`, so it must be rewritten for the zones; **do not make zero findings a gate until the known false positives are resolved.** Add: zone and inner-content bounds per size including the bottom safe area, card floors, visible card height and bleed, selected-card bounds (lift stays inside the hand zone), the real hit region of overlapped cards (not the card rectangle), seat order and uniqueness, score and unit labels, result-zone content (valid 3/5/5 rows, no wrapped clip), keyboard focus order and focus return for every Sheet, reduced-motion, timer/reconnect/transient-message fixtures, real pixel contrast, and unit tests that run the zone arithmetic for 2 to 6 players and all ten sizes.

## Decisions this draft needs (flagged, not made)

1. **Seats leave the rim.** The old look had tiles sitting on the table edge. The new one frames the felt and puts tiles in their own row above it. This is the change that prevents the overlaps; it alters the "sit at a table" feel.
2. **Tong-its hand height (A, B or C above)**: recommended A, 0.27 H with up to 22% bleed at stage heights <= 340, which relaxes the 0.30 H e2e constant. This is the one place the system and an existing test disagree.
3. **Poker 5+ opponents** use the compact tile without an avatar circle.
4. **Result screens** lose the bottom Deal row; the Deal and options controls move to the header.
5. Abbreviated display of very large totals in tiles.
6. Voiding the last hand: keep the confirm dialog or switch to an undo toast (both are possible; `restore` exists).
7. **Fanned-card touch targets**: keep the 24 px strip as a standing exception with scrub-select and keyboard alternatives (recommended), or something else.
8. A **Large tiles** setting (bigger tiles and captions, fewer per row) as the 200% text-size mitigation.


## As built (Phase 3, 2026-12-04)

What differs from the draft above, and why:
- **Lift is 13.76% of the card height**, not 14%: the fan sizes a card as `(box - 4) / (1.4536 + .2) x 1.4536`, so the hand box is card + lift + 6 px (a hair over, so rounding never lands under the card minimum), centred on the zone with `top: -3px`.
- **Tong-its bleed (22%) applies on every phone** (stage height under 700), not only at 340 and below: the budget table above already assumed it. Card height is 0.30 H, 0.27 H at 340 and below, 0.22 H on tablets. `tools/e2e.mjs` accepts 0.27 at <= 340 (approved).
- **Result strip keeps the result total and the quick phrases** (the draft dropped the strip to buy room). The Pusoy "Comparing the Bottom row" legend lives there while the reveal runs. Header centre holds Options + Deal next.
- **The own tile is hidden on result screens** because the viewer's own result column already is their status (no duplicate tile).
- **A narrow unrotated stage (< 560 px, an upright desktop window)** uses a two-row strip: my tile and tools above, the actions below.
- **Plain strip buttons carry a felt fill**, because on a light page the strip sits on cream and cream text would vanish.
- **The Last hand button moved into the header** (next to Points), not onto the felt.
- **Quick reactions and phrase bubbles** keep floating above the tile for 2.5 s (transient, over the felt's top edge, never over cards); the draft's "replace the sub-line" idea was dropped to keep the animation.
- **Not built (listed, not hidden)**: "Large tiles"; focus ring clipping for a bleeding hand.

Added after the Codex implementation review (same day): the Tong-its pot box animation target is `.potbox` (it lives in the header banner); opponent seats stay in the DOM, hidden, while Pusoy hides the row, so flights and payout coins still land; collapsed Tong-its melds keep a hidden `data-animation-meld` target at the +N chip; during a Poker raise my tile stays as a compact tile; Pusoy Dos hints are a one-row decision mode that closes when a chip is chosen; scrub-select uses pointer capture on the fan and only `pointerup` selects; Sheet returns stray focus; the hand layer sits below the strip except while a scrub preview shows; the Pusoy reveal has a Skip button.

Waiting-room seats now use a normal-flow grid, with an invite alongside and separately scrolling host options; join reclaim opens in a Sheet. Home fields have visible labels and larger choice targets. Tong-its fight answers use the decision strip, leaving a non-interactive flash.

Round 2: waiting-room seats, controls and the horizontal invite use separate normal-flow tracks, with host options scrolling independently; Home More uses one column below 900 px. The Tong-its fight flash occupies the decision-strip text, its turn banner is shortened, and meld fit accounts for layoff target widths.

- Fight announcements flash for every player over the strip text; waiting players still see who answers.
- During a fight, only the answering player's tools hide; waiting players keep Hand and Sort.
- Waiting-room seats sit inside a padded felt-and-brass panel, with rising reaction bubbles.

Round A: The header banner shows one timed notice, including refused moves and reasons for unavailable strip actions, while retaining the turn clock. Voiding a hand shows a temporary header notice to the table with a host-only restore action; the host confirmation remains. Server errors also appear inside an open menu or Points sheet.


Round B (local): Large text is persisted per device and available in the navigation and play menu. It enlarges UI type by 150%, allows the play area to scroll, and lets opponents and controls wrap; card artwork retains its size. This is intended as the app-provided resize-text route for WCAG 1.4.4, but 200% browser text zoom and WCAG 1.4.10 reflow have not been verified and cannot be claimed from this change alone. Some content, including long names and card artwork, may still require separate accessibility treatment. The crowded coverage scenes accept `large=1`; visual verification remains required. The waiting disclaimer has its own grid track, short Home layouts are compressed, own Poker status has more room, and compact totals are accepted by the detector.

Round C (local): Large text scales UI type to 150%, wraps header content, player names, result labels and controls, preserves avatars and score captions, and allows the play screen and sheet bodies to scroll. Coverage schedules both languages at 568x320 and 932x430 for every crowded scene player count, waiting rooms and Home. Browser rendering and WCAG 1.4.4/1.4.10 conformance remain unverified.
