// Builds huddle.json from BRIEF.md. Run: node anim/huddle.ts
// Every property is a function of time (seconds), sampled at 30 fps into keyframes.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import {
  ANIMATION_DOCUMENT_VERSION, assertValidAnimationDocument, base, constant, fill, hex,
  keyed, marker, parseSvgPath, stroke, withComputedRevision,
} from "@clayzo/animation/authoring";

const FPS = 30, TPF = 8, FRAMES = 360, S = 1.25;
const root = new URL("..", import.meta.url);

// ---------- text measuring ----------
const CanvasKit = await createRequire(import.meta.url)("canvaskit-wasm/bin/canvaskit.js")();
const FONTS: Record<string, string> = { inter: "Inter.ttf", mono: "JetBrainsMono.ttf", school: "Schoolbell-Regular.ttf" };
const faces: any = {};
for (const [id, file] of Object.entries(FONTS)) {
  const buf = readFileSync(new URL(`fonts/${file}`, root));
  faces[id] = CanvasKit.Typeface.MakeFreeTypeFaceFromData(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
}
function width(str: string, font: string, size: number): number {
  const f = new CanvasKit.Font(faces[font], 1000);
  return (([...f.getGlyphWidths(f.getGlyphIDs(str))].reduce((a: number, b: any) => a + b, 0) as number) * size) / 1000;
}

// ---------- maths ----------
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const prog = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const smooth = (p: number) => p * p * (3 - 2 * p);
const out = (p: number) => 1 - (1 - p) ** 3;
const ramp = (t: number, a: number, b: number) => smooth(prog(t, a, b));
const window_ = (t: number, a: number, b: number, edge = 0.2) => ramp(t, a, a + edge) * (1 - ramp(t, b - edge, b));
const arch = (t: number, a: number, b: number) => (t > a && t < b ? Math.sin(Math.PI * prog(t, a, b)) : 0);
/** Damped spring 0 -> 1 (stiffness 420, damping 28, mass 1). */
const spring = (s: number) => {
  if (s <= 0) return 0;
  const w = Math.sqrt(420), z = 28 / (2 * w), wd = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * s) * (Math.cos(wd * s) + ((z * w) / wd) * Math.sin(wd * s));
};

// ---------- node helpers ----------
type Num = number | ((t: number) => number);
const nodes: Record<string, any> = {};
let uid = 0;
const id = (p: string) => `${p}.${uid++}`;
const at = (v: Num, t: number) => (typeof v === "function" ? v(t) : v);
const round = (v: any): any =>
  typeof v === "number" ? Math.round(v * 1000) / 1000
  : Array.isArray(v) ? v.map(round)
  : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, round(x)]))
  : v;

function track(key: string, fn: (t: number) => any, hold = false): any {
  const vals = Array.from({ length: FRAMES }, (_, i) => round(fn(i / FPS)));
  const s = vals.map((v) => JSON.stringify(v));
  if (s.every((v) => v === s[0])) return constant(vals[0]);
  const keys: any[] = [];
  for (let i = 0; i < FRAMES; i++) {
    const changed = hold ? i === 0 || s[i] !== s[i - 1] : i === 0 || i === FRAMES - 1 || s[i] !== s[i - 1] || s[i] !== s[i + 1];
    if (changed) keys.push([i * TPF, vals[i], hold ? "hold" : "linear"]);
  }
  return keyed(key, keys);
}

type T = { x?: Num; y?: Num; sx?: Num; sy?: Num; rot?: Num; op?: Num; ax?: number; ay?: number };
function add(type: string, props: any, tf: T = {}): string {
  const n = id(type);
  const b: any = base(n, { outTick: FRAMES * TPF });
  b.transform.position = track(`${n}.p`, (t) => ({ x: at(tf.x ?? 0, t), y: at(tf.y ?? 0, t), z: 0 }));
  b.transform.scale = track(`${n}.s`, (t) => ({ x: at(tf.sx ?? 1, t), y: at(tf.sy ?? tf.sx ?? 1, t), z: 1 }));
  b.transform.rotation = track(`${n}.r`, (t) => ({ x: 0, y: 0, z: at(tf.rot ?? 0, t) }));
  b.transform.anchor = constant({ x: tf.ax ?? 0, y: tf.ay ?? 0, z: 0 });
  if (tf.op !== undefined) b.opacity = track(`${n}.o`, (t) => clamp(at(tf.op!, t)));
  nodes[n] = { ...b, type, ...props };
  return n;
}
const group = (children: string[], tf: T = {}, isolation = false) => add("group", { children, isolation }, tf);
const solid = (c: string, a = 1) => ({ fill: fill(hex(c), a) });
const rect = (x: number, y: number, w: number, h: number, r: number, c: string, a = 1, tf: T = {}) =>
  add("rect", { size: constant({ width: w, height: h }), cornerRadius: constant(r), style: solid(c, a) },
    { x: x + w / 2, y: y + h / 2, ...tf });
