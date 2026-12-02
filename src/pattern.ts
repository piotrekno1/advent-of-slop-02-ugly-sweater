// The sweater: a grid of stitches in the shape of a jumper (body, two drooping sleeves, a neck hole) and the chart
// that says which yarn each stitch wants. Row 0 is the top. Knitting starts at the bottom and goes back and forth.
//
// The shape is the same for every sweater, so scores compare. The pattern and the yarns come from a number: sweater
// #1 is the classic (reindeer, HO HO), every other number picks its own bands and colours, the same for everyone.

export const W = 40;
export const H = 32;
export const MAX_SEED = 9999;

export interface Yarn {
  name: string;
  hex: string;
  dark: string;
}

export interface Sweater {
  seed: number;
  title: string;
  yarns: Yarn[];
  /** The yarn (0 to 4) the chart wants at each cell, y * W + x; -1 outside the sweater. */
  chart: Int8Array;
}

// ---- Shape ---------------------------------------------------------------------------------------------------------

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

// ---- Yarns ---------------------------------------------------------------------------------------------------------

function darken(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number): string => Math.round(v * 0.6).toString(16).padStart(2, '0');
  return `#${f((n >> 16) & 255)}${f((n >> 8) & 255)}${f(n & 255)}`;
}

const yarn = (name: string, hex: string): Yarn => ({ name, hex, dark: darken(hex) });

/** Five yarns each. Classic first; the rest are free to clash. */
const PALETTES: { name: string; yarns: Yarn[] }[] = [
  {
    name: 'Classic',
    yarns: [yarn('Pine', '#1f7a3a'), yarn('Santa red', '#d1162f'), yarn('Snow', '#f4efe2'), yarn('Tinsel', '#f2b705'), yarn('Reindeer', '#7a4a24')],
  },
  {
    name: 'Mustard & hot pink',
    yarns: [yarn('Mustard', '#d4a017'), yarn('Hot pink', '#ff3e9a'), yarn('Cream', '#fff4dc'), yarn('Teal', '#0f8b8d'), yarn('Plum', '#5b1e5a')],
  },
  {
    name: 'Frostbite',
    yarns: [yarn('Navy', '#1b2a6b'), yarn('Ice', '#8fd3ff'), yarn('Snow', '#f4f7fb'), yarn('Lilac', '#b07cff'), yarn('Silver', '#9aa3ad')],
  },
  {
    name: 'Pine & purple',
    yarns: [yarn('Pine', '#1f7a3a'), yarn('Purple', '#7b2fa5'), yarn('Snow', '#f4efe2'), yarn('Lime', '#a6e22e'), yarn('Tangerine', '#ff7a1a')],
  },
  {
    name: 'Candy shop',
    yarns: [yarn('Mint', '#5fd3a0'), yarn('Candy red', '#e8213f'), yarn('Sugar', '#ffffff'), yarn('Bubblegum', '#ff9cc6'), yarn('Cocoa', '#5a3418')],
  },
  {
    name: 'Bin bag',
    yarns: [yarn('Olive', '#6b7a2a'), yarn('Rust', '#a4471f'), yarn('Beige', '#d8c7a0'), yarn('Mustard', '#d4a017'), yarn('Slate', '#4e5560')],
  },
  {
    name: 'Grandma\'s couch',
    yarns: [yarn('Teal', '#14706e'), yarn('Maroon', '#8a1538'), yarn('Peach', '#ffc8a2'), yarn('Gold', '#e0a400'), yarn('Brown', '#6b4226')],
  },
];

// ---- Motifs --------------------------------------------------------------------------------------------------------

