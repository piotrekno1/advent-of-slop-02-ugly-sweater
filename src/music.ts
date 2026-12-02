// Jingle Bells (James Lord Pierpont, 1857, public domain), synthesised as annoyingly as possible: a buzzy square lead,
// oom-pah bass, sleigh bells on every beat, and a key change up a semitone every time it loops. Its speed and pitch
// follow the knitter: knit fast and it is jolly, slow down and the tape sags.

const BEAT = 60 / 168; // seconds per beat at full speed

// [midi note, beats]. 0 is a rest.
const MELODY: [number, number][] = [
  [64, 1], [64, 1], [64, 2],
  [64, 1], [64, 1], [64, 2],
  [64, 1], [67, 1], [60, 1.5], [62, 0.5],
  [64, 4],
  [65, 1], [65, 1], [65, 1.5], [65, 0.5],
  [65, 1], [64, 1], [64, 1], [64, 0.5], [64, 0.5],
  [64, 1], [62, 1], [62, 1], [64, 1],
  [62, 2], [67, 2],
  [64, 1], [64, 1], [64, 2],
  [64, 1], [64, 1], [64, 2],
  [64, 1], [67, 1], [60, 1.5], [62, 0.5],
  [64, 4],
  [65, 1], [65, 1], [65, 1.5], [65, 0.5],
  [65, 1], [64, 1], [64, 1], [64, 0.5], [64, 0.5],
  [67, 1], [67, 1], [65, 1], [62, 1],
  [60, 4],
];
// One root per bar, 16 bars.
const ROOTS = [48, 48, 48, 48, 53, 48, 50, 43, 48, 48, 48, 48, 53, 48, 43, 48];
const LOOP_BEATS = ROOTS.length * 4;

interface Note { at: number; midi: number; len: number }
const NOTES: Note[] = (() => {
  const out: Note[] = [];
  let at = 0;
  for (const [midi, len] of MELODY) {
    if (midi > 0) out.push({ at, midi, len });
    at += len;
  }
  return out;
})();

const freq = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

export class Music {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private timer = 0;
  /** Where the song is, in beats since it started, and the audio time that beat falls on. */
  private beat = 0;
  private beatTime = 0;
  private loop = 0;
  /** 0.45 (sagging) to 1.25 (manic). Set from outside. */
  rate = 0.8;
  muted = false;