const bordered = (x: number, y: number, w: number, h: number, r: number, bg: string, line = "#e5e7eb") =>
  [rect(x, y, w, h, r, line), rect(x + 1, y + 1, w - 2, h - 2, Math.max(0, r - 1), bg)];
const oval = (cx: Num, cy: Num, w: number, h: number, c: string, tf: T = {}) =>
  add("ellipse", { size: constant({ width: w, height: h }), style: solid(c) }, { x: cx, y: cy, ...tf });
const svg = (d: string, style: any, tf: T = {}) => add("path", { path: constant(parseSvgPath(d).path), style }, tf);
const line = (d: string, c: string, w: number, tf: T = {}) => svg(d, { stroke: stroke(hex(c), w) }, tf);

type TextOpts = { weight?: number; color?: string; lh?: number };
const run = (str: string, font: string, size: number, o: TextOpts) => [{
  text: str, fontAssetId: font, fontSize: size, fontWeight: o.weight ?? 400,
  letterSpacing: 0, lineHeight: o.lh ?? size * 1.3, color: hex(o.color ?? "#1a1a1a"),
}];
/** y is the baseline. `str` may be a function of time (typing / streaming). */
function text(str: string | ((t: number) => string), x: number, y: number, font: string, size: number, o: TextOpts = {}, tf: T = {}) {
  const lh = o.lh ?? size * 1.3;
  const runs = typeof str === "string" ? constant(run(str, font, size, o))
    : track(id("runs"), (t) => run(str(t), font, size, o), true);
  return add("text", { runs, box: { width: 900, height: lh * 1.4 }, wrap: "none", align: "left", verticalAlign: "top" },
    { x, y: y - lh, ...tf });
}

// ---------- people ----------
const PEOPLE = [
  { name: "Curious Otter", color: "#FF6B9A", shape: "flower", eyes: "sleepy", look: [-1, 0], t0: 0.15, mid: 402, blink: [3, 0.7] },
  { name: "Sunny Fox", color: "#3B82F6", shape: "square", eyes: "tall", look: [0, -1], t0: 0.55, mid: 512, blink: [4, 2.1] },
  { name: "Calm Panda", color: "#22C55E", shape: "bean", eyes: "round", look: [-1, 0], t0: 0.95, mid: 622, blink: [6, 4.4] },
];
const SENDER = 2;
const TURNS = [[2.0, 4.1], [4.1, 5.6], [5.6, 6.7]];
const GLANCES = [[3.25, 3.65, 1], [4.95, 5.3, 2], [6.4, 6.75, 0]];
const PROMPT = ["Plan a one-day offsite for our team of six.", "Keep it under $500 and walkable.", "Add a rainy-day backup."];
const ANSWER = [
  "Here's a simple plan:", "",
  "10:00  Coffee and planning at a café", "12:00  Lunch at a nearby food hall",
  "14:00  Park walk and team game", "16:00  Wrap up over ice cream", "",
  "About $420 in total. If it rains, swap the park for a board game café.",
];
const typist = (t: number) => TURNS.findIndex(([a, b]) => t >= a && t < b);

// ---------- composer geometry ----------
const BOTTOM = 560, LH = 19.6, TEXT_X = 167, CW = width("m", "mono", 14);
const lineCount = (t: number) =>
  t < 7.3 ? 1 + ramp(t, 4.1, 4.35) + ramp(t, 5.6, 5.85) : 3 - 2 * ramp(t, 7.3, 7.7);
const boxH = (t: number) => Math.max(40, lineCount(t) * LH + 14) + 20;
const boxTop = (t: number) => BOTTOM - boxH(t);
const baseline = (t: number, l: number) => boxTop(t) + 17 + 14.5 + l * LH;