/** 8 by 8, tiled every 10 stitches across the main band. x is the motif yarn, o its second yarn. */
const MOTIFS: Record<string, string[]> = {
  reindeer: ['x.x.....', '.x......', 'oxx.....', '..xxxxx.', '..xxxxxx', '..x...x.', '..x...x.', '........'],
  trees: ['...o....', '...x....', '..xxx...', '.xoxxx..', '..xxx...', '.xxxox..', 'xxxxxxx.', '...o....'],
  penguins: ['..xxxx..', '.xoxxox.', '.xxxxxx.', 'xxooooxx', 'x.oooo.x', '..oooo..', '..xxxx..', '.oo..oo.'],
  gingerbread: ['...xx...', '..xxxx..', '...xx...', '.xxxxxx.', 'x.xoox.x', '..xxxx..', '..x..x..', '.xx..xx.'],
  presents: ['..o..o..', '...oo...', 'xxxooxxx', 'xxxooxxx', 'oooooooo', 'xxxooxxx', 'xxxooxxx', 'xxxooxxx'],
};
const MOTIF_NAMES: Record<string, string> = {
  reindeer: 'Reindeer',
  trees: 'Trees',
  penguins: 'Penguins',
  gingerbread: 'Gingerbread',
  presents: 'Presents',
};

const LETTERS: Record<string, string[]> = {
  A: ['.x.', 'x.x', 'xxx', 'x.x', 'x.x'],
  E: ['xxx', 'x..', 'xx.', 'x..', 'xxx'],
  G: ['xxx', 'x..', 'x.x', 'x.x', 'xxx'],
  H: ['x.x', 'x.x', 'xxx', 'x.x', 'x.x'],
  J: ['..x', '..x', '..x', 'x.x', 'xxx'],
  K: ['x.x', 'x.x', 'xx.', 'x.x', 'x.x'],
  L: ['x..', 'x..', 'x..', 'x..', 'xxx'],
  N: ['xx.', 'x.x', 'x.x', 'x.x', 'x.x'],
  O: ['xxx', 'x.x', 'x.x', 'x.x', 'xxx'],
  U: ['x.x', 'x.x', 'x.x', 'x.x', 'xxx'],
  Y: ['x.x', 'x.x', '.x.', '.x.', '.x.'],
};
/** All fit across the body, 20 stitches. */
const TEXTS = ['HO HO', 'NOEL', 'UGH', 'JOY', 'YULE', 'LOL', 'OK', 'NO', 'NAH', 'HO'];

const SNOWFLAKE = ['x.x.x', '.xxx.', 'xxxxx', '.xxx.', 'x.x.x'];
const STAR = ['..x..', '.xxx.', 'xxxxx', '.xxx.', 'x...x'];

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

// ---- Design --------------------------------------------------------------------------------------------------------

/** A design: what goes in each band and in which yarns (0 to 4). */
interface Design {
  palette: number;
  hem: 'rib' | 'check' | 'stripe';
  hemA: number;
  hemB: number;
  border: 'zigzag' | 'cane' | 'hearts' | 'dots';
  borderBg: number;
  borderFg: number;
  line: number;
  motif: string;
  mainBg: number;
  mainFg: number;
  mainFg2: number;
  text: string;
  textBg: number;
  textFg: number;
  textDot: number;
  yoke: 'flakes' | 'stars' | 'polka';
  yokeBg: number;
  yokeFg: number;
  yokeFg2: number;
}

const CLASSIC: Design = {
  palette: 0,
  hem: 'rib',
  hemA: 1,
  hemB: 2,
  border: 'zigzag',
  borderBg: 1,
  borderFg: 3,
  line: 2,
  motif: 'reindeer',
  mainBg: 0,
  mainFg: 4,
  mainFg2: 1,
  text: 'HO HO',
  textBg: 1,
  textFg: 2,
  textDot: 3,
  yoke: 'flakes',
  yokeBg: 0,
  yokeFg: 2,
  yokeFg2: 3,
};

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function design(seed: number): Design {
  if (seed === 1) return CLASSIC;
  const rnd = mulberry32(seed * 7919 + 17);
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]!;
  /** A background yarn and foreground yarns that all differ from it and each other. */
  const roles = (n: number): number[] => {
    const all = [0, 1, 2, 3, 4];
    const out: number[] = [];
    for (let i = 0; i < n; i++) out.push(all.splice(Math.floor(rnd() * all.length), 1)[0]!);
    return out;
  };
  const [hemA, hemB] = roles(2) as [number, number];
  const [borderBg, borderFg] = roles(2) as [number, number];
  const [mainBg, mainFg, mainFg2] = roles(3) as [number, number, number];
  const [textBg, textFg, textDot] = roles(3) as [number, number, number];
  const [yokeBg, yokeFg, yokeFg2] = roles(3) as [number, number, number];
  return {
    palette: Math.floor(rnd() * PALETTES.length),
    hem: pick(['rib', 'check', 'stripe'] as const),
    hemA,
    hemB,
    border: pick(['zigzag', 'cane', 'hearts', 'dots'] as const),
    borderBg,
    borderFg,
    line: pick([0, 1, 2, 3, 4].filter((r) => r !== mainBg)),
    motif: pick(Object.keys(MOTIFS)),
    mainBg,
    mainFg,
    mainFg2,
    text: pick(TEXTS),
    textBg,
    textFg,
    textDot,
    yoke: pick(['flakes', 'stars', 'polka'] as const),
    yokeBg,
    yokeFg,
    yokeFg2,
  };
}

