## Hand endings at the players' seats

- When a hand ends in landscape, each player's cards now show beside their seat in all four games. Large text mode and upright windows keep the list.
- Tong-its turns all hands at the same time. A Tong-its win first gets a large presentation of the winner's cards.
- Pusoy shows its row marks after the cards have turned over. Long Pusoy Dos hands are held in two overlapped lines.
- The "Last hand" button shows a close mark while the last hand is open.

## Slower round endings

- All four games hold the last play, reveal hands in sequence and show scores and payouts at the verdict. Pusoy compares the bottom, middle and top rows in order.
- All-in Poker turns the remaining board over one street at a time. Reduced motion keeps the same pacing with instant card swaps.
- Deals, card movement, callouts and score changes move more slowly. Computer players wait longer between moves and after a deal.
- After the last hand is shown, a large sign names the winner for 2.5 seconds; the cards stay on screen.
- Pusoy Dos results give each player a full-width row, so long hands can be read (two to a row on short screens with three or four players). Cards no longer paint blank after flipping.
- Poker: your own winning tile shows the hand name under the crown instead of a cut-off "Winner".

## Pusoy Dos and Poker house rules

- Pusoy Dos starts the first hand with the lowest dealt card. The previous winner leads later hands with any legal play.
- On new Pusoy Dos tables, enabling the 2s multiplier selects once. The host can still choose per 2.
- Busted Poker players can sit out or buy back in between hands. Deals skip seats sitting out, and those seats score zero.

## The screens around the games

- One green felt theme on every screen, including phones set to light mode.
- The waiting room is one table: the invite (QR code and room code) in the middle, seats down both sides. Tap a free seat to add a computer, tap a person for options. When everyone is in, the same table has the stake, time per turn and Deal.
- Joining shows that table from the door, without names, and "+ Sit down" on the free seats.
- Points are a tally sheet (a column per player, totals fixed at the bottom) with a Summary view and a page per hand.
- The menu has three tabs: Table, Scores and Rules.
- Home remembers your last choices, offers "Back to your table", and keeps players, computers and options behind Change.
- Fixed: menu buttons that broke words apart, "1 chips = 1 units" wording, and the cut-off join code hint on small phones.

## Tong-its Draw after a lay-off

- Any lay-off onto your meld, including your own, blocks your next Draw call (group rule, 2026-12-23).
- Hard computer players keep the Draw call instead of laying off onto their own meld when their points are low.
- If someone has been offline for 30 seconds on their turn, the host (or the first connected player) can play it for them.
- The "your turn" sound plays again (only with sound on), and the screen stays awake during a hand.

## Tong-its: a run of five or more is a secret

- A run of five or more (one suit) that was never shown face up now counts like a concealed four of a kind: its holder is not burned, can fold or challenge a Draw, counts at stock-out, and the winner is paid the secret bonus. It can also be shown face down. Face-up runs and face-up fours are ordinary melds as before. Group rule, 2026-12-14. Hands already recorded keep their scores.

## Poker result on short screens

- On stages 360 px tall or less, each Poker result tile puts name, cards and score in one band, the pot sits beside the board, and the winner tag shows the hand name only; the header title yields width below 620 px so the buttons no longer cover it. Delete the four unused game thumbnails in `public/brand/`.

## Home as the felt table

- Restyle the lobby as a brass-rimmed felt table with game emblems and poker-chip controls.

## Illustrated pot, coins, chips, cards-left, dealer, crown, trophy

- Use generated illustrations for game pots, chips, seat indicators and moving coins.

## Seat avatars, felt art, result pills, Pusoy strip

- Add stable seat portraits and subtle felt artwork; keep Poker result deltas clear of cards and improve Pusoy reveal labels and controls.

## Result moment, disabled style, header, score triangles

- Clarify the in-game header and result scores, and use solid low-emphasis disabled controls.

# Changes

## 3D table (2026-12-06)

- Give the felt a gently tapered brass rim, deeper front edge and soft ground shadow while keeping game content flat.
- Soften the taper and round the corners; keep Pusoy, expanded and large-text tables rectangular for their denser layouts.

## In-house SVG deck (2026-12-05)

- Replace the raster sprite with an in-house SVG deck for faces and backs, including animated cards. The old deck and its public-domain credit are retired.

