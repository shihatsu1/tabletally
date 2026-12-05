#!/usr/bin/env python3
"""Cut the 3x2 sprite sheets (money.png, cards.png) into transparent WebPs in public/art/.

The sheets are generated on a flat magenta chroma-key background (see money.prompt.txt / cards.prompt.txt).
Run:  python3 -I assets/generated/ui/make_sprites.py
"""
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[2] / "public" / "art"
LONG_SIDE = 256  # px, longest side of each sprite (2x of the largest size the UI draws)

SHEETS = {
    "money.png": ["pot", "coin", "chips-1", "chips-2", "chips-3", "coins-heap"],
    "cards.png": ["stock-pile", "cards-left", "card-back", "dealer", "crown", "trophy"],
}


def key_out(rgb: np.ndarray) -> np.ndarray:
    """Return RGBA with the magenta backdrop removed and edge pixels un-mixed from it."""
    h, w, _ = rgb.shape
    corners = np.concatenate([rgb[:12, :12].reshape(-1, 3), rgb[:12, -12:].reshape(-1, 3),
                              rgb[-12:, :12].reshape(-1, 3), rgb[-12:, -12:].reshape(-1, 3)])
    key = np.median(corners, axis=0)
    f = rgb.astype(np.float32)
    dist = np.sqrt(((f - key) ** 2).sum(axis=2))
    alpha = np.clip((dist - 45.0) / (120.0 - 45.0), 0.0, 1.0)
    a = np.maximum(alpha, 1e-3)[..., None]
    # un-mix: pixel = a * colour + (1 - a) * key  ->  colour
    colour = np.clip((f - (1.0 - a) * key) / a, 0, 255)
    # any remaining pink tint in semi-transparent pixels is pulled toward the green channel
    edge = (alpha > 0) & (alpha < 1)
    spill = np.clip((colour[..., 0] + colour[..., 2]) / 2 - colour[..., 1], 0, None) * edge
    colour[..., 0] -= spill * 0.5
    colour[..., 2] -= spill * 0.5
    # enclosed pockets of backdrop (between coins) can survive the distance test as a speck: drop anything still magenta
    pocket = ((f[..., 0] - f[..., 1]) > 70) & ((f[..., 2] - f[..., 1]) > 70)
    alpha = np.where(pocket, 0.0, alpha)
    out = np.dstack([np.clip(colour, 0, 255), alpha * 255.0]).astype(np.uint8)
    out[alpha == 0, :3] = 0
    return out


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for sheet, names in SHEETS.items():
        img = Image.open(HERE / sheet).convert("RGB")
        rgba = key_out(np.asarray(img))
        h, w, _ = rgba.shape
        cw, ch = w // 3, h // 2
        for i, name in enumerate(names):
            col, row = i % 3, i // 3
            cell = rgba[row * ch:(row + 1) * ch, col * cw:(col + 1) * cw]
            ys, xs = np.where(cell[..., 3] > 24)
            if len(xs) == 0:
                raise SystemExit(f"{sheet}: empty cell for {name}")
            pad = 6
            box = (max(xs.min() - pad, 0), max(ys.min() - pad, 0), min(xs.max() + pad + 1, cw), min(ys.max() + pad + 1, ch))
            sprite = Image.fromarray(cell, "RGBA").crop(box)
            scale = LONG_SIDE / max(sprite.size)
            sprite = sprite.resize((round(sprite.width * scale), round(sprite.height * scale)), Image.LANCZOS)
            dest = OUT / f"{name}.webp"
            sprite.save(dest, "WEBP", quality=92, method=6, exact=True)
            print(f"{dest.name:16s} {sprite.width}x{sprite.height}  {dest.stat().st_size / 1024:.1f} KB")


if __name__ == "__main__":
    main()