// typed characters per line
const typed = (t: number, i: number) => {
  const [a, b] = TURNS[i];
  return Math.floor(PROMPT[i].length * prog(t, a + 0.15, b - 0.1));
};

// caret position in columns / line
function caret(t: number, i: number): { col: number; line: number } {
  const park = [0, 55, 66][i];
  const drift = i === 0 ? 0 : 1 * Math.sin((2 * Math.PI * t) / 3 + i * 2);
  const [a, b] = TURNS[i];
  let col: number, l: number;
  if (t < a) {
    col = i === 0 ? 0 : park + drift; l = 0;
  } else { col = typed(t, i); l = i; }
  const sent = ramp(t, 7.3, 7.65);
  return { col: lerp(col, i * 14, sent), line: lerp(l, 0, sent) };
}
const caretXY = (t: number, i: number) => {
  const c = caret(t, i);
  return { x: TEXT_X + c.col * CW, y: baseline(t, c.line) };
};

// ---------- answer tokens ----------
const tokens: { line: number; end: number; t: number; x: number; y: number }[] = [];
ANSWER.forEach((s, l) => {
  for (const m of s.matchAll(/\S+\s*/g)) {
    const end = m.index! + m[0].length;
    tokens.push({ line: l, end, t: 0, x: 152 + width(s.slice(0, end), "inter", 15.2), y: 184 + 17 + l * 23.56 });
  }
});
// uneven bursts of 2–4 tokens between 8.3 and 10.8
const bursts: number[] = [];
{
  const sizes = [2, 4, 3, 2, 4, 3];
  let i = 0, b = 0;
  const groups: number[] = [];
  while (i < tokens.length) { groups.push(Math.min(sizes[b % 6], tokens.length - i)); i += sizes[b++ % 6]; }
  const step = 1.45 / groups.length;
  i = 0;
  groups.forEach((n, g) => {
    const start = 8.3 + g * step;
    bursts.push(start);
    for (let k = 0; k < n; k++) tokens[i++].t = start + k * 0.035;
  });
}
const shown = (t: number, l: number) => {
  let end = 0;
  for (const k of tokens) if (k.line === l && k.t <= t) end = k.end;
  return ANSWER[l].slice(0, end);
};
const newest = (t: number) => [...tokens].reverse().find((k) => k.t <= t);
const streamBob = (t: number) => {
  if (t < 8.3 || t > 9.95) return 0;
  const b = [...bursts].reverse().find((v) => v <= t);
  return b === undefined ? 0 : arch(t, b, b + 1.45 / bursts.length);
};

