# Third-party assets and libraries

Every third-party asset, font or runtime library the app uses, with its source and license. Licenses were read from each package's own files on 2026-11-14. Re-check before adding anything, and only add assets that are CC0, public domain or permissively licensed.

## Runtime libraries (shipped to the browser)

| Library | Version | License | Used for |
|---|---|---|---|
| [Svelte](https://svelte.dev) | 5.57 | MIT | UI framework |
| [canvas-confetti](https://github.com/catdad/canvas-confetti) | 1.9.4 | ISC | winner confetti (loaded on demand) |
| [qrcode](https://github.com/soldair/node-qrcode) | 1.5.4 | MIT | join QR code (generated in the browser, loaded on demand) |

## Fonts (self-hosted, shipped)

| Font | Package | License | Used for |
|---|---|---|---|
| [Fraunces](https://github.com/undercasetype/Fraunces) by Undercase Type | `@fontsource-variable/fraunces` 5.3 | SIL Open Font License 1.1 | titles, totals, callouts |
| [Bricolage Grotesque](https://github.com/ateliertriay/bricolage) by Mathieu Triay | `@fontsource-variable/bricolage-grotesque` 5.3.0 | SIL Open Font License 1.1 | interface text |

## Playing cards

Playing cards: drawn in-house as SVG in src/web/lib/card-art.ts; no third-party artwork.

## Sounds

None are shipped as files. The chip click and win jingle are synthesised in the browser with the Web Audio API (`src/web/lib/effects.svelte.ts`).

## Images

Generated with Codex imagegen for this project; the prompts are saved in `assets/generated/concepts/PROMPTS.md`. They are original to this repository and released under its license.

- `assets/generated/brand/app-icon-1024.png`: the app icon. Web copies (`public/icons/`, including a maskable version and a 32 px favicon) are resized from it.
- `public/brand/logo-lockup.webp`: the logo lockup (concept 1), resized for the home page.
- `public/brand/og.jpg`: the share preview, made from the logo with Georgia text (rendered into the image; Georgia is not shipped).
- `public/art/avatar-1.webp` through `avatar-8.webp`: seat portraits; prompts in `assets/generated/ui/`.
- `public/art/emblem-pusoy-dos.webp`, `emblem-pusoy.webp`, `emblem-tong-its.webp`, `emblem-poker.webp`: game emblems used on Home; prompts in `assets/generated/ui/`.
- `public/art/pot.webp`, `coin.webp`, `chips-1.webp`, `chips-2.webp`, `chips-3.webp`, `coins-heap.webp`, `cards-left.webp`, `dealer.webp`, `crown.webp`, `trophy.webp`, `stock-pile.webp`, `card-back.webp`: generated with Codex imagegen on 2026-12-06 from `assets/generated/ui/money.prompt.txt` and `cards.prompt.txt`, cut out by `assets/generated/ui/make_sprites.py`; own work, no third-party licence. `stock-pile.webp` also decorates Home; `card-back.webp` is available for future use.
- `public/art/felt.webp`: felt texture; prompt in `assets/generated/ui/`.
- Concept art from the design phase stays out of the repository (it is listed in `.gitignore`); only its prompts are kept.

## Build and test tooling (not shipped)

Vite, `@sveltejs/vite-plugin-svelte`, Vitest, TypeScript 6, `svelte-check`, Wrangler and `@cloudflare/workers-types`. All are open source; see each package for its license.