- New Pusoy tables default to royalties paid only by opponents beaten in that row; existing table settings are preserved.

# Round B (local)

- Add a persisted Large text setting, scrolling play layout and crowded-scene coverage variants. Resize-text and reflow conformance remain unverified without browser testing.
- Make room for Poker status and narrow banners; fit short Home screens, separate the waiting-room disclaimer, remove empty seat controls and accept compact totals in layout checks.

# Changelog

All notable changes to TableTally. Dates are in Asia/Tokyo. Codes in brackets are the findings of the 2026-11-14 pre-release audit.

## Waiting room and AI names (unreleased, 2026-12-05, evening)

- **Computers are named "AI 1", "AI 2", ...** (shown in capitals like every name); the UI labels say "AI" instead of "Computer" (English and Filipino). Tables created before this keep their old "Computer N" names until they expire.
- **Waiting room**: the options column no longer runs under the footer (grid row fixed, 4 px gap, soft fade at the bottom edge shows there is more to scroll to); a narrow seat tile (three or more seats beside the options on a phone) drops its avatar so the edit button never covers the name; QR card no longer touches the toggle row; the Tong-its pot panel is opaque so it reads in light mode.
- **Before the deal** the empty felt shows "Everyone is seated. Tap Deal to start the hand." (or "Waiting for the host to deal.").
- **Home** keeps its level-one heading (visually hidden on short screens) for screen readers.
- **Poker**: the board clears the top seat badge on the shortest phones; a tile with the dealer disc, chips and state wraps instead of cutting the chips off.
- Layout checker: scroller handling now clips each element to its scrollers before judging overlap.

## Tong-its screen fixes, payout details, counter-clockwise seats (unreleased, 2026-12-05, later)

- **Scores** on seat tiles show the number only; green is up, red is down (no + or -). Screen readers still hear the signed total.
- **Turn timer** moved from the header into the avatar circle of the player whose turn it is (digits replace the initial; with no limit just the ring). The turn light is a bright pulsing gold ring that no longer clips at the stage edge.
- **Draw / Fight** is shown only when it can be called (a meld shown, nobody laid off onto it, start of the turn); Take only when the top discard makes a meld; the discard-count circle is gone (the Pile button or a tap on the top card opens the pile).
- **Melds** never collapse into a "+N" chip: every meld is shown, wrapping onto overlapping rows (a fixed visible strip per card, the full index incl. "10" readable); an area too short for all rows scrolls. The draw-blocked lock is a badge inside its own meld.
- **Discard pile** view is the same big overlapped row as the hand, scrolling sideways if very long.
- **Payout details**: every round in the Points sheet opens with a table (categories as rows, players as columns, Total row; green/red, crown on the winner), newest round open first, available for all rounds. Rounds without a breakdown keep the old totals list. `src/web/lib/payout.ts`, `PayoutTable.svelte`, `test/payout.test.ts`.
- **Names are shown in capitals** everywhere (display only; stored names are unchanged).
- **Tong-its is counter-clockwise** (Pagat: "play is counterclockwise"): the player after you sits on your right (`seatPlacement(..., counterClockwise)`); the other games are unchanged.
- Header pot chip captions ("Streak", "Deals"), Points button no longer shows an unlabelled round count, Points sheet uses the full width with aligned rows and a scroll fade, the hand runs on through the bottom safe-area band, seat text clears the rim, Pusoy keeps a header countdown while it waits for others.
- Layout checker: scores are expected without a sign; sideways scrollers and the bleeding hand are not flagged.

## Table-first layout (unreleased, 2026-12-05)

The play screen of all four games is now table-first: the felt fills the screen, opponents are corner badges (avatar left, name, status and score beside it), my own badge is the avatar, a YOU tag and my score, the action buttons sit on the table rim, and the hand is flush to the bottom edge. The in-hand screen is dark in both colour schemes. Below 640 px wide the tools column rides above the hand so a 13-card hand keeps its width. Large text mode, result screens and narrow upright windows keep the earlier flow layout. A loser who folds a challenged Tong-its Draw now pays the ordinary win amount, not the challenge premium. Pusoy royalties default to row losers only for new tables.

## Layout zones (unreleased, 2026-12-04)