// ---------- avatar motion ----------
type Pose = { x: number; y: number; size: number; sx: number; sy: number; rot: number };
const END = 10.1;
const SPOTS = [{ x: 318, y: 372, sway: 18 }, { x: 512, y: 222, sway: 0 }, { x: 706, y: 372, sway: -18 }];
const grow = (t: number) => ramp(t, 2.0, 2.3) * (1 - ramp(t, 10.8, 11.2));
function dest(t: number, i: number, where: "row" | "stack") {
  if (where === "stack") return { x: 958 + i * 18, y: 40.5, size: 28 };
  const g = grow(t);
  let big = 54;
  TURNS.forEach(([a, b], k) => { if (k === i) big += 10 * window_(t, a, b, 0.25); });
  if (i === SENDER) big += 10 * window_(t, 6.7, 8.1, 0.25);
  return { x: lerp(167 + i * 14, 188 + i * 72, g), y: boxTop(t) - 9, size: lerp(22, big, g) };
}
function pose(t: number, i: number, where: "row" | "stack"): Pose {
  const p = PEOPLE[i], s = t - p.t0, d = dest(t, i, where);
  const small = where === "stack";
  let x = d.x, y = d.y, size = d.size, sx = 1, sy = 1, rot = 0;
  if (s < 0) return { x: p.mid, y: 330, size: 0, sx: 1, sy: 1, rot: 0 };
  if (s < 1.0) {
    // pop (0–0.25), hop (0.25–0.6), land (0.6–0.7), arc to slot (0.65–1.0)
    const popped = 96 * out(prog(s, 0, 0.14));
    sx = 1 + 0.28 * arch(s, 0.05, 0.25) - 0.16 * arch(s, 0.28, 0.45) + 0.24 * arch(s, 0.56, 0.72);
    sy = 2 - sx;
    const a = smooth(prog(s, 0.66, 1.0));
    x = lerp(p.mid, d.x, a);
    y = lerp(330, d.y, a) - 46 * arch(s, 0.26, 0.6) - 70 * Math.sin(Math.PI * a) * (small ? 0.3 : 1);
    size = lerp(popped, d.size, a);
    return { x, y, size, sx, sy, rot };
  }
  const settle = ramp(t, p.t0 + 1, p.t0 + 1.2) * (small ? 1 : 1 - window_(t, 8.1, 10.2, 0.3));
  const phase = i / 3;
  const bob = (1 - Math.cos(2 * Math.PI * (t / 2.4 + phase) )) / 2;
  y -= settle * bob * 2.5 * (size / 64);
  rot += settle * 2 * Math.sin(2 * Math.PI * (t / 2.4 + phase));
  if (!small) {
    TURNS.forEach(([a, b], k) => {
      if (k === i) {
        // bounce at the start of their line
        y -= 16 * arch(t, a + 0.02, a + 0.34);
        const q = 0.16 * arch(t, a + 0.32, a + 0.48) - 0.1 * arch(t, a + 0.05, a + 0.25);
        sx += q; sy -= q;
      } else rot += Math.sign(k - i) * 4 * window_(t, a, b, 0.25);
    });
    if (i === SENDER) {
      const q = 0.28 * arch(t, 7.0, 7.37);
      sx += q; sy -= q;
    }
    y -= 26 * arch(t, 7.4, 7.95) + 3.5 * streamBob(t);
    const q = 0.14 * arch(t, 7.93, 8.1);
    sx += q; sy -= q;
  } else {
    y -= 4 * arch(t, 7.4, 7.95);
  }
  if (!small && t > END) {
    const spot = SPOTS[i], a = smooth(prog(t, END + i * 0.07, END + 0.45 + i * 0.07));
    const u = t - (END + 0.45 + i * 0.07); // time since landing
    const beat = u > 0 ? (u / 0.5) % 1 : 0;
    const air = u > 0 ? Math.sin(Math.PI * beat) : 0;
    const hit = u > 0 ? Math.max(0, 1 - Math.min(beat, 1 - beat) / 0.16) : 0;
    x = lerp(x, spot.x, a) + (u > 0 ? spot.sway * Math.sin((Math.PI * u) / 0.5) : 0);
    y = lerp(y, spot.y, a) - 90 * Math.sin(Math.PI * a) - 46 * air;
    size = lerp(size, 88, a);
    sx = 1 + 0.22 * hit - 0.07 * air; sy = 2 - sx;
    rot = spot.sway === 0 ? 7 * Math.sin((Math.PI * u) / 0.5) * a : (spot.sway > 0 ? 8 : -8) * air;
  }
  return { x, y, size, sx, sy, rot };
}

// ---------- gaze ----------
const happy = (t: number) => Math.max(window_(t, 7.32, 8.1, 0.14), ramp(t, 10.95, 11.1));
function target(t: number, i: number): { x: number; y: number } | null {
  const face = (k: number) => { const d = dest(t, k, "row"); return { x: d.x, y: d.y - d.size / 2 }; };
  const g = GLANCES.find(([a, b]) => t >= a && t < b);
  if (g) return face(i === g[2] ? (i + 1) % 3 : (g[2] as number));
  const k = typist(t);
  if (k >= 0) return caretXY(t, k);
  if (t >= 6.7 && t < 7.34) return i === SENDER ? { x: 842, y: 529 } : face(SENDER);
  if (t >= 8.0 && t < 8.3) return { x: 160, y: 196 };
  if (t >= 10.2) return { x: 512, y: 300 };
  if (t >= 8.3 && t < 9.95) return newest(t) ?? { x: 160, y: 196 };
  return null;
}
/** Pupil offset per frame in icon units, eased so eyes glide rather than jump. */
const gaze = PEOPLE.map((p, i) => {
  let cur = [p.look[0] * 2.2, p.look[1] * 2.2];
  return Array.from({ length: FRAMES }, (_, f) => {
    const t = f / FPS, to = target(t, i);
    let want = [p.look[0] * 2.2, p.look[1] * 2.2];
    if (to) {
      const d = dest(t, i, "row"), dx = to.x - d.x, dy = to.y - (d.y - d.size / 2), m = Math.hypot(dx, dy) || 1;
      want = [(dx / m) * 3.4, (dy / m) * 3.4];
    }
    cur = [lerp(cur[0], want[0], 0.45), lerp(cur[1], want[1], 0.45)];
    return cur;
  });
});
const look = (t: number, i: number, axis: 0 | 1) => gaze[i][Math.round(t * FPS)][axis];
const widen = (t: number, i: number) =>
  Math.max(0, ...TURNS.map(([a, b], k) => (k === i ? 0 : window_(t, a, b, 0.2))));
