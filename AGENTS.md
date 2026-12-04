# Code review

Always ask Claude to review code changes before finishing a task. Address actionable findings and report if Claude review is unavailable.

## Layout

- Use header, opponents row, felt, action strip and hand as owned zones. Nothing crosses a boundary; the rim belongs to the felt.
- My score tile comes first in the strip. Label numbers; compact opponent tiles below 160 px and totals above 9,999. Points keeps exact totals.
- Keep scores and rising deltas in results. Pusoy hides the opponents row but keeps my tile.
- Put the turn banner and between-hand actions in the header slot. Use Sheet for overlays and keep animation hooks on their elements.
- Use proportions with floors; CSS must agree with `src/web/lib/zones.ts`. Use container queries after base rules, not vw or vh.
- Keep disabled actions opaque and dashed, and give plain strip buttons a felt fill.
- Run the full matrix for all four games without sampling: `npm run dev`, then `COVERAGE_OUT=<dir outside the repo> COVERAGE_VARIANTS=1 node tools/coverage.mjs`. Inspect images; raw detector counts are not defects.
- Run `npm run build`, start `wrangler dev --var TT_RATE_LIMIT:off` on :8787, then run `npm run e2e` and `node tools/animation-check.cjs`. The final reduced-motion highlight assertion already failed on main.
