// The sweater: a grid of stitches in the shape of a jumper (body, two drooping sleeves, a neck hole) and the chart
// that says which yarn each stitch wants. Row 0 is the top. Knitting starts at the bottom and goes back and forth.

export const W = 40;
export const H = 32;

export interface Yarn {
  name: string;
  hex: string;
  dark: string;
}

export const YARNS: Yarn[] = [
  { name: 'Pine', hex: '#1f7a3a', dark: '#0f4a22' },
  { name: 'Santa red', hex: '#d1162f', dark: '#86091b' },
  { name: 'Snow', hex: '#f4efe2', dark: '#b9b09c' },
  { name: 'Tinsel', hex: '#f2b705', dark: '#a87d00' },
  { name: 'Reindeer', hex: '#7a4a24', dark: '#46280f' },
];

const PINE = 0;
const RED = 1;
const SNOW = 2;
const GOLD = 3;
const BROWN = 4;

/** How far a sleeve cell is from the body, 1 to 10, or 0 for the body itself. */
function sleeveDepth(x: number): number {
  if (x < 10) return 10 - x;
  if (x >= 30) return x - 29;
  return 0;
}

export function inSweater(x: number, y: number): boolean {
  if (x < 0 || x >= W || y < 0 || y >= H) return false;
  const d = sleeveDepth(x);
  if (d === 0) {
    if (y < 2 && x >= 15 && x < 25) return false;
    if (y === 2 && x >= 17 && x < 23) return false;
    return true;
  }
  const top = 1 + Math.floor(d * 0.45);
  return y >= top && y < top + 9;
}

const REINDEER = ['x.x.....', '.x......', 'nxx.....', '..xxxxx.', '..xxxxxx', '..x...x.', '..x...x.', '........'];
const SNOWFLAKE = ['x.x.x', '.xxx.', 'xxxxx', '.xxx.', 'x.x.x'];
const LETTERS: Record<string, string[]> = {
  H: ['x.x', 'x.x', 'xxx', 'x.x', 'x.x'],
  O: ['xxx', 'x.x', 'x.x', 'x.x', 'xxx'],
};

function textAt(text: string, x0: number, y0: number, x: number, y: number): boolean {
  let cx = x0;
  for (const ch of text) {
    if (ch === ' ') {
      cx += 2;
      continue;
    }
    const glyph = LETTERS[ch];
    if (glyph !== undefined) {
      const row = glyph[y - y0];
      if (row !== undefined && x >= cx && x < cx + 3 && row[x - cx] === 'x') return true;
      cx += 4;
    }
  }
  return false;
}

function textWidth(text: string): number {
  let w = 0;
  for (const ch of text) w += ch === ' ' ? 2 : 4;
  return w - 1;
}

/** The yarn the chart wants at (x, y). */
export function chartAt(x: number, y: number): number {
  const d = sleeveDepth(x);
  // Ribbing on the hem and the cuffs.
  if (y >= 29 && d === 0) return x % 2 === 0 ? RED : SNOW;
  if (d >= 9) return y % 2 === 0 ? RED : SNOW;
  // Zigzag.
  if (y >= 26) return y === 26 + Math.abs((x % 4) - 2) ? GOLD : RED;
  if (y === 25 || y === 16) return SNOW;
  // Reindeer parade.
  if (y >= 17) {
    const sx = (x + 1) % 10;
    const row = REINDEER[y - 17];
    const c = row !== undefined && sx < 8 ? row[sx] : '.';
    if (c === 'x') return BROWN;
    if (c === 'n') return RED;
    return PINE;
  }
  // HO HO across the chest.
  if (y >= 9) {
    if (y === 9 || y === 15) return x % 2 === 0 ? GOLD : RED;
    const text = 'HO HO';
    const x0 = Math.floor((W - textWidth(text)) / 2);
    return textAt(text, x0, 10, x, y) ? SNOW : RED;
  }
  // Snowy yoke.
  const fx = (x + 3) % 7;
  const fy = y - 2;
  const row = SNOWFLAKE[fy];
  if (row !== undefined && fx < 5 && row[fx] === 'x') return SNOW;
  if ((x + y) % 7 === 0 && (y === 0 || y === 8)) return GOLD;
  return PINE;
}

/** Every stitch in knitting order: bottom row first, left to right, then back right to left, and so on. */
export function knittingOrder(): number[] {
  const order: number[] = [];
  let leftToRight = true;
  for (let y = H - 1; y >= 0; y--) {
    const row: number[] = [];
    for (let x = 0; x < W; x++) if (inSweater(x, y)) row.push(y * W + x);
    if (!leftToRight) row.reverse();
    order.push(...row);
    leftToRight = !leftToRight;
  }
  return order;
}
