# Learnings

## 2026-12-03: measuring commercial card apps (sizes, details, rules)

**What was measured.** Four screen recordings (about 25 minutes, 60 fps) and two stills of commercial Tong-its, Pusoy, Pusoy Dos and Poker apps. Card, control and avatar proportions, animation timings, feedback and flow details, and rule differences. Numbers are in `docs/design/proportions.md`. Only measurements and principles were taken; nothing distinctive was copied (mascots, banners, tinted-by-group card colours, coin showers, shop and level-ups were skipped).

**Adopted.** Height-based card sizes; measured animation timings; optional hint chips; per-row check/cross in Pusoy; the winning five outlined in Poker.

**Rule differences, and the decisions.** Pusoy Dos suit order: the app uses diamonds < clubs < hearts < spades; now a host option, Philippine stays default. Pusoy fouls: the app warns but allows; we keep refusing and added live row marks. Pusoy points: the app's example matches the 1-6 system; now one tap to pick. Poker showdown: the user chose the app's rule (winners plus the last bettor/raiser show, the rest muck) over showing every hand. Not changed by decision: per-card penalties as default (D2), Poker buy-in range (D7), wallet caps and pot multipliers (D8, a real-money economy).

**The user also asked for** a clear point-system reflection for every round in every game, visible to everyone at any time: built as a per-round breakdown (rules in force + steps) shown in History and from a Points button in the play header; the server checks it sums to the recorded result.

**What went well.** Reading timing from frame differences (`energy.py`-style scans) found real event times quickly; labelled 60 fps sheets made animation durations easy to read. Writing each game's `explain()` next to its scorer, with a test that the lines sum to the score, caught nothing wrong because the structure made it hard to be wrong.

**What went wrong, and what the reviews caught.** Codex stalled on the first phase (it only wrote `.gitignore` rules); its quota was also at 90% so the work was done by Claude. `ffmpeg` swallowed a `while read` loop's stdin (use `-nostdin`). zsh associative arrays do not take file names with spaces as keys. `drawtext` is missing from this ffmpeg build (use PIL for labels). Height-based card sizes looked right on a rotated phone but made 13 cards overflow a tall narrow non-touch window; the visual kit caught it and the share is now bounded by the stage width. First-pass labels for key moments were wrong four times (popups mistaken for tables) until checked on a contact sheet.

**Not verified.** Real phone and tablet behaviour; Filipino strings were not reviewed by a native speaker; the exact penalty and royalty amounts in the reference apps could not be recovered from single frames.

## 2026-12-04: layout overhaul (zones)

**What was found.** Phone overlaps came from an absolutely positioned rail and a separate grid, with per-state, aspect and height overrides placing content on the rim. Tong-its hid my tile, put pile captions and counts on the rim, used faint actions and an unlabelled points circle, and overlapped melds and a lock with cards. Pusoy clipped hand names, squeezed rows, duplicated my tile, put the banner on the rim and left stake unlabelled. Pusoy Dos and Poker put actions and my tile on the rim, covered a seat with the turn plaque and clipped names; Poker's pot was nearly invisible on the light rim. Waiting and join screens overflowed on short phones.

**Fixes.** The approved design stacks header, opponents, felt, action strip and hand in owned boxes. The felt owns its rim. My score tile leads the strip; numbers have labels, small opponent tiles compact, large totals shorten with exact values in Points, and disabled actions remain readable. Results retain scores and rising deltas; Pusoy uses the row space for its three hands. The header owns turn and between-hand feedback; Sheet owns overlays and focus. Pile captions sit below piles, overflow melds open in a Sheet, and Poker Raise fits in one strip row. Touch scrub and arrow keys select fanned cards. Animation hooks, reactions and voice clips remain. The dev-only fixture route and coverage detector support the matrix; `npm run check:dist-clean` checks the route is stripped from dist and `npm run test:layout-check` checks the detector.