const blink = (t: number, i: number) => {
  const [period, offset] = PEOPLE[i].blink;
  const u = (((t - offset) % period) + period) % period;
  return u < 0.17 ? 1 - 0.92 * Math.sin((Math.PI * u) / 0.17) : 1;
};

function avatar(i: number, where: "row" | "stack" | "msg", msg?: { x: number; y: number; size: number }) {
  const p = PEOPLE[i];
  const P = (t: number): Pose => (where === "msg" ? { ...msg!, sx: 1, sy: 1, rot: 0 } : pose(t, i, where));
  const body: string[] = [];
  const c = solid(p.color);
  if (p.shape === "flower") {
    for (const [x, y] of [[32, 18], [46, 26], [46, 42], [32, 50], [18, 42], [18, 26]]) body.push(oval(x, y, 20, 20, p.color));
    body.push(oval(32, 34, 24, 24, p.color));
  } else if (p.shape === "square") body.push(rect(10, 10, 44, 44, 14, p.color));
  else body.push(svg("M20 14c10-8 28-6 32 8 4 14-4 28-16 34-12 6-26 0-30-12-4-12 4-24 14-30z", c));

  const live = where !== "msg";
  const dx = (t: number) => (live ? look(t, i, 0) : p.look[0] * 2.2);
  const dy = (t: number) => (live ? look(t, i, 1) : p.look[1] * 2.2);
  const wide = (t: number) => (where === "row" ? widen(t, i) : 0);
  const eyes: string[] = [];
  for (const ex of [24, 40]) {
    if (p.eyes === "sleepy") {
      eyes.push(line(ex === 24 ? "M16 30c2-6 10-6 14 0" : "M34 30c2-6 10-6 14 0", "#111111", 2.5,
        { y: (t) => -3.5 * wide(t) }));
      eyes.push(oval((t) => ex - (ex === 24 ? 1 : -1) + dx(t), (t) => 32.6 + Math.max(dy(t), -1) * 0.6, 4.4, 4.4, "#111111",
        { sx: (t) => 1 + 0.4 * wide(t) }));
    } else {
      const [w, h, r] = p.eyes === "tall" ? [11, 18, 2.8] : [15, 15, 3.2];
      eyes.push(oval(ex, 30, w, h, "#ffffff", { sx: (t) => 1 + 0.16 * wide(t) }));
      eyes.push(oval((t) => ex + dx(t) * (p.eyes === "tall" ? 0.75 : 1), (t) => 30 + dy(t), r * 2, r * 2, "#111111"));
    }
  }
  const open = group(eyes, {
    y: 30, ay: 30, x: 0,
    sy: (t) => (live ? blink(t, i) : 1),
    op: (t) => (where === "row" ? 1 - happy(t) : 1),
  }, true);
  const arcs = group(
    [line("M17 32c2-9 12-9 14 0", "#111111", 3.4), line("M33 32c2-9 12-9 14 0", "#111111", 3.4)],
    { op: (t) => (where === "row" ? happy(t) : 0) }, true);

  const ring = oval(32, 32, 70, 70, "#ffffff", { op: (t) => (where === "stack" ? ramp(t, p.t0 + 0.9, p.t0 + 1) : 0) });
  return group([ring, ...body, open, arcs], {
    x: (t) => P(t).x, y: (t) => P(t).y, ax: 32, ay: 56,
    sx: (t) => (P(t).size / 64) * P(t).sx, sy: (t) => (P(t).size / 64) * P(t).sy,
    rot: (t) => P(t).rot,
  });
}

