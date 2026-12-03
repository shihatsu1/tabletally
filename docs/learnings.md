# Learnings

## 2026-12-03: measuring commercial card apps (sizes, details, rules)

**What was measured.** Four screen recordings (about 25 minutes, 60 fps) and two stills of commercial Tong-its, Pusoy, Pusoy Dos and Poker apps. Card, control and avatar proportions, animation timings, feedback and flow details, and rule differences. Numbers are in `docs/design/proportions.md`. Only measurements and principles were taken; nothing distinctive was copied (mascots, banners, tinted-by-group card colours, coin showers, shop and level-ups were skipped).

**Adopted.** Height-based card sizes; measured animation timings; optional hint chips; per-row check/cross in Pusoy; the winning five outlined in Poker.

**Rule differences, and the decisions.** Pusoy Dos suit order: the app uses diamonds < clubs < hearts < spades; now a host option, Philippine stays default. Pusoy fouls: the app warns but allows; we keep refusing and added live row marks. Pusoy points: the app's example matches the 1-6 system; now one tap to pick. Poker showdown: the user chose the app's rule (winners plus the last bettor/raiser show, the rest muck) over showing every hand. Not changed by decision: per-card penalties as default (D2), Poker buy-in range (D7), wallet caps and pot multipliers (D8, a real-money economy).

**The user also asked for** a clear point-system reflection for every round in every game, visible to everyone at any time: built as a per-round breakdown (rules in force + steps) shown in History and from a Points button in the play header; the server checks it sums to the recorded result.

**What went well.** Reading timing from frame differences (`energy.py`-style scans) found real event times quickly; labelled 60 fps sheets made animation durations easy to read. Writing each game's `explain()` next to its scorer, with a test that the lines sum to the score, caught nothing wrong because the structure made it hard to be wrong.

**What went wrong, and what the reviews caught.** Codex stalled on the first phase (it only wrote `.gitignore` rules); its quota was also at 90% so the work was done by Claude. `ffmpeg` swallowed a `while read` loop's stdin (use `-nostdin`). zsh associative arrays do not take file names with spaces as keys. `drawtext` is missing from this ffmpeg build (use PIL for labels). Height-based card sizes looked right on a rotated phone but made 13 cards overflow a tall narrow non-touch window; the visual kit caught it and the share is now bounded by the stage width. First-pass labels for key moments were wrong four times (popups mistaken for tables) until checked on a contact sheet.

**Not verified.** Real phone and tablet behaviour; Filipino strings were not reviewed by a native speaker; the exact penalty and royalty amounts in the reference apps could not be recovered from single frames.