- Show refused moves and reasons for unavailable actions in a single timed header notice, keeping the turn clock visible.
- Show a temporary restore notice in the header after a hand is voided, with a host-only restore action; show server errors inside open sheets and clear stale notices on state changes. Scene fixtures do not persist large-text settings.

A layout overhaul for phones, from the 2026-12-04 audit (every game, screen, state and size). Game rules, scoring, the animations (every `.ti .stock`, `.pd .mat`, `.pk .board`, `.ps .reveal` and `data-animation-*` hook is kept) and the Manila-night look are unchanged.

- **Five zones, each owning its box**: header, one row of opponents, the felt (the brass rim is the felt's own border, so nothing can sit across it), an action strip (my status, actions, tools) and the hand. The old absolutely positioned rail and its per-state grid overrides are gone (`Table.svelte`).
- **Your own status is shown in every game, in the same place and style as the opponents'**, with a YOU tag and the word "Score". Tong-its no longer hides it. Every number has its own label: "Cards 13", "Chips 100", "Bet 2", and the Tong-its hand points are a labelled "Hand 83" chip. Large totals are abbreviated in tiles (12k, 1.2M); the exact number stays in Points.
- **Opponent names stay readable**: five opponents on a phone use a compact tile with the name across its full width.
- **Header**: the turn banner (and the countdown ring) lives in the header centre; between hands the centre holds "Deal the next hand" and a labelled Hand options sheet (turn time, stake) with a focus-trapped `Sheet`. The old Deal row at the bottom is gone. The banner is one line and ellipsizes before anything overlaps.
- **Results**: the opponents row and the hand give their room to the result columns; the strip keeps the result total and the quick phrases. Pusoy hand names wrap above their cards instead of being clipped.
- **Tong-its**: pile captions ("Stock 14", "Discard 1") sit under the piles instead of badges over them; the lock icon no longer covers a card; when melds cannot fit at the card minimum the rest collapse into a "+N" chip that opens all of them; the hand is 0.30 of the screen height (0.27 at 340 px and below) and may run off the bottom edge by up to 22% (`tools/e2e.mjs` minimum relaxed to 0.27 at <= 340, as approved).
- **Poker**: the Raise panel is one row in the action strip; the board and pot sit side by side on short felts.
- **Disabled actions** are opaque with dashed borders and readable text instead of translucent over the felt.
- **Touch scrub-select** for fanned hands (slide a finger along the cards, an enlarged preview floats above, lift to select) and Left/Right arrow keys between cards; the 24 px strips are kept.
- New pure helpers with tests: `lib/zones.ts` (the zone arithmetic for every size and game), `formatCompact`, `lib/scrub-select.ts`.
- A narrow unrotated window (an upright desktop browser) gets a two-row strip.
- **Waiting room, join and Home redone on the same rules**: the waiting room is a felt panel with a seat grid in normal flow (no seat on the rim), a compact invite card (QR, code, Copy link), one controls row (mic, reactions popover) and an options column that scrolls by itself; reactions keep their rising bubbles. The join screen is one screen with a visible name label and the host-key reclaim in a Sheet. Home has a visible label on every field, 44 px option rows and a More sheet that scrolls inside itself.
- **Tong-its fight answer moved into the action strip**: Fold and Challenge sit in the strip (my tile shrinks to a compact tile), the FIGHT!! flash plays for everyone over the strip and no longer covers cards, and waiting players keep Hand and Sort.
- **Reaction bubbles and score deltas stay visible**: the opponents row now paints above the felt.

## Layout audit tooling (unreleased, 2026-12-04, test-only)

- **Dev-only fixture route** (`src/web/dev/`, `#/dev/scene?id=...&n=...`, Vite dev server only): renders the real play screens from views made by the real engines with seeded shuffles, for every game, state and player count the in-app engines support. Stripped from `dist/` (`npm run check:dist-clean`).
- **`tools/coverage.mjs` + `tools/lib/layout-check.mjs`**: runs the whole size x scene x player-count matrix, with dark/light, English/Filipino, long names, big and negative totals, reconnecting, and menu/Points/help/phrases/mic overlays, and reports text over text, labels over cards, crossing the table rim, covered captions, contrast, tap targets, clipped text, off-stage elements, empty boxes, a missing own score, the viewer shown twice, and inputs with no visible label. `npm run test:layout-check` checks the detector itself. `tools/scenes.mjs` now uses the shared detector. Template: `docs/design/coverage-matrix.md`.
- No app behaviour or layout changed; the only production edits are two DEV-gated lines in `App.svelte` and `Room.svelte`.

## Timer numbers, automatic Pusoy reveal (unreleased, 2026-12-04, later)

- **Turn countdown** now always shows the seconds inside its ring (before, only the last 10 s), in every game; it runs on human turns only.
- **Pusoy:** the row-by-row reveal starts by itself when everyone is ready (no Details tap, no splash over the table). The result chip, cheer and win/loss phrases wait for the last row (Codex review). Seat totals still update at once.
- **Tong-its:** a player who folded sees "Cards not shown to you" for the others, and only real folders show "Folded" (Codex review).

## Own seat, timer, fold privacy, Pusoy reveal (unreleased, 2026-12-04)

- **Fixed:** in Pusoy on short landscape screens your own seat (your points) and the top seat were hidden; they are back. The turn countdown no longer squeezes the status text out of the narrow side column (it sits under it).
- **Tong-its:** after a Draw fight, folded players' cards are never shown, and a folded player sees only their own cards (secret melds follow the same rule). Scoring is unchanged; `end.folded` is optional so old saves load.
- **Pusoy reveal:** the showdown compares one row at a time for the whole table, bottom row first, then middle, then top; the row being compared is lit and named, totals appear at the end, tap to skip, reduced motion shows everything at once.
- **Pusoy:** a wrong row order shows one red "!" mark (the full rule is its tooltip) instead of a sentence.
- **Poker:** the winning-five outline now includes a contested-pot winner who is down overall (found by the Codex review).

## Layout fixes found on a real iPhone (unreleased, 2026-12-03)

- **Fixed (my regression):** the cards played on the table were invisible in Pusoy Dos, because the dimmed previous-play wrapper collapsed the pile's height.
- **Hand row** on short screens is 27% of the screen height (Tong-its keeps 36%, because its hand cards must stay at least 30% of the height); the rail no longer prints the table name under the action buttons; the status pill is solid, one line and clamps long text instead of wrapping into a column.
- **Pusoy:** the long "back must be at least as strong..." warning is now one short line (the full text is a tooltip).
- **Result screens:** the points total and quick phrases share one row and the Deal row is a single row, so results, reveal rows and cards have about 55 px more height; screen-reader labels stay.
- **Poker:** on the smallest screens the pot and board sit clear of the action buttons.
- **New `tools/scenes.mjs`:** plays real situations (a trick with cards on the table, hints, result, reveal, showdown) on touch devices at six sizes, with notch insets, waiting for animations to settle, and flags overlaps, clipped text and invisible played cards. The visual kit now emulates touch for portrait sizes.

## Points history, card proportions and rule options (unreleased, 2026-12-03)

- **Points breakdown for every round, in every game.** Each game explains how a round scored (the rules in force, then each step with who gained and lost). The room sends it only when its steps add up exactly to the recorded result; History shows it, and a **Points** button in the play header opens it from the hand for everyone, in English and Filipino. Tests prove the steps sum to the score for every scoring system.
- **Poker showdown:** only the winners and the last player to bet or raise turn their cards up; the others muck and are named. If everyone else folds, the last player left is still shown. The five cards that make the winning hand are outlined. Hands saved before this rule still show everyone. (The user's decision.)
- **Pusoy Dos:** host option for the international suit order (diamonds, clubs, hearts, spades); the Philippine order stays the default. Optional hint chips (the weakest legal play of each kind, one tap to select).
- **Pusoy:** live check/cross on each row while arranging; the points system can be picked as 1/2 or 1-6.
- **Card sizes** now follow the screen: a hand card is about 0.22 of the stage height tall (at our card shape 0.151 wide), table cards about 0.65 of that, melds and results about 0.53, never below the old minimums and never wider than the screen allows (`CARD_SHARE`, `stageBasis` in `card-layout.ts`).
- **Poker:** optional Fold/Check pre-action toggle while waiting (checks if free, otherwise folds when your turn comes). **Pusoy Dos:** the play before the current one stays dimmed behind it until the trick ends. The turn clock shows its number only in the last 10 seconds.
- **Motion** matched to measured values: deal flight 450 ms, draw 650 ms, discard and play 260 ms, a played card swells to 1.25x half-way.

## Landscape card table (unreleased, 2026-12-01)

- Fixed waiting-room height, top seats, rail plaques, help targets and Pusoy labels; added destination-sized card flights, draw/deal flips, ante/payout coins, fight and winner callouts with Details, and eight translated canned quick phrases sharing the reaction rate limit.

- Made all hands and reveals straight rows with shared, tested card-size minimums; Tong-its now keeps tinted melds in the hand in both remembered rank/suit orders, with group-to-single-card selection and Ungroup/Regroup rail pills.

- Reserved readable hand space, enlarged tablet cards, fitted the waiting-room table, and moved status/actions clear of the rail. Tong-its adds tinted meld groups, rail controls, remembered sorting, a streak pot plaque, owner-positioned melds with sapaw/block indicators, draw markers and a five-column discard viewer. Browser checks now stop clipping walks before body/html.

- Added a landscape stage with touch auto-rotation, stage-relative overlays and card motion, shared felt tables, ordered seat avatars with turn rings, and landscape layouts for home, waiting rooms and menus.

## Voice messages (unreleased, 2026-12-01)

- Fixed: Tong-its stock-out ties favor the last drawer when tied, otherwise the tied player whose turn comes next.
- Fixed: play animations were off-screen on tablets and wide screens.
- Hold to talk in every game and the waiting room, with a 10-second cap, discard gestures, keyboard support, translated feedback and per-seat replay. Voice playback has its own on/off setting.
- Record AAC in MP4 first so any phone can play it, switching to Opus when the AAC encoder fails; reuse one gesture-unlocked audio element with a bounded playback queue.
- Relay clips only between seated players, without storage or logging. Limit whole voice frames to 256 KiB and each player to one clip per 3 seconds and 10 per rolling minute, including reconnects and Worker hibernation (only rate-limit timestamps are persisted). Other messages retain the 4096-byte cap.

## 0.1.0 (unreleased, 2026-11-14)

### Play in the app only
- Every table is played in the app: the server shuffles, deals, checks every move and records each hand. Score-only tables (typing in results from a real deck) are gone, along with players added without a phone, the manual turn timer and the private hand helpers. This also closes the audit items that only concerned typed-in results [R01 entry form, U05, U08, U10, U11, U15, U16, Q04, C04].
- Round history is read-only. The host can void the last hand after a confirmation and bring it back until the next hand is recorded (a new `round.restore` ledger event). Poker hands cannot be voided, because every hand starts from the stacks the last one left [U09].
- History numbers hands by position, so a voided hand never leaves a gap [C05].

### Turn timer and Pusoy rows
- Time per turn is now a toggle instead of a dropdown: No limit, 30, 45 or 60 seconds in Pusoy Dos, Tong-its and Poker, and No limit, 1, 2 or 3 minutes in Pusoy (the time to set the whole hand). The time is exactly what you pick; Pusoy used to multiply it by six (30 seconds became 3:00). Each game remembers its own choice.
- The countdown is a large ring in the middle of the table that drains as time runs out, turning amber at 30 seconds and red, pulsing, at 10.
- Pusoy has a "Swap middle and bottom" button that trades the two five-card rows in one tap.
- Pusoy: the help button moved into the button row so it no longer covers the row labels on small phones, and after a hand everyone's cards stay inside their own box (they spilled over on phones).

### Tong-its hand
- Your hand is held the way players hold it: the melds you could lay down come first, each with a gap after it, then the other cards in rank order (A, 2, 3 ... K) instead of by suit.
- The stock is a stack of face-down cards in the middle of the table, with the count on it. On your draw it glows; tap it to draw (the separate button is gone).
- The discard pile shows the last few cards with a count; tap it to see every discarded card. When the top discard makes a meld with your cards on your draw, it glows, the cards it goes with light up green in your hand, and tapping it takes it. Otherwise there is no take option (the "Take discard" button is gone).
- Taking the top discard lays its meld down at once: with one way to meld it, the tap does it; with more, you tap the cards to meld it with, then Show meld (or Cancel). You can no longer just take it into your hand.
- If an opponent lays a card off onto your meld (sapaw), you cannot call Draw on your next turn; the button is hidden and the server refuses it (computer players too).
- The pot is shown on the table next to the stock and discard pile, in the room's unit with the chip count.
- When your time runs out, the rest of your turn is played for you: draw from the stock, show a taken discard's meld if needed, then discard your highest card that is not in a suggested meld. The clock no longer starts again on the same turn.
- Each suggested meld chip has a ✓ that lays that meld down on your turn, next to the ✕.
- A hand worth 0 points (every card fits a meld) wins at once as a Tong-its, for people and computer players alike. Melds still in the winner's hand count as if laid down (a four of a kind as a secret set, a run of five or more as a long run).
- Melds on the table are drawn as large as the space allows (overlapping like a held hand, each card's corner showing), instead of fixed small sizes; the table area and your hand share the screen, so nothing scrolls.
- Each suggested meld has a chip above the hand; tap its ✕ to put those cards back among the others, and "Group again" to undo.

### Every game the same
- No how-to-play text in the middle of the screen: the status line only says what is happening (your turn, who is thinking, who won, a Draw call, the amount to call). How to play is behind the same "?" button in every game.
- Every card is drawn as the real card picture at every size; the simplified number-and-suit faces are gone (the Tong-its meld chips use real cards too).
- Fixed: a page-wide panel style gave every playing card a 14 px margin, which pushed cards in a hand down and could make them overlap the buttons below.
- Tong-its has one payment preset, "Online app style", now with 1 chip per ace the winner holds. The Pagat preset is no longer offered (tables created with it still score the same). The host can still change any amount.

### Poker
- When a hand is over, everyone who did not fold shows their two cards with their best hand, and the winner is marked. Folded hands stay hidden.

### Cards and screens
- Real card faces from Byron Knoll's public-domain deck: number cards show their pips and J, Q, K show court art. The whole deck is one 584 KB image. Cards under 40 px wide switch to a big rank and suit so they stay readable.
- Hands are held like real cards: an arc fan in Pusoy Dos, Tong-its and Poker, and Pusoy's top 3, middle 5 and bottom 5 overlapping from back to front. Pickable fans keep a 32 px strip of every card to tap.
- After every Pusoy hand everyone sees everyone's rows, each marked ✓, ✗ or = against their own rows, with the points for each pair (worked out by the scorer, so they always match the totals). "Last hand" shows the previous hand again after the next deal, in every game.
- Seat strip: card counts drawn as small card backs, Poker stacks labelled in chips with a dealer badge, totals no longer the loudest thing [U13, Q08]. The play area gives the freed space to bigger cards [U12].
- One SVG icon set replaces mixed emoji and Unicode action icons; emoji reactions stay [U14].
- Callout banners are smaller, sit below the seat strip, last 1.2 s and never queue up an older winner [U07].
- The waiting room shows free seats, and the edge seats stay on screen at every width [U06].
- New typography and colour: Fraunces (titles, totals, callouts) and Bricolage Grotesque (interface), both OFL and served by the app; a 1.25 type scale; jeepney sign-painter offset shadows on the loud moments; refined brass, capiz-pearl, enamel-red and mint tokens.

### Joining, hosting, connection
- A phone that opens a table link sees the table's name, game and free seats before giving a name, instead of a red error. A full or already-started table says so. Phones without a seat only ever receive this preview: no names, scores or cards [U01, U02, U03].
- Join a table is at the top of the home page [U04].
- Creating a table returns a host key (only its hash is stored). On a new phone, "I am the host" plus the key takes the host seat back. The host can also hand the role to another person [R02].
- The host can remove a seat before the first hand [R03].
- The create form warns when the browser will not keep data (private window, blocked storage) [R05].
- While the connection is down the hand is greyed out and says "Reconnecting", and `send()` reports failure instead of silently dropping a move [R01].

### Scoring
- Poker converts the whole session at once: each hand carries the earlier chips (`prior`) and its number (`seq`), and scores convert(prior + hand) − convert(prior). Three one-chip wins at 3 chips to 1 unit now score one unit, like one three-chip win [C02].
- Equal rounding remainders no longer always favour the first seat: the seat that gets the odd unit moves with the hand number [C03].
- Pusoy Dos: with 17-card hands the top penalty tier still means "never played a card" (13 to 16 left pay the 10+ rate, 17 pays the top rate), and hand sizes the deck cannot deal to everyone are refused [C01].

### Security
- Cards are shuffled from `crypto.getRandomValues`, not from one 32-bit seed; `randInt` has no modulo bias [S05].
- Per-address rate limits on creating tables, status lookups and sockets are counted in one Durable Object per address so they hold across Cloudflare's isolates, with no storage writes [S01].
- Codes are checked against the real alphabet before any room Durable Object is touched, and a room Durable Object writes nothing until a table is actually created [S01, S02].
- Opaque or malformed `Origin` headers get a 403 instead of an exception [S03].
- Create requests are read with a 2 KB byte cap without buffering the rest [S04].
- Table codes are six characters (about 887 million) with unbiased generation [S06].

### Accessibility
- Selected chips use the readable brass pair (was 1.91:1) [A01]; light-mode "Live" green and the selected-option hint text pass AA [A02, A03]; the old Poker text is gone [A04].
- "Back to start" is a single link styled as a button [A05]; the QR code has an image role and a label naming the code [A06]; every view has a heading [A07]; the confetti canvas is hidden from screen readers [A08].
- Touch targets of 44 px for the menu, reactions, rules, rename, sound and language controls [A09, A10].
- Measured with axe-core on every screen at 375 and 390 px, dark and light: no WCAG 2.2 AA violations (target-size on overlapping fanned cards is the one rule axe flags; see "Known limits").

### Rules, copy and languages
- The four rule documents describe the app as it is now: house choices marked, worked examples tied to tests, open questions, plain sources; promotional gambling links removed [D01-D08, T04].
- The in-app rules and Poker text describe in-app play [D07]; proper English plurals through `<key>.one` strings instead of "(s)" [D10]; the "(unverified)" note left the preset description [D11]; Sound on/off is translated [D13].
- Filipino is complete: every one of the 404 strings has a Filipino version (a native speaker still needs to review them) [D12]. 141 strings used only by removed screens were deleted.
- Stale comments about hands never reaching the server, settlement and score-only screens are fixed [Q10].

### Code quality
- Shared guards in `src/core/check.ts` replace seven copies [Q03]. `Net` lives in `core/game.ts`; the unused settlement code is labelled as kept on purpose [Q09].
- Game screens register through `defineUi<View, Move, Setup>`, so each screen is type-checked against its own game [Q13]; seat details and stake labels moved into the registry, so shared screens no longer branch on game ids [Q08].
- No inert `eslint-disable` comments [Q02]; `npm run lint` checks the house rules and the English/Filipino parity [Q01]; static inline styles became classes [Q05]; named tunables [Q07]; development diagnostics for decoration failures and logged engine exceptions [Q06, R06]; the i18n audit understands keys chosen inside expressions [Q11].

### Performance and sharing
- The score count-up no longer needs the `motion` library and the QR library loads only for the invite card: main bundle 121.9 → 78.8 kB gzipped [P01].
- Icons re-encoded (512 px 328 → 105 kB), a 1 kB favicon, a separate maskable icon, a WebP logo (126 → 23 kB) [P02, P04].
- Open Graph and Twitter card tags with a share image; robots.txt [P03].
- Lighthouse mobile on the local server: Performance 99, Accessibility 100, Best Practices 100, SEO 100 (LCP 1.8 s, TBT 90 ms, CLS 0, 129 KiB).

### Project
- README and CONTRIBUTING rewritten for in-app play; real screenshots [O06].
- SECURITY.md, CODE_OF_CONDUCT.md, issue and pull request templates [O01]; version 0.1.0 and Node ≥ 22.12 [O02, O03]; ASSETS lists the deck, fonts and every image [O07].
- `CLAUDE.md`, the private audit, AppleDouble files and concept art are kept out of git; anonymous fixture names [D09, O04, O05, O08].
- Tests: a browser suite (`npm run e2e`) [T01]; the smoke test covers the lobby preview, void and restore, the host key and the request limits, and CI runs lint, quick stress, smoke and e2e [T02, T03]; restart persistence checked with `tools/stress.mjs --persist-only` [R04, local]. The misleading overflow test was replaced with an honest note [T05].

### Known limits
- axe's target-size rule measures turned cards by their bounding boxes and reports about 21 px for some fanned cards; the visible strip at each card's centre is 32 px.
- Not verified yet: a deployed Cloudflare instance (expiry alarms, real rate limiting across locations), real phones and mobile data, and a native speaker's review of the Filipino text. CI has not run, because nothing has been pushed.