  start(): void {
    if (this.ctx !== null) {
      void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(ctx.destination);
    const n = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, n, n);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
    this.beatTime = ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 25);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master !== null && this.ctx !== null) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.5, this.ctx.currentTime, 0.05);
    }
  }

  stop(): void {
    window.clearInterval(this.timer);
    void this.ctx?.close();
    this.ctx = null;
  }

  /** The pitch the tape is at: sags with the speed, but only half as much. */
  private pitch(): number {
    return Math.sqrt(this.rate);
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (ctx === null) return;
    // Schedule in quarter-beat steps until 0.15 s ahead.
    while (this.beatTime < ctx.currentTime + 0.15) {
      const step = 0.25;
      const secs = (BEAT * step) / this.rate;
      this.play(this.beat, this.beat + step, this.beatTime, secs / step);
      this.beat += step;
      this.beatTime += secs;
      if (this.beat >= LOOP_BEATS) {
        this.beat -= LOOP_BEATS;
        this.loop = (this.loop + 1) % 7;
      }
    }
  }

  /** Plays what falls in [from, to) of the song, starting at time t, with secPerBeat seconds per beat. */
  private play(from: number, to: number, t: number, secPerBeat: number): void {
    const shift = this.loop; // the key change
    const p = this.pitch();
    for (const note of NOTES) {
      if (note.at >= from && note.at < to) {
        this.lead(freq(note.midi + 12 + shift) * p, t, note.len * secPerBeat * 0.9);
      }
    }
    const isBeat = Math.abs(from - Math.round(from)) < 1e-6;
    if (isBeat) {
      const beatInBar = Math.round(from) % 4;
      const root = ROOTS[Math.floor(from / 4)] ?? 48;
      if (beatInBar === 0 || beatInBar === 2) {
        this.bass(freq(root - 12 + (beatInBar === 2 ? 7 : 0) + shift) * p, t, secPerBeat * 0.8);
      } else {
        for (const iv of [12, 16, 19]) this.chord(freq(root + iv + shift) * p, t, secPerBeat * 0.35);
      }
      this.bells(t, beatInBar % 2 === 1 ? 0.35 : 0.2);
    } else if (Math.abs(from % 1 - 0.5) < 1e-6) {
      this.bells(t, 0.12);
    }
  }

  private envelope(t: number, len: number, peak: number): GainNode {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.01);
    g.gain.setTargetAtTime(peak * 0.6, t + 0.02, 0.08);
    g.gain.setTargetAtTime(0, t + len, 0.04);
    g.connect(this.master!);
    return g;
  }

  private lead(f: number, t: number, len: number): void {
    const ctx = this.ctx!;
    const g = this.envelope(t, len, 0.11);
    // Two oscillators a little out of tune with each other, and a wobbly vibrato.
    const vib = ctx.createOscillator();
    vib.frequency.value = 6.5;
    const vibGain = ctx.createGain();
    vibGain.gain.value = f * 0.012;
    vib.connect(vibGain);
    for (const [type, detune] of [['square', 0], ['sawtooth', 14]] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.detune.value = detune;
      vibGain.connect(o.frequency);
      o.connect(g);
      o.start(t);
      o.stop(t + len + 0.3);
    }
    vib.start(t);
    vib.stop(t + len + 0.3);
  }

  private bass(f: number, t: number, len: number): void {
    const ctx = this.ctx!;
    const g = this.envelope(t, len, 0.22);
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = f;
    o.connect(g);
    o.start(t);
    o.stop(t + len + 0.3);
  }

  private chord(f: number, t: number, len: number): void {
    const ctx = this.ctx!;
    const g = this.envelope(t, len, 0.035);
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = f;
    o.connect(g);
    o.start(t);
    o.stop(t + len + 0.3);
  }

  private bells(t: number, vol: number): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    src.connect(hp).connect(g).connect(this.master!);
    src.start(t, Math.random() * 0.5);
    src.stop(t + 0.15);
  }

  /** The click of the needles. */
  click(wrong: boolean): void {
    const ctx = this.ctx;
    if (ctx === null) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    if (wrong) {
      // A sour honk.
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(155, t);
      o.frequency.linearRampToValueAtTime(110, t + 0.18);
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    } else {
      o.type = 'sine';
      o.frequency.setValueAtTime(1900 + Math.random() * 400, t);
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
    }
    o.connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + 0.25);
  }

  /** One short note, for the sound effects below. */
  private blip(type: OscillatorType, f: number, at: number, len: number, vol: number, slideTo?: number): void {
    const ctx = this.ctx;
    if (ctx === null) return;
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (slideTo !== undefined) o.frequency.linearRampToValueAtTime(slideTo, t + len);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.setTargetAtTime(0, t + len * 0.8, 0.04);
    o.connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + len + 0.3);
  }

  /** Wah, wah, wah, wahhhh: a streak was lost. */
  trombone(): void {
    const notes = [62, 61, 60];
    notes.forEach((m, i) => this.blip('sawtooth', freq(m - 12), i * 0.28, 0.24, 0.16));
    this.blip('sawtooth', freq(59 - 12), 0.84, 0.9, 0.16, freq(57 - 12));
  }

  /** A rising arpeggio when the multiplier goes up: higher for each level. */
  levelUp(mult: number): void {
    const base = 72 + (mult - 2) * 2;
    [0, 4, 7, 12].forEach((iv, i) => this.blip('square', freq(base + iv), i * 0.06, 0.12, 0.06));
  }

  /** Ta-da for a perfect row. */
  fanfare(): void {
    [[72, 0], [76, 0.08], [79, 0.16], [84, 0.24]].forEach(([m, at]) => this.blip('triangle', freq(m!), at!, 0.18, 0.1));
    this.blip('triangle', freq(88), 0.34, 0.5, 0.1);
  }

  /** A little fanfare when a row is done. */
  ding(): void {
    const ctx = this.ctx;
    if (ctx === null) return;
    const t = ctx.currentTime;
    [84, 88, 91].forEach((m, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = freq(m);
      g.gain.setValueAtTime(0.08, t + i * 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.05 + 0.4);
      o.connect(g).connect(this.master!);
      o.start(t + i * 0.05);
      o.stop(t + i * 0.05 + 0.45);
    });
  }
}