**Design tools and review.** No TableTally design command was available. design-skills:design-critique found names still clipped at 844 px after notch insets, a duplicated Hand 83, unused result space and an unlabelled gear. design-skills:accessibility-audit found 3.77:1 cream-dim captions, missing overlay focus handling, glyph-only meanings and the 200% text zoom gap in a fixed no-scroll stage. design-skills:interaction-design recommended one header feedback channel, disabled actions with reasons and no Pass/Fold confirmations. Codex reviewed the audit tooling and design: it found a detector cap hiding findings, a missing duplicate check, invalid total variants, notch insets on all landscape sizes, layout arithmetic errors, the missing Pusoy arrange screen and an incorrect proposal to disable Fold when Check is free. It built three pure modules; tests showed Tong-its needs bleed on every phone and 99,999 has six characters, moving the compact threshold to 10,000.

**What went wrong.** Calculate zone arithmetic before claiming a fit: the first mockup missed hand lift, bottom safe area and five-card Pusoy rows. A fan card is `(box - 4) / 1.1376` high; allow card plus lift plus 4–6 px. Raw detector counts need image review and grouping by distinct problem. A container query before its base rule loses the cascade; a width-only query also collapsed the felt on a 568 px landscape phone, so include `aspect-ratio <= 1`. Hiding result opponents removed scores and rising deltas; never remove a score for room. Cream on transparent disappears outside the dark felt in light mode; add a fill. `.play { overflow: hidden }` clips intended bleed. Restart stale Vite after hot updates such as `Cannot access 'PokerPlay' before initialization`; never `pkill -f vite` or edit src during a coverage run. A background `cmd &` makes the Bash tool report completion immediately; watch the real process. Codex's sandbox could not bind ports, reach localhost or launch Chrome; it could write tooling and tested pure modules, while Claude ran and verified the UI.

**Not built or verified.** Disabled actions are still unfocusable with no banner reason; refused moves still use `.err`. Waiting room, Home and join were not redesigned and still scroll or overflow on short phones. Large tiles for 200% text zoom remain a known gap. The void-last-hand confirm remains by the user's earlier decision; there is no undo toast. No real iPhone or iPad test was run. Animation arrival/reset checks passed; the last reduced-motion `.animation-highlight` assertion was already failing on main because the class has not been added since `7509e4b`.

## 2026-12-23: Draw rule, extras and group rule answers

- A "lasts until your next turn" flag must be cleared when that turn's chance is used (the draw), not at discard: a flag set during your own turn was wiped seconds later.
- The corner seat-badge layout hides `info.tag` for Poker opponents in normal text mode; put state words in the text line.
- A Codex run that builds (even a "review") rewrites `dist/` under a running `wrangler dev` and causes false 404 failures. Run them one after the other.
- `kill $!` on `npx wrangler dev` leaves workerd holding the port. CI gives e2e its own server on :8788 with limits off; e2e is rate limited with limits on.
- zsh does not word-split `$2`; a server that never starts leaves a `until curl` loop spinning. Always bound the wait.
- WebSocket `close()` throws for 1005/1006/1015 codes.
- Codex skipped the Filipino half of a rule string despite the spec, and could not launch Chrome: check both languages and look at screens yourself.
- Either-or rule questions need real choices; Yes/No buttons produced unusable answers.
- To reach the busted-Poker screen, play all-in over WebSockets until someone busts (`docs/audit/resume/sitout-screens.mjs`, local only).

## 2026-12-23: the screens around the games

- A felt screen with seats beside a centre column needs its narrow case drawn with real controls: four 44 px turn buttons need about 190 px, so the seat column must shrink below 700 px of stage width.
- A status box from a game module (the Tong-its pot) sits in the same column; give it a short-stage form.
- Moving the full-table state off the playing screen changed what browser checks see (a sheet that stayed open now covered Deal). Run the checks, not only screenshots.