// ---------- top bar ----------
const ui: string[] = [];
ui.push(text("Huddle", 16, 37, "school", 28));
ui.push(rect(0, 55, 1024, 1, 0, "#e5e7eb"));
const title = "Team offsite", tw = width(title, "inter", 15.2) * 1.02, nameW = tw + 6 + 13 + 14.4;
const nx = 512 - nameW / 2;
ui.push(rect(nx, 14, nameW, 28, 8, "#f3f4f6"));
ui.push(text(title, nx + 7.2, 33.5, "inter", 15.2, { weight: 500 }));
ui.push(line("M0 11l1-3.5 7.5-7.5 2.5 2.5-7.5 7.5zM7 1.5l2.5 2.5", "#6b7280", 1.2, { x: nx + 7.2 + tw + 7, y: 22.5 }));
const invW = width("Invite", "inter", 12.8) + 22, invX = 944 - 10 - invW;
ui.push(...bordered(invX, 15, invW, 26, 13, "#ffffff"));
ui.push(text("Invite", invX + 11, 32.5, "inter", 12.8, { weight: 500 }));
const dotX = invX - 12;
ui.push(oval(dotX, 28, 8, 8, "#22c55e"));
const modeW = width("Shared key", "inter", 11.2) + 42, modeX = dotX - 12 - modeW;
ui.push(...bordered(modeX, 17, modeW, 22, 11, "#ffffff"));
["#06B6D4", "#FF6B9A", "#FF8A3D"].forEach((c, k) => ui.push(oval(modeX + 13 + k * 6, 28, 10, 10, c)));
ui.push(text("Shared key", modeX + 33, 32, "inter", 11.2, { weight: 500, color: "#6b7280" }));

// ---------- chat ----------
const bw = Math.max(...PROMPT.map((l) => width(l, "inter", 15.2))) + 30;
const bx = 842 - bw;
const rise = (t: number) => 340 * (1 - spring(t - 7.3));
const msgKids = [
  rect(bx, 76, bw, 88, 18, "#f3f4f6"),
  ...PROMPT.map((l, k) => text(l, bx + 15, 76 + 27 + k * 22, "inter", 15.2)),
  avatar(SENDER, "msg", { x: 861, y: 162, size: 22 }),
];
ui.push(group(msgKids, { y: rise, op: (t) => ramp(t, 7.28, 7.42) }, true));
ui.push(text("…", 152, 201, "inter", 15.2, { color: "#6b7280" }, { op: (t) => (t >= 8.0 && t < 8.3 ? 1 : 0) }));
ANSWER.forEach((s, l) => {
  if (!s) return;
  const split = /^\d\d:\d\d  /.test(s) ? 7 : 0, y = 184 + 17 + l * 23.56;
  if (split) ui.push(text((t) => shown(t, l).slice(0, 5), 152, y, "inter", 15.2));
  ui.push(text((t) => shown(t, l).slice(split), 152 + width(s.slice(0, split), "inter", 15.2), y, "inter", 15.2));
});
const chips: string[] = [];
let cx = 152;
for (const s of ["first 0.6s", "total 2.8s"]) {
  const w = width(s, "inter", 11.5) + 16;
  chips.push(...bordered(cx, 378, w, 20, 10, "#f9fafb"), text(s, cx + 8, 392, "inter", 11.5, { color: "#6b7280" }));
  cx += w + 6;
}
ui.push(group(chips, { op: (t) => ramp(t, 9.8, 10.0) }, true));

// ---------- composer ----------
const dyn = (x: number, w: number, top: (t: number) => number, h: (t: number) => number, r: number, c: string, a = 1) =>
  add("rect", {
    size: track(id("size"), (t) => ({ width: w, height: h(t) })), cornerRadius: constant(r), style: solid(c, a),
  }, { x: x + w / 2, y: (t) => top(t) + h(t) / 2 });
