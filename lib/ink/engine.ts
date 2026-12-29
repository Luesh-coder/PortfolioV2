/*
 * The ink engine: black fireworks behind the page.
 *
 * Three fixed canvases:
 *   ink     – WebGL: the body of each burst, and the flood at the end of the page (see renderer.ts)
 *   specks  – 2D: shells climbing, and the drops each burst throws
 *   ash     – 2D: fallout drifting down, ink shed by type as it lands, out-of-focus discs near the lens
 *
 * Every burst is drawn from a single number, its moment `t` (0 ignition .. ~1.25 gone), so there are two kinds:
 *   hanging – climbs, ignites, then slows almost to a stop at its `rest` moment. Scrolling pushes it onward.
 *   live    – plays through and is gone in under three seconds (clicks, the timer, the contact form).
 *
 * The five chapters are five moments of one burst: the ring (About), the crust (Projects), the lace (Stack),
 * the drops (Career path), the trace (Contact). Each chapter's burst reveals the chapter when it ignites, then
 * keeps pace beside the text and comes apart as you read down. These, and the largest burst in the hero, turn
 * slowly where they hang, like globes on tilted axes; scrolling down spins them faster, and they wind down when it
 * stops (see TURN). They can also be taken hold of: the ink follows the pointer, and let go in motion it keeps that
 * motion until friction brings it back to its slow turn.
 *
 * The page is found by id/class: #hero, #heroText, .chapter > .body, #footer, #footText, .arena
 * startInk() returns a cleanup function (safe for React Strict Mode's double effects).
 */

import { BURST_EVENT, type BurstDetail } from './burst-event';
import { createInkRenderer, type BurstDraw, type KeepBox, type RGB } from './renderer';

type Rect = KeepBox & { w: number; h: number };
type Tone = 'ink' | 'paper'; // paper bursts open inside the flood

type Burst = {
  id: string;
  x: number; y: number; r: number;     // centre (document px) and full reach
  seed: RGB; tone: Tone;
  drops: Float32Array;                 // see makeDrops
  climb: number;                       // px the shell climbs before it ignites (0 = ignite at once)
  sway: number;
  born: number;                        // ms timestamp the shell leaves, -1 = not yet
  rest: number;                        // the moment it hangs at; Infinity for live bursts
  t: number;                           // the moment being drawn
  scrub?: { from: number; to: number; y0: number; y1: number }; // scrolling y0..y1 moves rest from..to
  follow?: { y0: number; y1: number }; // keeps to the middle of the screen between these two heights
  trigger?: number;                    // launches when this document y passes TRIGGER of the viewport
  onIgnite?: () => void;
  lit: boolean;
  charge?: boolean;                    // held under the cursor, swelling
  spin?: Spin;                         // the main burst of each section turns in place
};

type Vec = [number, number, number];
type Spin = {
  turn: Float32Array;                  // which way round it is: a 3x3 rotation, row by row
  axis: Vec;                           // what it turns about when left alone
  fling: Vec;                          // the motion the visitor has given it: radians/s about each screen axis
  pull: Vec;                           // how far the pointer has turned it since the last frame, radians
};

type Puff = { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number };

export type InkElements = { ink: HTMLCanvasElement; specks: HTMLCanvasElement; ash: HTMLCanvasElement; haze: HTMLElement };

const TRIGGER = 0.78;   // chapters launch when their top edge passes this fraction of the viewport
const RATE = 1.35;      // how fast a burst opens, in moments per second
const GONE = 1.24;      // live bursts are removed here
const CHARGED = 0.135;  // the moment a held shell waits at: the ring with its window of sky
const STAGES: [number, number][] = [[0.17, 0.285], [0.285, 0.385], [0.385, 0.50], [0.50, 0.66], [0.62, 0.86]];
const TURN = {
  idle: 0.12,   // radians/s at rest
  perPx: 0.0012, max: 3, // radians added per px scrolled down, and the most that can add per second
  coast: 1.6,   // how long a thrown burst keeps going: seconds to lose about two thirds of its speed
  fling: 14,    // the fastest it can be thrown, radians/s
};
const CLICK_IGNORE = 'a, button, input, textarea, label, form, nav, .clearing, .hero-text, .foot-text';
const DROP = 8; // floats per drop: dx, dy, dz, shell, size, stretch, spin, ends

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const UPRIGHT = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);

// The axis a burst turns about when left alone. It leans to one side by `tilt`, and its foot comes toward us, since we
// look up at it. Everything here is x right, y down, z toward the viewer, and the near side travels left to right.
const axisFor = (tilt: number): Vec => [-Math.sin(tilt) * Math.cos(0.38), Math.cos(tilt) * Math.cos(0.38), Math.sin(0.38)];

