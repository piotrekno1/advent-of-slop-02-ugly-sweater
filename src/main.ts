// Knit your own ugly sweater, one stitch at a time: wiggle the mouse or trackpad over the sweater, swipe on a touch
// screen, or alternate the left and right keys. Each wiggle is one stitch, in whatever yarn you are holding. Jingle
// Bells plays the whole time, as fast as you knit.

import './style.css';
import { H, MAX_SEED, W, inSweater, knittingOrder, makeSweater, randomSeed } from './pattern';
import { Music } from './music';

const app = document.querySelector<HTMLElement>('#app');
if (app === null) throw new Error('Missing #app in index.html');

const ORDER = knittingOrder();
const TOTAL = ORDER.length;
const SAVE_KEY = 'ugly-sweater-v1';
const YARN_COUNT = 5;

/** The sweater being knitted: its number, yarns and chart. */
let sweater = makeSweater(1);
const wantAt = (i: number): number => sweater.chart[i]!;
const yarnOf = (i: number) => sweater.yarns[i]!;

app.innerHTML = `
  <header class="top">
    <h1>Knit your own ugly sweater</h1>
    <p>${TOTAL} stitches. One wiggle each. The carol does not stop until you do.</p>
  </header>
  <div class="stage">
    <div class="knit-area" id="knit">
      <canvas id="canvas" aria-label="The sweater being knitted"></canvas>
      <div class="overlay" id="overlay"></div>
    </div>
    <aside class="panel">
      <section class="pattern">
        <span class="label" id="sweater-no"></span>
        <strong id="sweater-title"></strong>
      </section>
      <section>
        <h2>Yarn basket</h2>
        <div class="yarns" id="yarns"></div>
      </section>
      <section class="wants" id="wants">
        <span class="label">Next stitch wants</span>
        <span class="swatch" id="want-swatch"></span>
        <strong id="want-name"></strong>
        <span class="hint" id="want-hint"></span>
      </section>
      <section class="score">
        <div class="score-main"><span>Score</span><strong id="score">0</strong></div>
        <div class="combo" id="combo-box"><span class="mult" id="mult">×1</span><span id="combo">no streak</span></div>
      </section>
      <section class="stats">
        <div><span>Stitches</span><strong id="s-count"></strong></div>
        <div><span>Row</span><strong id="s-row"></strong></div>
        <div><span>Wrong yarn</span><strong id="s-wrong"></strong></div>
        <div><span>Time</span><strong id="s-time"></strong></div>
      </section>
      <section class="tempo">
        <div class="tempo-head"><span>Jingle Bells is</span><strong id="tempo-word"></strong></div>
        <div class="meter"><div id="tempo-bar"></div></div>
      </section>
      <section class="how">
        <h2>How to knit</h2>
        <ul>
          <li><b>Mouse / trackpad:</b> wiggle left and right over the sweater</li>
          <li><b>Keyboard:</b> alternate <kbd>←</kbd> <kbd>→</kbd> (or <kbd>A</kbd> <kbd>D</kbd>)</li>
          <li><b>Touch:</b> swipe back and forth on the sweater</li>
          <li><b>Change yarn:</b> <kbd>1</kbd>–<kbd>5</kbd> or tap a ball</li>
        </ul>
      </section>
      <div class="buttons">
        <button type="button" id="mute"></button>
        <button type="button" id="restart">Start over</button>
        <button type="button" id="new-sweater">New sweater</button>
      </div>
    </aside>
  </div>
`;

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (el === null) throw new Error(`Missing #${id}`);
  return el as T;
};

const canvas = $<HTMLCanvasElement>('canvas');
const ctx2d = canvas.getContext('2d');
if (ctx2d === null) throw new Error('No 2D canvas');
const ctx: CanvasRenderingContext2D = ctx2d;
const knitArea = $('knit');
const overlay = $('overlay');
const music = new Music();

// ---- State ---------------------------------------------------------------------------------------------------------

let knitted = new Int8Array(W * H).fill(-1);
let pos = 0;
let mistakes = 0;
let yarn = 1;
let elapsed = 0;
let started = false;
let lastStitchAt = 0;
let stitchTimes: number[] = [];
let rowFlash = -Infinity;
let rowFlashPerfect = false;
let score = 0;
let combo = 0;
let bestCombo = 0;
let perfectRows = 0;
let rowWrong = 0;