function chartAt(d: Design, x: number, y: number): number {
  const depth = sleeveDepth(x);
  // Hem and cuffs.
  const hem = (u: number, v: number): number => {
    if (d.hem === 'rib') return u % 2 === 0 ? d.hemA : d.hemB;
    if (d.hem === 'check') return (u + v) % 2 === 0 ? d.hemA : d.hemB;
    return v % 2 === 0 ? d.hemA : d.hemB;
  };
  if (y >= 29 && depth === 0) return hem(x, y);
  if (depth >= 9) return hem(y, x);
  // Border.
  if (y >= 26) {
    const v = y - 26;
    switch (d.border) {
      case 'zigzag':
        return v === Math.abs((x % 4) - 2) ? d.borderFg : d.borderBg;
      case 'cane':
        return (x + y) % 4 < 2 ? d.borderFg : d.borderBg;
      case 'hearts': {
        const row = ['x.x', 'xxx', '.x.'][v]!;
        const hx = x % 4;
        return hx < 3 && row[hx] === 'x' ? d.borderFg : d.borderBg;
      }
      case 'dots':
        return v === 1 && x % 3 === 1 ? d.borderFg : d.borderBg;
    }
  }
  if (y === 25 || y === 16) return d.line;
  // The main band of motifs.
  if (y >= 17) {
    const sx = (x + 1) % 10;
    const row = MOTIFS[d.motif]![y - 17];
    const c = row !== undefined && sx < 8 ? row[sx] : '.';
    if (c === 'x') return d.mainFg;
    if (c === 'o') return d.mainFg2;
    return d.mainBg;
  }
  // Words across the chest.
  if (y >= 9) {
    if (y === 9 || y === 15) return x % 2 === 0 ? d.textDot : d.textBg;
    const x0 = Math.floor((W - textWidth(d.text)) / 2);
    return textAt(d.text, x0, 10, x, y) ? d.textFg : d.textBg;
  }
  // Yoke.
  if (d.yoke === 'polka') {
    const shift = Math.floor(y / 2) % 2 === 0 ? 0 : 2;
    if (y % 2 === 0 && (x + shift) % 4 === 0) return d.yokeFg;
    return d.yokeBg;
  }
  const shape = d.yoke === 'stars' ? STAR : SNOWFLAKE;
  const row = shape[y - 2];
  const fx = (x + 3) % 7;
  if (row !== undefined && fx < 5 && row[fx] === 'x') return d.yokeFg;
  if ((x + y) % 7 === 0 && (y === 0 || y === 8)) return d.yokeFg2;
  return d.yokeBg;
}

export function makeSweater(seed: number): Sweater {
  const d = design(seed);
  const palette = PALETTES[d.palette]!;
  const chart = new Int8Array(W * H).fill(-1);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (inSweater(x, y)) chart[y * W + x] = chartAt(d, x, y);
  const title = seed === 1 ? 'The Classic' : `${MOTIF_NAMES[d.motif]} & “${d.text}”, ${palette.name}`;
  return { seed, title, yarns: palette.yarns, chart };
}

export function randomSeed(not: number): number {
  for (;;) {
    const s = 2 + Math.floor(Math.random() * (MAX_SEED - 1));
    if (s !== not) return s;
  }
}
