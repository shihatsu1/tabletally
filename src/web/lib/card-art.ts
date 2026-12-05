/**
 * TableTally's own playing-card art, drawn as SVG (no raster sprite). 100 x 134 viewBox (ratio 1.34, the squat
 * proportion of modern phone card games). One big symbol on every number card (A to 10); only J, Q and K have faces,
 * our own flat busts with a crown, pearls or plumed cap, not a traditional deck and not copied from any app.
 * Suits are 0 spades, 1 hearts, 2 diamonds, 3 clubs (rows of the old sprite); ranks 1..13 (A..K).
 */
export const CARD_W = 100;
export const CARD_H = 134;
export const CARD_RATIO = CARD_H / CARD_W;

const INK = '#12261f';
const RED = '#c8372b';
const FACE = '#fbf6e8';
const BRASS = '#d4a548';
const BRASS_DEEP = '#8a6a1f';
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

/** Suit shapes centred on the origin, about 26 x 24 units. */
const SUIT_PATH: readonly string[] = [
  // spade
  'M0,-12.5 C6,-5.5 13.5,-1.5 13.5,4 C13.5,8.4 9.2,10.4 5.8,8.3 C5,7.8 3.3,6.6 2.2,5.4 C2.6,9 3.2,10.6 5.4,12.5 L-5.4,12.5 C-3.2,10.6 -2.6,9 -2.2,5.4 C-3.3,6.6 -5,7.8 -5.8,8.3 C-9.2,10.4 -13.5,8.4 -13.5,4 C-13.5,-1.5 -6,-5.5 0,-12.5 Z',
  // heart
  'M0,12 C-17,-0.5 -13.5,-12 -6.5,-12 C-2.8,-12 0,-9 0,-6.6 C0,-9 2.8,-12 6.5,-12 C13.5,-12 17,-0.5 0,12 Z',
  // diamond (softly curved)
  'M0,-13 C4.2,-6.6 8.4,-3.4 12,0 C8.4,3.4 4.2,6.6 0,13 C-4.2,6.6 -8.4,3.4 -12,0 C-8.4,-3.4 -4.2,-6.6 0,-13 Z',
  // club: three round lobes and a stem
  'M-6.5,-6.2 a6.5,6.5 0 1 0 13,0 a6.5,6.5 0 1 0 -13,0 Z M-13.4,3.4 a6.5,6.5 0 1 0 13,0 a6.5,6.5 0 1 0 -13,0 Z M0.4,3.4 a6.5,6.5 0 1 0 13,0 a6.5,6.5 0 1 0 -13,0 Z M-5,-2 V6 H5 V-2 Z M-1,4 C-1,9 -2.5,10.8 -5.6,12.5 H5.6 C2.5,10.8 1,9 1,4 Z',
];

const isRed = (suit: number): boolean => suit === 1 || suit === 2;
const ink = (suit: number): string => (isRed(suit) ? RED : INK);
const f = (n: number): string => String(Math.round(n * 100) / 100);

function pip(suit: number, x: number, y: number, scale: number, flip = false, fill = ink(suit)): string {
  return `<path d="${SUIT_PATH[suit]}" fill="${fill}" transform="translate(${f(x)} ${f(y)}) scale(${f(scale)})${flip ? ' rotate(180)' : ''}"/>`;
}

const SKIN = '#f0cfa8';
const HAIR = '#4a3524';