/** Floating text over the sweater, such as "+20" or "COMBO ×3!". */
interface Popup { text: string; x: number; y: number; t0: number; color: string; size: number; big: boolean }
let popups: Popup[] = [];
/** Confetti for perfect rows, in canvas pixels. */
interface Bit { x: number; y: number; vx: number; vy: number; color: string; t0: number }
let bits: Bit[] = [];

// Scoring: 10 a stitch, times the streak multiplier (one more for every 20 right stitches in a row, up to ×5), times
// a tempo bonus (×1.5 while the music is jolly, ×2 while it is unbearably jolly). A row with no wrong stitches is
// worth 100 plus 10 a stitch.
const STREAK_STEP = 20;
const MAX_MULT = 5;
const BIG_LIFE = 1300;
const multiplier = (): number => Math.min(MAX_MULT, 1 + Math.floor(combo / STREAK_STEP));
const tempoBonus = (): number => (music.rate >= 1.05 ? 2 : music.rate >= 0.8 ? 1.5 : 1);

interface Saved {
  pos: number;
  knitted: string;
  mistakes: number;
  yarn: number;
  elapsed: number;
  muted: boolean;
  seed?: number;
  score?: number;
  combo?: number;
  bestCombo?: number;
  perfectRows?: number;
  rowWrong?: number;
}

function save(): void {
  const data: Saved = {
    pos,
    knitted: Array.from(knitted, (v) => (v < 0 ? '.' : String(v))).join(''),
    mistakes,
    yarn,
    elapsed,
    muted: music.muted,
    seed: sweater.seed,
    score,
    combo,
    bestCombo,
    perfectRows,
    rowWrong,
  };
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // Private mode: no saving, knit in one go.
  }
}

function load(): void {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw === null) return;
    const data = JSON.parse(raw) as Saved;
    if (typeof data.knitted !== 'string' || data.knitted.length !== W * H) return;
    knitted = Int8Array.from(data.knitted, (c) => (c === '.' ? -1 : Number(c)));
    pos = Math.min(Math.max(0, data.pos | 0), TOTAL);
    mistakes = data.mistakes | 0;
    yarn = Math.min(Math.max(0, data.yarn | 0), YARN_COUNT - 1);
    setSweater(validSeed(data.seed) ?? 1);
    elapsed = Number(data.elapsed) || 0;
    music.muted = data.muted === true;
    score = Number(data.score) || 0;
    combo = Number(data.combo) || 0;
    bestCombo = Number(data.bestCombo) || 0;
    perfectRows = Number(data.perfectRows) || 0;
    rowWrong = Number(data.rowWrong) || 0;
  } catch {
    // A broken save: start fresh.
  }
}

function reset(): void {
  knitted = new Int8Array(W * H).fill(-1);
  pos = 0;
  mistakes = 0;
  elapsed = 0;
  stitchTimes = [];
  score = 0;
  combo = 0;
  bestCombo = 0;
  perfectRows = 0;
  rowWrong = 0;
  popups = [];
  bits = [];
  save();
}

const done = (): boolean => pos >= TOTAL;
const rowOf = (i: number): number => Math.floor(i / W);

// ---- Knitting ------------------------------------------------------------------------------------------------------

function stitch(): void {
  if (!started || done()) return;
  const idx = ORDER[pos]!;
  const want = wantAt(idx);
  knitted[idx] = yarn;
  const wrong = yarn !== want;
  pos++;
  const now = performance.now();
  lastStitchAt = now;
  stitchTimes.push(now);
  const [px, py] = stitchCenter(idx);
  if (wrong) {
    mistakes++;
    rowWrong++;
    if (combo >= STREAK_STEP) {
      music.trombone();
      popup(`STREAK LOST (${combo})`, px, py - cellSize, '#ff5a5a', 1.6);
    } else {
      music.click(true);
      popup('oops', px, py, '#ff5a5a', 1);
    }
    combo = 0;
  } else {
    const before = multiplier();
    combo++;
    bestCombo = Math.max(bestCombo, combo);
    const pts = Math.round(10 * multiplier() * tempoBonus());
    score += pts;
    music.click(false);
    popup(`+${pts}`, px, py, multiplier() > 1 ? '#f2b705' : '#f4efe2', 0.9 + multiplier() * 0.12);
    if (multiplier() > before) {
      music.levelUp(multiplier());
      popup(`COMBO ×${multiplier()}!`, px, py - cellSize * 1.6, '#f2b705', 1.9);
    }
  }
  const next = ORDER[pos];
  if (next === undefined || rowOf(next) !== rowOf(idx)) {
    rowFlash = now;
    rowFlashPerfect = rowWrong === 0;
    if (rowWrong === 0) {
      const len = ORDER.filter((i) => rowOf(i) === rowOf(idx)).length;
      const bonus = 100 + 10 * len;
      score += bonus;
      perfectRows++;
      music.fanfare();
      popup(`PERFECT ROW +${bonus}`, originX + (W * cellSize) / 2, py - cellSize * 2.4, '#7dff9b', 2.2);
      confetti(rowOf(idx));
    } else {
      music.ding();
    }
    rowWrong = 0;
  }
  save();
  if (done()) finish();
  updatePanel();
}

