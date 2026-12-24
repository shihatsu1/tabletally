export const pace = {
  deal: 700,
  dealStagger: 26,
  dealSpread: 1000,
  draw: 1100,
  play: 600,
  flip: 800,
  coin: 900,
  cue: 2000,
  splash: 1400,
  medal: 4000,
  declare: 2500,
  tongits: 3500,
  score: 1500,
  delta: 5000,
  rearrange: 600,
} as const;

export const dealAnimationMs = pace.splash + pace.dealSpread + pace.deal;
export const paceStyle = Object.entries(pace).map(([name, ms]) => `--pace-${name}: ${ms}ms`).join(';');