// Turns `m` (3x3, row by row) about the direction of `w`, by its length in radians.
function rotate(m: Float32Array, [x, y, z]: Vec) {
  const a = Math.hypot(x, y, z); if (a < 1e-7) return;
  const s = Math.sin(a) / a, k = (1 - Math.cos(a)) / (a * a);
  for (let c = 0; c < 3; c++) {
    const p = m[c], q = m[c + 3], r = m[c + 6];
    const e = y * r - z * q, f = z * p - x * r, g = x * q - y * p;
    m[c] = p + s * e + k * (y * g - z * f); m[c + 3] = q + s * f + k * (z * e - x * g); m[c + 6] = r + s * g + k * (x * f - y * e);
  }
  // thousands of small turns add up to a skew, so square it up each time
  const n0 = Math.hypot(m[0], m[1], m[2]); m[0] /= n0; m[1] /= n0; m[2] /= n0;
  const d = m[0] * m[3] + m[1] * m[4] + m[2] * m[5]; m[3] -= d * m[0]; m[4] -= d * m[1]; m[5] -= d * m[2];
  const n1 = Math.hypot(m[3], m[4], m[5]); m[3] /= n1; m[4] /= n1; m[5] /= n1;
  m[6] = m[1] * m[5] - m[2] * m[4]; m[7] = m[2] * m[3] - m[0] * m[5]; m[8] = m[0] * m[4] - m[1] * m[3];
}
const reachAt = (t: number) => 1 - Math.pow(1 - clamp(t / 0.6, 0, 1), 1.6); // matches Ro in the shader