function stitchCenter(i: number): [number, number] {
  return [originX + ((i % W) + 0.5) * cellSize, originY + (rowOf(i) + 0.5) * cellSize];
}

/**
 * Small popups ("+20") replace each other, so fast knitting shows one number, not a heap. Big ones (combos, perfect
 * rows, lost streaks) stack upwards so they never sit on top of each other.
 */
function popup(text: string, x: number, y: number, color: string, size: number): void {
  const big = size >= 1.5;
  const now = performance.now();
  if (big) {
    const live = popups.filter((p) => p.big && now - p.t0 < BIG_LIFE).length;
    y -= live * cellSize * 2.2;
  } else {
    popups = popups.filter((p) => p.big);
  }
  popups.push({ text, x, y, t0: now, color, size, big });
}

function confetti(row: number): void {
  const now = performance.now();
  const colors = sweater.yarns.map((y) => y.hex);
  for (let i = 0; i < 60; i++) {
    bits.push({
      x: originX + Math.random() * W * cellSize,
      y: originY + (row + 0.5) * cellSize,
      vx: (Math.random() - 0.5) * 0.25,
      vy: -0.15 - Math.random() * 0.35,
      color: colors[i % colors.length]!,
      t0: now,
    });
  }
}

function setYarn(i: number): void {
  if (i < 0 || i >= YARN_COUNT) return;
  yarn = i;
  save();
  updatePanel();
}

// Mouse, trackpad and touch: every change of direction after enough travel is one stitch.
let lastX: number | null = null;
let dir = 0;
let travel = 0;
knitArea.addEventListener('pointermove', (e) => {
  const x = e.clientX;
  if (lastX === null) {
    lastX = x;
    return;
  }
  const dx = x - lastX;
  lastX = x;
  if (dx === 0) return;
  const d = Math.sign(dx);
  const need = Math.max(10, cellSize * 0.7);
  if (d !== dir) {
    if (travel >= need) stitch();
    dir = d;
    travel = 0;
  }
  travel += Math.abs(dx);
});
knitArea.addEventListener('pointerleave', () => {
  lastX = null;
  dir = 0;
  travel = 0;
});
knitArea.addEventListener('pointerdown', (e) => {
  lastX = e.clientX;
});

// Keyboard: alternate a left key and a right key.
const LEFT = new Set(['ArrowLeft', 'a', 'A', 'f', 'F']);
const RIGHT = new Set(['ArrowRight', 'd', 'D', 'j', 'J']);
let lastSide = '';
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key >= '1' && e.key <= String(YARN_COUNT)) {
    setYarn(Number(e.key) - 1);
    return;
  }
  if (e.key === 'm' || e.key === 'M') {
    toggleMute();
    return;
  }
  const side = LEFT.has(e.key) ? 'L' : RIGHT.has(e.key) ? 'R' : '';
  if (side === '') return;
  e.preventDefault();
  if (e.repeat) return;
  if (side !== lastSide) stitch();
  lastSide = side;
});

// ---- Panel ---------------------------------------------------------------------------------------------------------

const yarnBox = $('yarns');
const yarnButtons = Array.from({ length: YARN_COUNT }, (_, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'yarn';
  b.innerHTML = `<span class="ball"></span><span class="name"></span><kbd>${i + 1}</kbd>`;
  b.addEventListener('click', () => setYarn(i));
  yarnBox.append(b);
  return b;
});