/** J, Q and K: a flat bust in a framed panel, each with its own headwear. Our own drawing, not a traditional court card. */
function court(rank: number, suit: number): string {
  const c = ink(suit);
  const x = 62;
  const hairBack = rank === 12 ? `<path d="M46,72 C42,46 82,46 78,72 C78,88 75,92 72,94 L52,94 C49,92 46,88 46,72 Z" fill="${HAIR}"/>` : '';
  const robe = `<path d="M33,121 C33,101 46,93 ${x},93 C78,93 91,101 91,121 Z" fill="${c}"/><path d="M50,94 L${x},110 L74,94 Z" fill="${BRASS}" stroke="${BRASS_DEEP}" stroke-width="1"/>`;
  const head = `<rect x="56" y="82" width="12" height="13" fill="${SKIN}"/><ellipse cx="${x}" cy="70" rx="14" ry="16.5" fill="${SKIN}" stroke="${BRASS_DEEP}" stroke-width="1"/>` +
    `<circle cx="56.5" cy="69" r="1.7" fill="${INK}"/><circle cx="67.5" cy="69" r="1.7" fill="${INK}"/>` +
    `<path d="M57,78 Q${x},82 67,78" fill="none" stroke="${INK}" stroke-width="1.3" stroke-linecap="round"/>`;
  let hat: string;
  let beard = '';
  if (rank === 13) {
    beard = `<path d="M48.5,72 C49,94 75,94 75.5,72 C72,82 52,82 48.5,72 Z" fill="${HAIR}"/><path d="M55,76 Q${x},72 69,76 Q${x},79 55,76 Z" fill="${HAIR}"/>`;
    hat = `<path d="M45,57 L47,34 L55,45 L${x},28 L69,45 L77,34 L79,57 Z" fill="${BRASS}" stroke="${BRASS_DEEP}" stroke-width="1.4" stroke-linejoin="round"/><rect x="45" y="53" width="34" height="5" rx="2" fill="${BRASS_DEEP}"/>` +
      [47, 77].map((v) => `<circle cx="${v}" cy="34" r="2.4" fill="${c}"/>`).join('') + `<circle cx="${x}" cy="28" r="2.6" fill="${c}"/>`;
  } else if (rank === 12) {
    hat = `<path d="M47,58 L48,42 Q55,52 ${x},34 Q69,52 76,42 L77,58 Z" fill="${BRASS}" stroke="${BRASS_DEEP}" stroke-width="1.4" stroke-linejoin="round"/>` +
      [52, 57, x, 67, 72].map((v) => `<circle cx="${v}" cy="52" r="2" fill="${FACE}" stroke="${BRASS_DEEP}" stroke-width=".8"/>`).join('');
  } else {
    hat = `<path d="M46,64 C46,44 78,44 78,64 Z" fill="${c}"/><rect x="45" y="58" width="34" height="6" rx="2.5" fill="${BRASS}" stroke="${BRASS_DEEP}" stroke-width="1"/>` +
      `<path d="M72,50 C80,40 86,32 90,22 C78,26 70,36 68,48 Z" fill="${BRASS}" stroke="${BRASS_DEEP}" stroke-width="1.2" stroke-linejoin="round"/>`;
  }
  return `<rect x="31" y="11" width="62" height="112" rx="7" fill="${c}" fill-opacity=".1" stroke="${BRASS}" stroke-width="1.6"/>` +
    hairBack + `<g>${robe}</g>` + head + beard + hat + pip(suit, x, 113, 0.62, false, FACE);
}

function index(rank: number, suit: number): string {
  const label = RANKS[rank - 1] as string;
  const size = label === '10' ? 25 : 31;
  const spacing = label === '10' ? ' letter-spacing="-2"' : '';
  return `<text x="14.5" y="${label === '10' ? 29 : 30}" text-anchor="middle" font-family="var(--font-display, Georgia, serif)" font-weight="800" font-size="${size}"${spacing} fill="${ink(suit)}">${label}</text>` + pip(suit, 14.5, 47, 0.78);
}

const cache = new Map<number, string>();

/** The inside of a card face (no outer element), for card index 0..51: suit * 13 + (rank - 1). */
export function cardFaceSvg(rank: number, suit: number): string {
  const key = suit * 13 + rank;
  const hit = cache.get(key);
  if (hit) return hit;
  // A to 10: one big symbol, whatever the number; J, Q and K have faces
  const body = rank >= 11 ? court(rank, suit) : pip(suit, 61, 76, 2.55);
  const svg = `<rect x=".75" y=".75" width="98.5" height="132.5" rx="8" fill="${FACE}"/>` + body + index(rank, suit);
  cache.set(key, svg);
  return svg;
}

/** The back: deep felt with a brass lattice of capiz-shell scallops inside a pearl border. */
export function cardBackSvg(): string {
  const shells: string[] = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 5; col++) {
      const x = 14 + col * 18 + (row % 2 ? 9 : 0);
      const y = 22 + row * 12.5;
      shells.push(`<path d="M${x - 8},${y + 6} A8,8 0 0 1 ${x + 8},${y + 6}" fill="none" stroke="${BRASS}" stroke-width="1.3"/><path d="M${x - 5},${y + 6} A5,5 0 0 1 ${x + 5},${y + 6}" fill="none" stroke="${BRASS}" stroke-width="1.1" stroke-opacity=".8"/>`);
    }
  }
  return `<rect x=".75" y=".75" width="98.5" height="132.5" rx="8" fill="${FACE}"/>` +
    `<rect x="7" y="7" width="86" height="120" rx="4.5" fill="#0b3b2e"/>` +
    `<svg x="7" y="7" width="86" height="120" viewBox="7 7 86 120">${shells.join('')}</svg>` +
    `<rect x="7" y="7" width="86" height="120" rx="4.5" fill="none" stroke="${BRASS}" stroke-width="1.4"/>` +
    `<circle cx="50" cy="67" r="11" fill="#0b3b2e" stroke="${BRASS}" stroke-width="1.6"/><path d="M${50},${61.5} L${53.4},${67} L${50},${72.5} L${46.6},${67} Z" fill="${BRASS}"/>`;
}