export function startInk(el: InkElements): () => void {
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sp = el.specks.getContext('2d');
  const as = el.ash.getContext('2d');
  const hero = document.getElementById('hero');
  const heroText = document.getElementById('heroText');
  const footer = document.getElementById('footer');
  const footText = document.getElementById('footText');
  const arena = document.querySelector<HTMLElement>('.arena');
  const chapters = Array.from(document.querySelectorAll<HTMLElement>('.chapter'));
  const wake = () => { chapters.forEach(c => c.classList.remove('dormant')); footer?.classList.remove('dormant'); };
  if (!sp || !as || !hero || !heroText || !footer || !footText) { wake(); return () => {}; }
  const gl = createInkRenderer(el.ink);

  let alive = true;
  const timers = new Set<number>();
  const later = (fn: () => void, ms: number) => { const id = window.setTimeout(() => { timers.delete(id); if (alive) fn(); }, ms); timers.add(id); return id; };
  if (reduce) wake();

  // ---------- colours (re-read when the theme changes) ----------
  const col = { ink: [0, 0, 0] as RGB, paper: [1, 1, 1] as RGB, inkCss: '#000', paperCss: '#fff', rgb: '0,0,0' };
  let dirty = true;
  function parse(c: string): RGB { // the build shortens #ffffff to #fff, so take both
    const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c); if (!m) return [0, 0, 0];
    const n = parseInt(m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1], 16);
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }
  function readColors() {
    const cs = getComputedStyle(root), v = (n: string) => cs.getPropertyValue(n).trim();
    col.inkCss = v('--hypha') || col.inkCss; col.ink = parse(col.inkCss);
    col.paperCss = v('--paper') || col.paperCss; col.paper = parse(col.paperCss);
    col.rgb = v('--rgb') || col.rgb;
    dirty = true;
  }
  const themeObserver = new MutationObserver(() => { readColors(); if (reduce) { draw(); drawAsh(0, 0); } });
  themeObserver.observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  // ---------- seeded randomness: one seed per visit, so resizing never reshuffles the sky ----------
  const runSeed = (Math.random() * 2 ** 31) | 0;
  function rng(key: string) {
    let s = runSeed; for (let i = 0; i < key.length; i++) s = Math.imul(s ^ key.charCodeAt(i), 0x5bd1e995);
    return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }

  // The drops a burst throws. They sit on the same sphere as the ink, a little further out.
  function makeDrops(r: number, rnd: () => number) {
    const n = Math.round(clamp(r * 1.15, 40, 260)), A = new Float32Array(n * DROP);
    for (let i = 0; i < n; i++) {
      const z = rnd() * 2 - 1, a = rnd() * 6.283, q = Math.sqrt(1 - z * z), dust = rnd() < 0.5;
      A.set([
        Math.cos(a) * q, Math.sin(a) * q, z,
        rnd() < 0.68 ? 0.94 + rnd() * rnd() * 0.42 : 0.45 + rnd() * 0.5,
        dust ? 0.45 + rnd() * 0.7 : Math.min(4.6, (0.006 + Math.pow(rnd(), 2.4) * 0.018) * r),
        1 + rnd() * rnd() * 0.8, rnd() * 3.14,
        dust ? 0.95 + rnd() * 0.4 : 0.62 + rnd() * 0.5,
      ], i * DROP);
    }
    return A;
  }

  // ---------- layout ----------
  let W = innerWidth, H = innerHeight, mobile = W <= 820;
  let keep: KeepBox[] = [], bodies: Rect[] = [];
  let hanging: Burst[] = [];
  const live: Burst[] = [];
  let flood = { top: Infinity, bot: Infinity, start: -1, seed: 0, level: 0 };

  function docRect(node: Element): Rect { const r = node.getBoundingClientRect(); return { l: r.left + scrollX, t: r.top + scrollY, r: r.right + scrollX, b: r.bottom + scrollY, w: r.width, h: r.height }; }
  const inflate = (r: KeepBox, p: number): KeepBox => ({ l: r.l - p, t: r.t - p, r: r.r + p, b: r.b + p });
  const away = (x: number, y: number) => { let m = Infinity; for (const k of keep) m = Math.min(m, Math.hypot(Math.max(k.l - x, x - k.r, 0), Math.max(k.t - y, y - k.b, 0))); return m; };

  function plan() {
    W = innerWidth; H = innerHeight; mobile = W <= 820;
    const old = new Map(hanging.map(b => [b.id, b]));
    const hr = docRect(hero!), text = docRect(heroText!), foot = docRect(footer!), ft = docRect(footText!);
    const docH = root.scrollHeight;
    bodies = chapters.map(c => docRect(c.querySelector('.body') ?? c));
    keep = [inflate(text, mobile ? 4 : 14), inflate(ft, 26), ...bodies.map(b => inflate(b, mobile ? 2 : 10))];
    hanging = [];

    const add = (id: string, x: number, y: number, r: number, rest: number, { turns, ...o }: Partial<Burst> & { turns?: boolean } = {}) => {
      const rnd = rng(id), was = old.get(id), s = rnd() * 60;
      hanging.push({
        id, x, y, r, rest, seed: [s, s * 1.7 + 3, s * 0.6 + 11], tone: 'ink',
        drops: was && Math.abs(was.r - r) < 1 ? was.drops : makeDrops(r, rnd),
        climb: Math.min(H * 0.55, 420), sway: (rnd() - 0.5) * 60,
        born: was ? was.born : -1, t: was ? was.t : 0, lit: was ? was.lit : false,
        spin: turns ? was?.spin ?? { turn: UPRIGHT.slice(), axis: axisFor(Math.sin(s * 7) * 0.45), fling: [0, 0, 0], pull: [0, 0, 0] } : undefined, ...o,
      });
    };

    // the opening sky: one large burst in the open ground beside the name, and two or three others at other moments
    const h = rng('hero'), scrub = (at: number, by = 0.34) => ({ from: at, to: at + by, y0: hr.t, y1: hr.t + H * 0.95 });
    if (mobile) {
      const at = 0.33 + h() * 0.05;
      add('hero-0', W * (0.52 + h() * 0.18), hr.t + H * (0.25 + h() * 0.05), Math.min(W * 0.40, H * 0.2), at, { scrub: scrub(at), turns: true });
      add('hero-1', W * (0.10 + h() * 0.10), hr.t + H * (0.13 + h() * 0.03), W * 0.12, 0.60, { scrub: scrub(0.60) });
      add('hero-2', W * (0.90 + h() * 0.06), hr.t + H * (0.44 + h() * 0.04), W * 0.10, 0.21, { scrub: scrub(0.21) });
    } else {
      const R = Math.min(W * 0.165, H * 0.30, 300), at = 0.35 + h() * 0.06;
      const x = clamp(W * (0.62 + h() * 0.10), text.r + R * 1.2 + 40, W - R * 0.6), y = hr.t + H * (0.34 + h() * 0.06);
      add('hero-0', x, y, R, at, { scrub: scrub(at), turns: true });
      add('hero-1', W * (0.90 + h() * 0.05), hr.t + H * (0.15 + h() * 0.08), R * 0.42, 0.205, { scrub: scrub(0.205) });
      add('hero-2', W * (0.36 + h() * 0.09), hr.t + H * (0.15 + h() * 0.05), R * 0.46, 0.60, { scrub: scrub(0.60) });
      add('hero-3', W * (0.455 + h() * 0.04), hr.t + H * (0.66 + h() * 0.03), R * 0.26, 0.27, { scrub: scrub(0.27) });
    }

    chapters.forEach((c, i) => {
      const b = bodies[i], ch = docRect(c), left = c.classList.contains('left'), rnd = rng('ch' + i);
      const [from, to] = STAGES[i % STAGES.length];
      const reveal = { turns: true, trigger: b.t, onIgnite: () => awaken(c), scrub: { from, to, y0: b.t - H * 0.35, y1: b.b - H * 0.45 } };
      if (mobile) { // no open side: the chapter's burst opens in the gap above it
        const r = Math.min(W * 0.30, 118);
        add('ch' + i, W * (i % 2 ? 0.30 : 0.70), ch.t + 2, r, from, { ...reveal, climb: 200 });
        return;
      }
      const x0 = left ? b.r + 26 : 0, x1 = left ? W : b.l - 26, gap = x1 - x0;
      const r = clamp(gap * 0.52, 70, Math.min(H * 0.34, 290));
      const cx = left ? Math.min(x0 + r * 1.0, x1 - r * 0.55) : Math.max(x1 - r * 1.0, x0 + r * 0.55);
      const y0 = b.t + r * 0.75, y1 = Math.max(y0, b.b - r * 0.7);
      add('ch' + i, cx, y0, r, from, { ...reveal, follow: y1 - y0 > 40 ? { y0, y1 } : undefined });
      if (i === 0) return; // the arena already fills the ground before the first chapter
      // and a small one, further along, in the band of sky between chapters
      const gr = 46 + rnd() * 52, gt = clamp(from + 0.16 + rnd() * 0.2, 0.2, 0.72);
      add('gap' + i, W * (0.40 + rnd() * 0.20), ch.t - 6 + rnd() * 30, gr, gt,
          { trigger: ch.t - 40, scrub: { from: gt, to: gt + 0.3, y0: ch.t - H * 0.8, y1: ch.t } });
    });

    // the end: the ground fills with ink, and pale bursts open inside it
    flood = { ...flood, top: foot.t + (mobile ? 10 : 30), bot: docH + 60, seed: rng('flood')() * 40 };
    const f = rng('foot'), mid = (ft.l + ft.r) / 2, moments = [0.36, 0.55, 0.24, 0.68, 0.44, 0.31];
    const spots: [x: number, y: number, r: number][] = mobile
      ? [[0.16, ft.t - 96, 40], [0.88, ft.t - 70, 46], [0.28, ft.b + 150, 66], [0.78, ft.b + 190, 52]]
      : [[0.10, ft.t + 20, 140], [0.27, ft.b + 90, 112], [0.42, ft.b + 160, 74], [0.61, ft.b + 190, 84], [0.76, ft.b + 80, 118], [0.92, ft.t + 30, 134]];
    spots.forEach(([u, y, r0], k) => {
      const r = r0 * (0.9 + f() * 0.24), x = W * u + (f() - 0.5) * 50;
      if (Math.abs(x - mid) < ft.w / 2 + r + 40 && y > ft.b) y = Math.max(y, ft.b + r + 70); // clear of the credit
      add('foot' + k, x, Math.min(y + (f() - 0.5) * 50, docH - r * 0.75), r, moments[k], { tone: 'paper', trigger: foot.t + H * 0.32 });
    });
    dirty = true;
  }

  // ---------- launching ----------
  const CLIMB_MS = 560;
  function launch(b: Burst, now: number, delay = 0) { b.born = now + delay; }
  function ignite(b: Burst) {
    b.lit = true;
    b.onIgnite?.();
    if (!reduce && !b.charge) shed(b.x, b.y, Math.round(b.r * 0.12), b.r * 0.0011);
  }

  function spawn(x: number, y: number, r: number, climb = 0, delay = 0) {
    if (reduce) return null;
    const s = Math.random() * 60;
    const b: Burst = { id: 'live', x, y, r, seed: [s, s * 1.7 + 3, s * 0.6 + 11], tone: inFlood(y) ? 'paper' : 'ink', drops: makeDrops(r, Math.random),
                       climb, sway: (Math.random() - 0.5) * climb * 0.16, born: performance.now() + delay, rest: Infinity, t: 0, lit: false };
    live.push(b); if (live.length > 24) live.shift();
    dirty = true;
    return b;
  }
  const floodEdge = () => flood.bot + (flood.top - flood.bot) * flood.level;
  const inFlood = (y: number) => flood.level > 0.5 && y > flood.top + 60;

  // Moves one burst to `now`. Returns true while it is still changing.
  function step(b: Burst, now: number, dt: number): boolean {
    if (b.born < 0 || now < b.born) return b.born >= 0;
    if (b.charge) return true;
    let moving = false;
    if (b.follow) {
      const goal = clamp(scrollY + H * 0.5, b.follow.y0, b.follow.y1), gap = goal - b.y;
      if (Math.abs(gap) > 0.3) { b.y += gap * (1 - Math.pow(0.90, dt / 16.7)); moving = true; }
    }
    const age = (now - b.born) / 1000, climb = b.climb ? CLIMB_MS / 1000 : 0;
    if (age < climb) return true;
    if (!b.lit) ignite(b);
    let rest = b.rest;
    if (b.scrub) rest = b.scrub.from + (b.scrub.to - b.scrub.from) * clamp((scrollY - b.scrub.y0) / Math.max(1, b.scrub.y1 - b.scrub.y0), 0, 1);
    if (rest === Infinity) { // live: opens fast, then lingers as it comes apart
      const start = -Math.log(1 - b.t / 1.36);
      b.t = 1.36 * (1 - Math.exp(-(start + dt / 1000 * RATE * 0.86)));
      return true;
    }
    const gap = rest - b.t;
    if (Math.abs(gap) < 0.0004) return moving;
    b.t += gap * (1 - Math.exp(-dt / 1000 * RATE / Math.max(0.16, rest) * 1.05)); // slows to a hang as it nears its moment
    return true;
  }

  // ---------- canvases ----------
  let dpr = 1, quality = 1;
  function sizeInk() { gl?.resize(W, H, Math.min(1.5, dpr) * quality); dirty = true; }
  function sizeCanvas() {
    W = innerWidth; H = innerHeight; dpr = Math.min(2, devicePixelRatio || 1);
    for (const c of [el.specks, el.ash]) { c.width = W * dpr; c.height = H * dpr; }
    sizeInk();
  }

  // ---------- drawing ----------
  function drawDrops(b: Burst, sy: number) {
    const t = b.t, R = reachAt(t) * b.r, A = b.drops, x = sp!;
    const sag = Math.pow(Math.max(0, t - 0.42), 2) * b.r * 0.16; // they start to fall
    const m = b.spin?.turn ?? UPRIGHT;                                            // and ride round with the ink
    for (let i = 0; i < A.length; i += DROP) {
      const ends = A[i + 7];
      const life = smooth(0.13, 0.30, t) * (1 - smooth(ends - 0.34, ends, t));
      if (life <= 0.02) continue;
      const X = A[i], Y = A[i + 1], Z = A[i + 2], z = m[6] * X + m[7] * Y + m[8] * Z;
      const k = A[i + 3] * R, px = b.x + (m[0] * X + m[1] * Y + m[2] * Z) * k, py = b.y + (m[3] * X + m[4] * Y + m[5] * Z) * k + sag * (1 + A[i + 5]);
      let s = A[i + 4] * life * (1 + 0.3 * z); // nearer ones are larger
      if (s < 0.22) continue;
      const gap = away(px, py); if (gap < 34) { s *= gap / 34; if (s < 0.3) continue; }
      x.moveTo(px, py - sy);
      x.ellipse(px, py - sy, s * A[i + 5], s * (0.72 + 0.28 * Math.abs(z)), A[i + 6], 0, 6.2832);
    }
  }

  function draw(now = performance.now()) {
    const sy = scrollY; root.classList.toggle('flooded', flood.level > 0.9 && flood.top - sy < 40);
    const x = sp!, list: BurstDraw[] = [], pale: BurstDraw[] = [];
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
    for (const tone of ['ink', 'paper'] as const) {
      if (tone === 'paper' && flood.level <= 0) continue;
      x.fillStyle = tone === 'ink' ? col.inkCss : col.paperCss;
      for (const set of [hanging, live]) for (const b of set) {
        if (b.tone !== tone || b.born < 0 || now < b.born || b.y + b.r * 1.5 + b.climb < sy || b.y - b.r * 1.5 > sy + H) continue;
        x.beginPath();
        if (!b.lit && !b.charge) { // the shell on its way up: one dark splinter
          const u = clamp((now - b.born) / CLIMB_MS, 0, 1), e = 1 - Math.pow(1 - u, 1.7);
          const px = b.x + b.sway * (1 - e), py = b.y + b.climb * (1 - e);
          if (away(px, py) > 6) x.ellipse(px, py - sy, 1.5, 4.6 - 2 * e, -b.sway * 0.004, 0, 6.2832);
        } else {
          (tone === 'ink' ? list : pale).push({ x: b.x, y: b.y - sy, r: b.r, t: b.t, turn: b.spin?.turn ?? UPRIGHT, seed: b.seed, color: tone === 'ink' ? col.ink : col.paper });
          drawDrops(b, sy);
        }
        x.fill();
      }
    }
    const edge = floodEdge() - sy;
    const boxes = keep.filter(k => k.b > sy - 90 && k.t < sy + H + 90).map(k => ({ l: k.l, t: k.t - sy, r: k.r, b: k.b - sy }));
    gl?.draw([...list, ...pale], flood.level > 0 && edge < H + 240 ? { edge, color: col.ink, seed: flood.seed } : null, boxes);
  }

  // ---------- ash: fallout, ink shed by type, and out-of-focus discs ----------
  const ash = Array.from({ length: innerWidth < 820 ? 22 : 46 }, () => ({ x: Math.random(), y: Math.random(), r: 0.5 + Math.random() * 1.3, v: 0.00004 + Math.random() * 0.00016, p: Math.random() * 6.28, a: 0.12 + Math.random() * 0.45 }));
  const lens = Array.from({ length: 5 }, () => ({ x: Math.random(), y: Math.random() * 3, r: 80 + Math.random() * 150, p: Math.random() * 6.28, a: 0.025 + Math.random() * 0.045, z: 0.15 + Math.random() * 0.35 }));
  const puffs: Puff[] = [];
  function shed(x: number, y: number, n: number, speed: number) {
    if (reduce) return;
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = (0.3 + Math.random()) * speed;
      puffs.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 1100 + Math.random() * 1500, r: 0.5 + Math.random() * 1.5 }); }
  }
  function shedFrom(node: Element | null, n: number) { // specks falling off a line of type as it lands
    if (reduce || !node) return;
    const r = node.getBoundingClientRect(), wide = Math.min(r.width, 620);
    for (let i = 0; i < n; i++)
      puffs.push({ x: r.left + Math.random() * wide, y: r.top + scrollY + Math.random() * r.height, vx: (Math.random() - 0.5) * 0.05, vy: (Math.random() - 0.7) * 0.05, life: 0, max: 900 + Math.random() * 1500, r: 0.5 + Math.random() * 1.5 });
  }
  function drawAsh(now: number, dt: number) {
    const x = as!;
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
    for (const b of lens) {
      const px = (b.x + Math.sin(now * 0.00012 + b.p) * 0.04) * W;
      let py = (b.y * H - scrollY * b.z) % (H * 3); if (py < -b.r) py += H * 3;
      if (py - b.r > H) continue;
      const g = x.createRadialGradient(px, py, 0, px, py, b.r);
      g.addColorStop(0, `rgba(${col.rgb},${b.a})`); g.addColorStop(0.7, `rgba(${col.rgb},${b.a * 0.6})`); g.addColorStop(1, `rgba(${col.rgb},0)`);
      x.fillStyle = g; x.beginPath(); x.arc(px, py, b.r, 0, 6.2832); x.fill();
    }
    x.fillStyle = flood.level > 0.5 && flood.top - scrollY < H * 0.3 ? col.paperCss : col.inkCss;
    for (const p of ash) {
      p.y += p.v * dt; if (p.y > 1.02) { p.y = -0.02; p.x = Math.random(); }
      const px = (p.x + Math.sin(now * 0.0004 + p.p) * 0.012) * W, m = away(px, p.y * H + scrollY);
      if (m < 6) continue; // a speck on a letter reads as punctuation, so it parts around the text
      x.globalAlpha = p.a * Math.min(1, m / 40);
      x.beginPath(); x.arc(px, p.y * H, p.r, 0, 6.2832); x.fill();
    }
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i]; p.life += dt;
      if (p.life > p.max) { puffs.splice(i, 1); continue; }
      const drag = Math.pow(0.975, dt / 16.7);
      p.vx *= drag; p.vy = p.vy * drag + 0.00004 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const y = p.y - scrollY; if (y < -10 || y > H + 10) continue;
      x.globalAlpha = 0.9 * (1 - p.life / p.max);
      x.beginPath(); x.arc(p.x, y, p.r, 0, 6.2832); x.fill();
    }
    x.globalAlpha = 1;
  }

  // ---------- reveal ----------
  function awaken(node: HTMLElement) {
    if (!node.classList.contains('dormant')) return;
    node.querySelectorAll<HTMLElement>('.rv').forEach((r, i) => { r.style.setProperty('--d', (i * 0.13) + 's'); r.classList.add('go'); });
    node.classList.remove('dormant');
    later(() => shedFrom(node.querySelector('.credit-name'), 46), 520);
  }

  // ---------- press, hold and drag ----------
  type Drag = { pointerId: number; shell: Burst | null; x: number; y: number; cx: number; cy: number; down: number; moved: number; len: number; next: number };
  let drag: Drag | null = null;

  const fire = (b: Burst) => { b.charge = false; b.lit = true; b.rest = Infinity; dirty = true; shed(b.x, b.y, Math.round(b.r * 0.16), b.r * 0.0012); };
  function startDrag(e: PointerEvent) {
    const x = e.clientX, y = e.clientY + scrollY;
    const shell = spawn(x, y, 60);
    if (shell) { shell.charge = true; shell.lit = true; shell.t = 0; }
    drag = { pointerId: e.pointerId, shell, x, y, cx: e.clientX, cy: e.clientY, down: performance.now(), moved: 0, len: 0, next: 46 };
    root.classList.add('charging');
    try { root.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
  }
  function dragTo(clientX: number, clientY: number) { // a string of small bursts goes off behind the cursor
    const d = drag; if (!d) return;
    const x = clientX, y = clientY + scrollY, dist = Math.hypot(x - d.x, y - d.y);
    d.cx = clientX; d.cy = clientY;
    if (dist < 2) return;
    d.moved += dist;
    if (d.moved > 10 && d.shell) { d.shell.r = Math.max(56, d.shell.r * 0.7); fire(d.shell); d.shell = null; }
    if (dist < 260) for (let s = d.next - d.len; s <= dist; s = d.next - d.len) {
      const px = d.x + (x - d.x) * s / dist, py = d.y + (y - d.y) * s / dist, r = 24 + Math.pow(Math.random(), 1.8) * 58;
      d.next += 26 + r * 0.55;
      if (away(px, py) > 20) spawn(px + (Math.random() - 0.5) * 26, py + (Math.random() - 0.5) * 26, r, 0, 60 + Math.random() * 160);
      shed(px, py, 3, 0.05);
    }
    d.len += dist; d.x = x; d.y = y;
    if (d.next < d.len) d.next = d.len + 40;
  }
  function hold(now: number) { // held still, the shell swells under the cursor
    const s = drag?.shell; if (!drag || !s) return;
    const held = now - drag.down, k = 1 - Math.exp(-held / 1100);
    s.t = CHARGED * Math.min(1, held / 220);
    s.r = Math.min(70 + 230 * k * (mobile ? 0.6 : 1), Math.max(60, away(drag.x, drag.y) * 2.6)); // no larger than the open sky around it
    const shake = k * 1.6; s.x = drag.x + (Math.random() - 0.5) * shake; s.y = drag.y + (Math.random() - 0.5) * shake;
    dirty = true;
  }
  function endDrag(cancelled: boolean) {
    const d = drag; if (!d) return;
    drag = null; root.classList.remove('charging');
    try { root.releasePointerCapture(d.pointerId); } catch { /* already released */ }
    if (d.shell) {
      if (cancelled) { const i = live.indexOf(d.shell); if (i >= 0) live.splice(i, 1); dirty = true; return; }
      if (performance.now() - d.down < 250) d.shell.r = mobile ? 100 : 160; // a quick click
      fire(d.shell);
    } else if (!cancelled && away(d.x, d.y) > 20) spawn(d.x, d.y, 120);
  }

  // ---------- take hold of a turning burst ----------
  let grab: { pointerId: number; id: string; cx: number; cy: number } | null = null;
  const ballAt = (x: number, y: number) => hanging.find(b => b.spin && b.lit && Math.hypot(b.x - x, b.y - y) < reachAt(b.t) * b.r);

  function startGrab(e: PointerEvent, b: Burst) {
    grab = { pointerId: e.pointerId, id: b.id, cx: e.clientX, cy: e.clientY };
    root.classList.add('grabbing');
    try { root.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
  }
  // Turns the burst so the ink under the pointer goes where the pointer goes. Beyond the ball there is no ink to hold,
  // so out there it turns as if held near the edge.
  function grabTo(clientX: number, clientY: number) {
    const b = grab && hanging.find(o => o.id === grab!.id); if (!grab || !b?.spin) return;
    const R = reachAt(b.t) * b.r, dx = clientX - grab.cx, dy = clientY - grab.cy;
    const steps = Math.ceil(Math.hypot(dx, dy) / (R * 0.05)); // small steps, so a quick drag still tracks the ink
    for (let i = 0; i < steps; i++) {
      let x = (grab.cx + dx * (i + 0.5) / steps - b.x) / R, y = (grab.cy + dy * (i + 0.5) / steps + scrollY - b.y) / R;
      const out = Math.hypot(x, y) / 0.8; if (out > 1) { x /= out; y /= out; }
      const z = Math.sqrt(1 - x * x - y * y), u = dx / steps / R, v = dy / steps / R, w = -(x * u + y * v) / z;
      const by: Vec = [y * w - z * v, z * u - x * w, x * v - y * u];
      rotate(b.spin.turn, by);
      for (let k = 0; k < 3; k++) b.spin.pull[k] += by[k];
    }
    grab.cx = clientX; grab.cy = clientY;
    dirty = true;
  }
  function endGrab(cancelled: boolean) {
    const g = grab; if (!g) return;
    grab = null; root.classList.remove('grabbing');
    try { root.releasePointerCapture(g.pointerId); } catch { /* already released */ }
    const w = hanging.find(b => b.id === g.id)?.spin?.fling; if (!w) return;
    const most = cancelled ? 0 : Math.min(1, TURN.fling / Math.max(1e-6, Math.hypot(...w)));
    for (let k = 0; k < 3; k++) w[k] *= most;
  }
  // An open hand over a burst that can be held. Checked as the page moves too, since that carries the bursts past a still mouse.
  let mouse: { x: number; y: number } | null = null;
  function hover() {
    const over = !reduce && !!mouse && !!ballAt(mouse.x, mouse.y + scrollY) && !document.elementFromPoint(mouse.x, mouse.y)?.closest(CLICK_IGNORE);
    root.classList.toggle('grabbable', over);
  }

  const onPointerDown = (e: PointerEvent) => {
    if (reduce || e.button > 0 || drag || grab) return;
    if ((e.target as Element | null)?.closest(CLICK_IGNORE)) return;
    const ball = ballAt(e.clientX, e.clientY + scrollY);
    if (ball) { // by touch too: base.css leaves sideways swipes to us, and the browser cancels ours if it scrolls
      e.preventDefault();
      startGrab(e, ball);
      return;
    }
    if (e.pointerType === 'touch') return; // a finger scrolls the page; taps arrive as clicks below
    e.preventDefault(); // no text selection while holding
    startDrag(e);
  };
  const onClick = (e: MouseEvent) => {
    if (reduce || (e as PointerEvent).pointerType !== 'touch' || (e.target as Element | null)?.closest(CLICK_IGNORE) || ballAt(e.clientX, e.clientY + scrollY)) return;
    spawn(e.clientX, e.clientY + scrollY, mobile ? 100 : 160);
  };
  const onPointerMove = (e: PointerEvent) => {
    mouse = e.pointerType === 'touch' ? null : { x: e.clientX, y: e.clientY };
    if (drag && e.pointerId === drag.pointerId) dragTo(e.clientX, e.clientY);
    else if (grab && e.pointerId === grab.pointerId) grabTo(e.clientX, e.clientY);
    else if (!drag && !grab) hover();
  };
  const onPointerUp = (e: PointerEvent) => {
    if (drag && e.pointerId === drag.pointerId) endDrag(false);
    if (grab && e.pointerId === grab.pointerId) endGrab(false);
  };
  const onPointerCancel = (e: PointerEvent) => {
    if (drag && e.pointerId === drag.pointerId) endDrag(true);
    if (grab && e.pointerId === grab.pointerId) endGrab(true);
  };
  const onScroll = () => { if (drag) dragTo(drag.cx, drag.cy); if (reduce) draw(); };
  const onBlur = () => { endDrag(true); endGrab(true); };
  const onBurstEvent = (e: Event) => { const d = (e as CustomEvent<BurstDetail>).detail; if (d) spawn(d.x, d.y, d.r, 260, d.delay ?? 0); };

  let rt = 0, lastW = innerWidth, lastDocH = root.scrollHeight, rb = 0;
  const onResize = () => {
    clearTimeout(rt);
    rt = later(() => { const w = innerWidth !== lastW; lastW = innerWidth; sizeCanvas(); if (w || !mobile) plan(); if (reduce) settle(); }, 160);
  };
  const resizeObserver = new ResizeObserver(() => { // fonts swap in, a form note appears: fit the new layout
    const h = root.scrollHeight; if (Math.abs(h - lastDocH) < 2) return;
    lastDocH = h; clearTimeout(rb); rb = later(() => { plan(); if (reduce) settle(); }, 120);
  });

  // ---------- the show never quite stops: small shells keep going up in the open sky ----------
  let nextAmbient = 3600;
  function ambient(now: number) {
    if (now - t0 < nextAmbient || document.hidden || drag) return;
    const inHero = scrollY < H * 0.6;
    nextAmbient = now - t0 + (inHero ? 1300 + Math.random() * 1900 : 3200 + Math.random() * 3600);
    if (live.length > 6) return;
    for (let tries = 0; tries < 14; tries++) {
      const r = (mobile ? 26 : 34) + Math.pow(Math.random(), 2) * (mobile ? 44 : 84);
      const x = W * (0.03 + Math.random() * 0.94), y = scrollY + H * (0.1 + Math.random() * (inHero ? 0.5 : 0.75));
      if (away(x, y) < r * 0.8 || Math.abs(y - flood.top) < r + 60) continue;
      if (hanging.some(b => b.lit && Math.hypot(b.x - x, b.y - y) < (b.r + r) * 0.72)) continue;
      spawn(x, y, r, 260 + Math.random() * 200);
      return;
    }
  }

  // ---------- loop ----------
  let lastS = -1, lastT = 0, raf = 0, slow = 0, busy = true;
  let boost = 0, drawnAt = 0; // boost: the turning speed scrolling has added, radians/s
  const t0 = performance.now();
  function frame(now: number) {
    if (!alive) return;
    const raw = lastT ? now - lastT : 16.7, dt = Math.min(64, raw); lastT = now;
    const sy = scrollY, line = sy + H * TRIGGER;

    let order = 0;
    for (const b of hanging) if (b.born < 0 && b.trigger !== undefined && b.trigger < line) {
      const passed = b.y + b.r < sy; // jumped past it: no climb, just open
      if (passed) { b.climb = 0; b.t = b.rest; }
      if (b.tone === 'paper' && flood.level < 0.7) continue;
      launch(b, now, b.tone === 'paper' ? order++ * 170 : 0);
    }
    if (flood.start < 0 && flood.top < sy + H * 0.86) flood.start = now;
    let changing = false;
    if (flood.start >= 0 && flood.level < 1) {
      const p = clamp((now - flood.start) / 1700, 0, 1); flood.level = 1 - Math.pow(1 - p, 2.4); changing = true;
      if (p > 0.55) awaken(footer!);
    }
    for (const b of hanging) if (step(b, now, dt)) changing = true;
    for (let i = live.length - 1; i >= 0; i--) { step(live[i], now, dt); if (live[i].t > GONE) live.splice(i, 1); changing = true; }
    ambient(now); hold(now);

    // the main bursts turn: quick to spin up as the page scrolls down, slower to wind down
    const push = lastS < 0 ? 0 : Math.min(TURN.max, Math.max(0, sy - lastS) / Math.max(1, raw) * 1000 * TURN.perPx);
    boost += (push - boost) * (1 - Math.exp(-dt / (push > boost ? 120 : 700)));
    let turning = false, quick = boost > 0.15;
    for (const b of hanging) {
      const s = b.spin; if (!s || !b.lit) continue;
      const w = s.fling, sec = dt / 1000;
      if (grab?.id === b.id) { // in the hand: the pointer has already turned it, so just note how fast, for when it lets go
        const k = 1 - Math.exp(-dt / 45);
        for (let i = 0; i < 3; i++) w[i] += (s.pull[i] / sec - w[i]) * k;
      } else { // free: its own slow turn, plus whatever is left of the throw
        const left = Math.exp(-sec / TURN.coast), own = TURN.idle + boost;
        for (let i = 0; i < 3; i++) w[i] *= left;
        rotate(s.turn, [(s.axis[0] * own + w[0]) * sec, (s.axis[1] * own + w[1]) * sec, (s.axis[2] * own + w[2]) * sec]);
      }
      s.pull = [0, 0, 0];
      if (b.y + b.r * 1.5 > sy && b.y - b.r * 1.5 < sy + H) { turning = true; if (Math.hypot(...w) > 0.15) quick = true; }
    }

    // at rest the turn is under a pixel a frame, so 30 draws a second is enough and spares the GPU
    if (dirty || changing || sy !== lastS || (turning && (quick || now - drawnAt > 30))) {
      if (mouse && !grab && (changing || sy !== lastS)) hover();
      dirty = false; draw(now); lastS = sy; drawnAt = now;
      el.haze.style.backgroundPosition = `0 ${-sy * 0.1}px`;
      if (arena && sy < H * 1.4) arena.style.transform = `translate3d(0,${(sy * 0.16).toFixed(1)}px,0)`;
      // on a slow GPU, draw the ink at a lower resolution rather than drop frames
      if (busy && raw > 27 && raw < 400) { if (++slow > 24 && quality > 0.45) { quality *= 0.75; slow = 0; sizeInk(); } } else slow = Math.max(0, slow - 1);
      busy = true;
    } else busy = false;
    drawAsh(now, dt);
    raf = requestAnimationFrame(frame);
  }

  // reduced motion: every burst already hanging at its moment, nothing moves
  function settle() {
    for (const b of hanging) { b.born = 0; b.climb = 0; b.lit = true; b.t = b.rest; b.scrub = undefined; if (b.follow) b.y = (b.follow.y0 + b.follow.y1) / 2; }
    flood.level = 1; draw(); drawAsh(0, 0);
  }

  // ---------- start ----------
  readColors(); sizeCanvas(); plan();
  addEventListener('resize', onResize);
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener(BURST_EVENT, onBurstEvent);
  resizeObserver.observe(document.body);
  if (reduce) settle();
  else {
    addEventListener('pointerdown', onPointerDown);
    addEventListener('pointermove', onPointerMove);
    addEventListener('pointerup', onPointerUp);
    addEventListener('pointercancel', onPointerCancel);
    addEventListener('click', onClick);
    addEventListener('blur', onBlur);
    // the opening volley; the name lands as the largest shell goes off
    [150, 1250, 1900, 2450].forEach((ms, i) => later(() => { const b = hanging.find(o => o.id === 'hero-' + i); if (b && b.born < 0) launch(b, performance.now()); }, ms));
    later(() => shedFrom(document.querySelector('.hero .xl'), 80), 1500);
    raf = requestAnimationFrame(frame);
  }
  document.fonts?.ready.then(() => { if (!alive) return; plan(); if (reduce) settle(); });

  return () => {
    alive = false;
    cancelAnimationFrame(raf);
    timers.forEach(id => clearTimeout(id)); timers.clear();
    themeObserver.disconnect(); resizeObserver.disconnect();
    removeEventListener('resize', onResize);
    removeEventListener('scroll', onScroll);
    removeEventListener(BURST_EVENT, onBurstEvent);
    removeEventListener('pointerdown', onPointerDown);
    removeEventListener('pointermove', onPointerMove);
    removeEventListener('pointerup', onPointerUp);
    removeEventListener('pointercancel', onPointerCancel);
    removeEventListener('click', onClick);
    removeEventListener('blur', onBlur);
    root.classList.remove('charging', 'grabbing', 'grabbable', 'flooded');
    gl?.dispose();
  };
}