ui.push(dyn(146, 732, (t) => boxTop(t) + 2, (t) => boxH(t) + 14, 30, "#0f172a", 0.018));
ui.push(dyn(150, 724, (t) => boxTop(t) + 4, (t) => boxH(t) + 6, 27, "#0f172a", 0.032));
ui.push(dyn(152, 720, boxTop, boxH, 24, "#e5e7eb"));
ui.push(dyn(153, 718, (t) => boxTop(t) + 1, (t) => boxH(t) - 2, 23, "#ffffff"));
PROMPT.forEach((s, l) => {
  ui.push(group(
    [text((t) => (t < 7.3 ? s.slice(0, typed(t, l)) : ""), 0, 0, "mono", 14)],
    { x: TEXT_X, y: (t) => baseline(t, l) },
  ));
});
const press = (t: number) => 1 - 0.14 * arch(t, 7.1, 7.32);
ui.push(group(
  [oval(0, 0, 40, 40, "#2563eb"), line("M-5.25 0h9M-0.75 -4.5l4.5 4.5-4.5 4.5", "#ffffff", 1.65)],
  { x: 842, y: 529.5, sx: press, op: (t) => (t >= 2.15 && t < 7.3 ? 1 : 0.45) }, true));

// ---------- carets ----------
PEOPLE.forEach((p, i) => {
  const lw = width(p.name, "mono", 10.4) * 1.02 + 12;
  ui.push(group([
    rect(-1, -14, 2, 18, 1, p.color),
    oval(0, -14, 6, 6, p.color),
    rect(5, -13, lw, 16, 4, p.color),
    text(p.name, 11, -1.3, "mono", 10.4, { weight: 600, color: "#111827" }),
  ], {
    x: (t) => caretXY(t, i).x, y: (t) => caretXY(t, i).y,
    op: (t) => ramp(t, p.t0 + 0.95, p.t0 + 1.1),
  }, true));
});

// ---------- avatars (on top, so joins fly over the UI) ----------
const people: string[] = [];
for (let i = 0; i < 3; i++) people.push(avatar(i, "stack"));
for (let i = 0; i < 3; i++) people.push(avatar(i, "row"));

// ---------- scene ----------
const clear = (t: number) => ramp(t, 10.0, 10.35);
const gone = (t: number) => out(prog(t, 11.6, 11.93));
const chrome = group(ui, {
  y: (t) => 14 * (1 - out(prog(t, 0, 0.6))) + 10 * clear(t),
  op: (t) => ramp(t, 0, 0.5) * (1 - clear(t)),
}, true);
const bigW = width("Huddle", "school", 120);
const logo = group([text("Huddle", -bigW / 2, 36, "school", 120)], {
  x: 512, y: 300,
  sx: (t) => 0.6 + 0.4 * spring(t - END - 0.1) + 0.05 * gone(t),
  op: (t) => ramp(t, END + 0.1, END + 0.35) * (1 - gone(t)),
}, true);
const stack = group(people.slice(0, 3), { op: (t) => 1 - clear(t) }, true);
const cast = group(people.slice(3), { op: (t) => 1 - gone(t) }, true);
const scene = group([chrome, logo, stack, cast], { sx: S });
const bg = rect(0, 0, 1280, 720, 0, "#ffffff");

const doc = withComputedRevision({
  version: ANIMATION_DOCUMENT_VERSION, id: "huddle-loop", name: "Huddle chat loop",
  canvas: { width: 1280, height: 720, pixelAspectRatio: 1, backgroundColor: hex("#ffffff") },
  timing: { ticksPerSecond: 240, frameRate: { numerator: FPS, denominator: 1 }, durationTicks: FRAMES * TPF, displayStartTick: 0 },
  assets: Object.fromEntries(Object.entries(FONTS).map(([k, f]) => [k,
    { id: k, type: "font", uri: `fonts/${f}`, family: k === "inter" ? "Inter" : k === "mono" ? "JetBrains Mono" : "Schoolbell", style: "normal", weight: 400 }])),
  rootCompositionId: "main", components: {},
  compositions: { main: { id: "main", name: "Main", width: 1280, height: 720, durationTicks: FRAMES * TPF, nodes, rootNodeIds: [bg, scene] } },
  markers: [["join", 0.3], ["type", 2.5], ["send", 7.2], ["stream", 9.5], ["stats", 9.9], ["end", 11.2]].map(([n, s]) => marker(n as string, Math.round((s as number) * FPS) * TPF)),
  design: { tokens: { looping: true } },
  capabilities: { required: [], optional: [], unsupportedPolicy: "warn" },
} as any);
assertValidAnimationDocument(doc);
writeFileSync(new URL("huddle.json", root), JSON.stringify(doc));
console.log(`huddle.json: ${Object.keys(nodes).length} nodes, ${tokens.length} tokens`);