function validSeed(v: unknown): number | null {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= MAX_SEED ? n : null;
}

/** Switches to sweater #seed: its yarns, its chart, and the address bar, so the link shares this sweater. */
function setSweater(seed: number): void {
  sweater = makeSweater(seed);
  yarnButtons.forEach((b, i) => {
    const y = yarnOf(i);
    b.style.setProperty('--c', y.hex);
    b.style.setProperty('--d', y.dark);
    b.querySelector('.name')!.textContent = y.name;
  });
  $('sweater-no').textContent = `Sweater #${seed}`;
  $('sweater-title').textContent = sweater.title;
  const url = new URL(location.href);
  url.searchParams.set('sweater', String(seed));
  history.replaceState(null, '', url);
}

function shareLink(): string {
  const url = new URL(location.href);
  url.search = `?sweater=${sweater.seed}`;
  url.hash = '';
  return url.href;
}

const muteButton = $<HTMLButtonElement>('mute');
function toggleMute(): void {
  music.setMuted(!music.muted);
  save();
  updatePanel();
}
muteButton.addEventListener('click', toggleMute);
$('restart').addEventListener('click', () => begin(true));
$('new-sweater').addEventListener('click', () => begin(true, randomSeed(sweater.seed)));

function fmtTime(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function updatePanel(): void {
  yarnButtons.forEach((b, i) => b.classList.toggle('active', i === yarn));
  const idx = ORDER[pos];
  const wants = $('wants');
  if (idx === undefined) {
    $('want-swatch').style.background = 'transparent';
    $('want-name').textContent = 'nothing. You are free.';
    $('want-hint').textContent = '';
    wants.classList.remove('wrong');
  } else {
    const want = wantAt(idx);
    const y = yarnOf(want);
    $('want-swatch').style.background = y.hex;
    $('want-name').textContent = y.name;
    const wrong = want !== yarn;
    wants.classList.toggle('wrong', wrong);
    $('want-hint').textContent = wrong ? `You are holding ${yarnOf(yarn).name}. Press ${want + 1}.` : 'Right yarn. Wiggle.';
  }
  $('s-count').textContent = `${pos} / ${TOTAL}`;
  const rowsDone = idx === undefined ? H : H - rowOf(idx);
  $('s-row').textContent = `${Math.min(rowsDone, H)} / ${H}`;
  $('s-wrong').textContent = String(mistakes);
  $('score').textContent = score.toLocaleString('en-US');
  const m = multiplier();
  $('mult').textContent = `×${m}`;
  $('combo').textContent =
    combo === 0 ? 'no streak' : m < MAX_MULT ? `streak ${combo}, ×${m + 1} at ${m * STREAK_STEP}` : `streak ${combo}, max!`;
  $('combo-box').dataset['mult'] = String(m);
  muteButton.textContent = music.muted ? 'Unmute (M)' : 'Mute (M)';
}

// ---- Overlays ------------------------------------------------------------------------------------------------------

function showOverlay(html: string | null): void {
  overlay.hidden = html === null;
  overlay.innerHTML = html ?? '';
}

/** Starts knitting: the saved sweater, or a fresh one (another sweater, if a seed is given). */
function begin(fresh: boolean, seed?: number): void {
  if (seed !== undefined) setSweater(seed);
  if (fresh) reset();
  started = true;
  music.start();
  music.setMuted(music.muted);
  showOverlay(null);
  updatePanel();
}

function showStart(): void {
  const resume = pos > 0 && !done();
  showOverlay(`
    <div class="card">
      <h2>${resume ? 'Your sweater missed you' : 'Pick up the needles'}</h2>
      <p class="card-sweater">Sweater #${sweater.seed}: ${sweater.title}</p>
      <p>${
        resume
          ? `${pos} of ${TOTAL} stitches done, ${mistakes} in the wrong yarn.`
          : 'Follow the chart: the faint squares show which yarn each stitch wants. Wiggle to knit. Slow down and the music sags.'
      }</p>
      <p class="controls">Wiggle the mouse or trackpad over the sweater, swipe on touch, or alternate <kbd>←</kbd> <kbd>→</kbd>. Change yarn with <kbd>1</kbd>–<kbd>5</kbd>.</p>
      <div class="card-buttons">
        <button type="button" class="big" id="go">${resume ? 'Keep knitting' : 'Start knitting ♪'}</button>
        ${resume ? '<button type="button" id="fresh">Start over</button>' : ''}
      </div>
    </div>`);
  $('go').addEventListener('click', () => begin(false));
  if (resume) $('fresh').addEventListener('click', () => begin(true));
}

function verdict(): string {
  const r = mistakes / TOTAL;
  if (mistakes === 0) return 'Flawless. Somehow still ugly.';
  if (r < 0.02) return 'Grandma would wear it to church.';
  if (r < 0.08) return 'Festive. Questionable. Perfect.';
  if (r < 0.25) return 'A crime against Christmas.';
  return 'Abstract art. The reindeer have left.';
}

function finish(): void {
  music.ding();
  const exact = (100 * (TOTAL - mistakes)) / TOTAL;
  // Never round a wrong stitch up to 100%.
  const accuracy = mistakes === 0 ? '100' : Math.min(99.9, Math.floor(exact * 10) / 10).toFixed(1);
  showOverlay(`
    <div class="card done">
      <h2>It is finished. It is hideous.</h2>
      <p class="card-sweater">Sweater #${sweater.seed}: ${sweater.title}</p>
      <p class="verdict">${verdict()}</p>
      <p class="final-score">${score.toLocaleString('en-US')} points</p>
      <ul class="final-stats">
        <li><strong>${accuracy}%</strong> right yarn</li>
        <li><strong>${perfectRows}/${H}</strong> perfect rows</li>
        <li><strong>${bestCombo}</strong> best streak</li>
        <li><strong>${fmtTime(elapsed)}</strong> time</li>
      </ul>
      <div class="card-buttons">
        <button type="button" class="big" id="download">Download sweater</button>
        <button type="button" id="again">Knit a new sweater</button>
        <button type="button" id="share">Copy link to this pattern</button>
        <button type="button" id="admire">Just admire it</button>
      </div>
    </div>`);
  $('download').addEventListener('click', download);
  $('again').addEventListener('click', () => begin(true, randomSeed(sweater.seed)));
  $('share').addEventListener('click', () => {
    const b = $('share');
    navigator.clipboard.writeText(shareLink()).then(
      () => (b.textContent = 'Copied! Send it to a rival.'),
      () => (b.textContent = shareLink()),
    );
  });
  $('admire').addEventListener('click', () => showOverlay(null));
}

// ---- Drawing -------------------------------------------------------------------------------------------------------

let cellSize = 16;
let originX = 0;
let originY = 0;

function resize(): void {
  const rect = knitArea.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  canvas.style.width = `${rect.width}px`;
  canvas.style.height = `${rect.height}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  cellSize = Math.max(4, Math.floor(Math.min((rect.width - 24) / W, (rect.height - 24) / H)));
  originX = Math.round((rect.width - cellSize * W) / 2);
  originY = Math.round((rect.height - cellSize * H) / 2);
}
new ResizeObserver(resize).observe(knitArea);

/** A small fixed wobble per stitch, so it looks hand-made. */
function jitter(i: number): number {
  const s = Math.sin(i * 127.1) * 43758.5453;
  return s - Math.floor(s) - 0.5;
}

function drawStitch(g: CanvasRenderingContext2D, i: number, color: number, ox: number, oy: number, s: number): void {
  const x = i % W;
  const y = rowOf(i);
  const cx = ox + (x + 0.5) * s + jitter(i) * s * 0.06;
  const cy = oy + (y + 0.5) * s + jitter(i + 7) * s * 0.06;
  const yarnColor = yarnOf(color);
  g.fillStyle = yarnColor.hex;
  g.strokeStyle = yarnColor.dark;
  g.lineWidth = Math.max(1, s * 0.07);
  for (const side of [-1, 1]) {
    g.beginPath();
    g.ellipse(cx + side * s * 0.21, cy + s * 0.02, s * 0.25, s * 0.56, side * 0.5, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
  // A highlight on each leg.
  g.strokeStyle = 'rgba(255,255,255,0.22)';
  g.lineWidth = Math.max(1, s * 0.06);
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(cx + side * s * 0.36, cy - s * 0.32);
    g.lineTo(cx + side * s * 0.14, cy + s * 0.18);
    g.stroke();
  }
}

function drawSweater(g: CanvasRenderingContext2D, ox: number, oy: number, s: number, ghosts: boolean): void {
  // Ghost chart first, then stitches from the top row down, so lower rows overlap the ones above like real knitting.
  if (ghosts) {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (!inSweater(x, y) || knitted[i]! >= 0) continue;
        g.fillStyle = yarnOf(wantAt(i)).hex;
        g.globalAlpha = 0.28;
        g.fillRect(ox + x * s + 1, oy + y * s + 1, s - 2, s - 2);
        g.globalAlpha = 0.5;
        g.beginPath();
        g.arc(ox + (x + 0.5) * s, oy + (y + 0.5) * s, s * 0.12, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.globalAlpha = 1;
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const c = knitted[i]!;
      if (c >= 0) drawStitch(g, i, c, ox, oy, s);
    }
  }
}

function drawNeedle(x1: number, y1: number, x2: number, y2: number, s: number): void {
  // x1,y1 is the knob, x2,y2 the point.
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#7d5326';
  ctx.lineWidth = s * 0.34;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.strokeStyle = '#e2b977';
  ctx.lineWidth = s * 0.22;
  ctx.stroke();
  ctx.fillStyle = '#d1162f';
  ctx.beginPath();
  ctx.arc(x1, y1, s * 0.42, 0, Math.PI * 2);
  ctx.fill();
}

function frame(now: number): void {
  // Speed: stitches in the last 1.5 seconds. The music follows it.
  stitchTimes = stitchTimes.filter((t) => now - t < 1500);
  const sps = stitchTimes.length / 1.5;
  const target = done() ? 1 : 0.45 + Math.min(sps / 6, 1) * 0.8;
  music.rate += (target - music.rate) * (target > music.rate ? 0.08 : 0.025);
  if (started && !done() && document.visibilityState === 'visible') elapsed += Math.min(100, now - lastFrame);
  lastFrame = now;

  const rect = knitArea.getBoundingClientRect();
  ctx.clearRect(0, 0, rect.width, rect.height);
  const s = cellSize;
  drawSweater(ctx, originX, originY, s, true);

  const idx = ORDER[pos];
  if (idx !== undefined && started) {
    const x = idx % W;
    const y = rowOf(idx);
    const cx = originX + (x + 0.5) * s;
    const cy = originY + (y + 0.5) * s;
    // The yarn, trailing off to the basket.
    ctx.strokeStyle = yarnOf(yarn).hex;
    ctx.lineWidth = Math.max(2, s * 0.18);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.bezierCurveTo(cx, cy + s * 4, rect.width - 40, rect.height - 120, rect.width + 10, rect.height - 20);
    ctx.stroke();
    // The current stitch.
    // The current stitch: ringed in the yarn it wants, flashing red if you hold the wrong one.
    const want = wantAt(idx);
    const pulse = 0.5 + 0.5 * Math.sin(now / 160);
    ctx.lineWidth = Math.max(2, s * 0.14);
    ctx.strokeStyle = want === yarn ? '#fff' : pulse > 0.5 ? '#ff2a2a' : '#fff';
    ctx.strokeRect(originX + x * s - 2, originY + y * s - 2, s + 4, s + 4);
    ctx.fillStyle = yarnOf(want).hex;
    ctx.globalAlpha = 0.6 + pulse * 0.4;
    ctx.fillRect(originX + x * s + 1, originY + y * s + 1, s - 2, s - 2);
    ctx.globalAlpha = 1;
    // Two crossed needles that jump on every stitch.
    const bounce = Math.max(0, 1 - (now - lastStitchAt) / 120) * s * 0.35;
    const len = s * 9;
    drawNeedle(cx - len, cy + s * 1.4 + bounce, cx + s * 0.6, cy - s * 0.5 - bounce, s);
    drawNeedle(cx + len, cy + s * 1.4 - bounce, cx - s * 0.6, cy - s * 0.5 + bounce, s);
  }

  // A flash across the row just finished.
  const since = now - rowFlash;
  if (since < 500 && idx !== undefined) {
    const y = rowOf(idx) + 1;
    ctx.fillStyle = rowFlashPerfect
      ? `rgba(125,255,155,${0.6 * (1 - since / 500)})`
      : `rgba(255,240,180,${0.35 * (1 - since / 500)})`;
    ctx.fillRect(originX, originY + y * s, W * s, s);
  }

  // Confetti.
  bits = bits.filter((b) => now - b.t0 < 1600);
  for (const b of bits) {
    const t = now - b.t0;
    ctx.globalAlpha = 1 - t / 1600;
    ctx.fillStyle = b.color;
    ctx.fillRect(b.x + b.vx * t, b.y + b.vy * t + 0.0004 * t * t, 5, 8);
  }
  ctx.globalAlpha = 1;

  // Popups float up and fade.
  popups = popups.filter((p) => now - p.t0 < (p.big ? BIG_LIFE : 450));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (const p of popups) {
    const t = (now - p.t0) / (p.big ? BIG_LIFE : 450);
    const size = Math.round(Math.max(12, s * 0.9) * p.size * (t < 0.15 ? 0.6 + t * 2.7 : 1));
    ctx.font = `700 ${size}px "Cooper Black", "Arial Rounded MT Bold", "Trebuchet MS", Georgia, serif`;
    ctx.globalAlpha = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
    const y = p.y - s * 0.6 - t * s * (p.big ? 1.5 : 1.2);
    // Keep big text inside the canvas.
    const half = ctx.measureText(p.text).width / 2 + 6;
    const x = Math.min(Math.max(p.x, half), rect.width - half);
    ctx.lineWidth = Math.max(3, size * 0.18);
    ctx.strokeStyle = '#2a1206';
    ctx.strokeText(p.text, x, y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, x, y);
  }
  ctx.globalAlpha = 1;

  // Tempo meter.
  const r = music.rate;
  $('tempo-bar').style.width = `${Math.round(((r - 0.45) / 0.8) * 100)}%`;
  $('tempo-word').textContent =
    !started ? 'waiting' : r < 0.55 ? 'sagging' : r < 0.8 ? 'dragging' : r < 1.05 ? 'jolly ×1.5' : 'unbearably jolly ×2';
  $('s-time').textContent = fmtTime(elapsed);

  requestAnimationFrame(frame);
}
let lastFrame = performance.now();

// ---- Download ------------------------------------------------------------------------------------------------------

function download(): void {
  const s = 24;
  const m = 40;
  const out = document.createElement('canvas');
  out.width = W * s + m * 2;
  out.height = H * s + m * 2 + 50;
  const g = out.getContext('2d');
  if (g === null) return;
  g.fillStyle = '#3a0d12';
  g.fillRect(0, 0, out.width, out.height);
  drawSweater(g, m, m, s, false);
  g.fillStyle = '#f4efe2';
  g.font = '700 22px "Cooper Black", "Arial Rounded MT Bold", Georgia, serif';
  g.textAlign = 'center';
  g.fillText(`Sweater #${sweater.seed}: ${score.toLocaleString('en-US')} points. ${verdict()}`, out.width / 2, out.height - 32);
  out.toBlob((blob) => {
    if (blob === null) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ugly-sweater-${sweater.seed}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
}

// ---- Go ------------------------------------------------------------------------------------------------------------

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') save();
});

// Read the link first: loading the saved sweater rewrites the address bar.
const linked = validSeed(new URLSearchParams(location.search).get('sweater'));
load();
setSweater(sweater.seed);
resize();
updatePanel();
const fromLink = linked !== null && linked !== sweater.seed;
if (fromLink && pos > 0 && !done()) {
  // Someone sent a sweater, but there is one on the needles already.
  const mine = sweater.seed;
  const theirs = makeSweater(linked);
  showOverlay(`
    <div class="card">
      <h2>Someone sent you a sweater</h2>
      <p class="card-sweater">Sweater #${linked}: ${theirs.title}</p>
      <p>You are ${pos} stitches into Sweater #${mine}. Starting this one puts yours down for good.</p>
      <div class="card-buttons">
        <button type="button" class="big" id="go-theirs">Knit #${linked} ♪</button>
        <button type="button" id="go-mine">Back to my #${mine}</button>
      </div>
    </div>`);
  setSweater(mine);
  $('go-theirs').addEventListener('click', () => begin(true, linked));
  $('go-mine').addEventListener('click', () => begin(false));
} else if (fromLink) {
  setSweater(linked);
  reset();
  updatePanel();
  showStart();
} else if (done()) {
  started = true;
  finish();
} else {
  showStart();
}
requestAnimationFrame(frame);
