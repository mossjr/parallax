// Demo 7: the earlier objects stay on the stage. As the tour moves on, each object already visited keeps its true size at the current scale and stands to the left of the current one:
// the person shrinks beside the car, then the bus, and so on. Pure: this file turns a frame into positions, fades and label places; draw.ts only paints them.
// Continuity: every position is a function of the same p as the camera. At a whole step the chain is (current object, then the one before it, then the one before that ...) from the
// object's own centre leftwards; part-way to the next step the object being left slides left by (its width + a gap + the next object's width) in proportion to how far the move has gone.
import type { ScaleStep } from "../../core/scale";

/** The short name over the slider's knob, also the label on a trailing object. */
export const SHORT_NAME: Readonly<Record<string, string>> = Object.freeze({
  person: "Person", car: "Car", bus: "Bus", statue: "Statue", tree: "Redwood", eiffel: "Eiffel", burj: "Burj", everest: "Everest", airliner: "Airliner", trench: "Trench",
  concorde: "Concorde", jump: "41 km jump", karman: "K\u00e1rm\u00e1n", iss: "ISS", us: "United States", "earth-moon": "Earth and Moon", "earth-moon-distance": "Moon distance",
});

/** How many of the nearest earlier objects keep a label; the next one fades its label out. */
export const TRAIL_LABELLED = 4;
/** Gap between neighbours, px, and the widest a neighbour is allowed to push the chain (a mountain's flank is overlapped by the small things standing in front of it). */
export const TRAIL_GAP_PX = 14;
export const TRAIL_TICK_GAP_PX = 6;
export const TRAIL_CHAIN_CAP_PX = 60;
/** Below this many pixels tall a standing object is shown as a tick (a silhouette fades into it between TICK_FADE_PX and the next two pixels). */
export const TRAIL_TICK_PX = 2;
export const TRAIL_TICK_FADE_PX = 4;
/** A tick is at least this tall on screen so it can be seen and labelled. */
export const TRAIL_MIN_TICK_PX = 6;

/** The kinds that leave something behind: things that stand, float or are below the line. The span and the two bodies do not. */
export const leavesTrail = (st: ScaleStep): boolean => st.kind === "height" || st.kind === "altitude" || st.kind === "depth";

export interface TrailEntry {
  step: ScaleStep;
  index: number;
  /** Screen x of the object's centre, px. */
  x: number;
  /** Drawn half width, px (a tick is 0). */
  halfPx: number;
  /** The width this object takes in the chain, px. */
  chainHalfPx: number;
  /** The object's own extent at this scale, px (a height, an altitude or a depth). */
  extentPx: number;
  /** Where it stands in the order: 0 is the nearest to the current object. Fractional part-way through a move. */
  rank: number;
  /** Fade of the object (the whole trail fades on the steps that have none), 0 to 1. */
  alpha: number;
  /** Fade of its label, 0 (none) to 1. */
  labelAlpha: number;
  /** 0 = a tick, 1 = a full silhouette. */
  bodyAlpha: number;
}

export interface TrailInput {
  steps: readonly ScaleStep[];
  a: number;
  b: number;
  t: number;
  /** px per metre at this frame. */
  s: number;
  /** Screen x of the current object's foot. */
  cx: number;
  /** The width a step's object takes on the stage when it is the current one, at this scale, px (a standing object's half width; a marker's ring; 0 for a depth or a line). */
  halfOf: (step: ScaleStep, s: number) => number;
}

export interface TrailResult {
  entries: TrailEntry[];
  /** x of the step being left, part-way through a move (equals cx at a whole step). */
  xa: number;
  /** Whole-trail fade from the kinds of the two steps either side of p. */
  alpha: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

export function trailFor(inp: TrailInput): TrailResult {
  const { steps, a, b, t, s, cx, halfOf } = inp;
  const sa = steps[a]!;
  const sb = steps[b]!;
  const e = t > 1e-9 ? clamp(t, 0, 1) : 0;
  const alphaOf = (st: ScaleStep): number => (leavesTrail(st) ? 1 : 0);
  const alpha = alphaOf(sa) * (1 - e) + alphaOf(sb) * e;
  const chainHalf = (half: number): number => Math.min(half, TRAIL_CHAIN_CAP_PX);
  // once left behind, only a standing object keeps a width (a marker, a depth and a line are a dot or a tick)
  const own = (st: ScaleStep): number => (st.kind === "height" ? halfOf(st, s) : 0);
  const mainA = leavesTrail(sa) ? halfOf(sa, s) : 0;
  const ownA = leavesTrail(sa) ? own(sa) : 0;
  const mainB = e > 0 && leavesTrail(sb) ? halfOf(sb, s) : 0;
  const gapFor = (half: number): number => (half >= 8 ? TRAIL_GAP_PX : TRAIL_TICK_GAP_PX);
  // the step being left slides left in proportion to the move; at e = 0 it IS the current object, at cx
  const xa = cx - e * (chainHalf(ownA) + gapFor(chainHalf(ownA)) + chainHalf(mainB));
  const entries: TrailEntry[] = [];
  // the chain starts at the left edge of the step being left: its marker ring at e = 0, its own width at e = 1
  let cursor = xa - chainHalf(mainA + (ownA - mainA) * e);
  // at a whole step the current object (a) is drawn by drawObject; only earlier steps are in the trail. Part-way, a is the nearest member.
  const first = e > 0 ? a : a - 1;
  for (let i = first; i >= 0; i--) {
    const st = steps[i]!;
    if (!leavesTrail(st)) continue;
    const half = own(st);
    const ch = chainHalf(half);
    const x = i === a ? xa : cursor - gapFor(ch) - ch;
    if (i !== a) cursor = x - ch;
    const extentPx = st.extentM * s;
    const rank = a - i - 1 + e;
    const bodyAlpha = st.kind === "height" ? clamp((extentPx - TRAIL_TICK_PX) / (TRAIL_TICK_FADE_PX - TRAIL_TICK_PX), 0, 1) : 0;
    entries.push({
      step: st, index: i, x, halfPx: bodyAlpha > 0 ? half : 0, chainHalfPx: ch, extentPx,
      rank, alpha, labelAlpha: clamp(TRAIL_LABELLED - rank, 0, 1) * alpha, bodyAlpha,
    });
  }
  return { entries, xa, alpha };
}

/* ------------------------------------------------------------------ labels */

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export interface LabelAt {
  entry: TrailEntry;
  text: string;
  /** Baseline-left origin of the text, px. */
  x: number;
  y: number;
  w: number;
  /** A leader from the label down to the object's top, when the label is not right above it. */
  leader: { x: number; y0: number; y1: number } | null;
}

const overlaps = (r: Rect, q: Rect, pad: number): boolean => r.x0 < q.x1 + pad && r.x1 > q.x0 - pad && r.y0 < q.y1 + pad && r.y1 > q.y0 - pad;

/**
 * Greedy label places, nearest object first: right above the object's top where it is tall enough, else in rows stacked above the line with a leader.
 * A label is dropped (not shifted onto something) when no place is free. `measure` gives a text width in px.
 */
export function placeTrailLabels(
  entries: readonly TrailEntry[],
  o: { by: number; footY: (x: number) => number; measure: (s: string) => number; lineH: number; bounds: Rect; obstacles: readonly Rect[]; text: (st: ScaleStep) => string },
): LabelAt[] {
  const placed: Rect[] = [...o.obstacles];
  // standing objects that are big enough to see are obstacles too
  for (const en of entries) {
    // a backdrop (a mountain wider than its slot in the chain) is stood in front of, so it is not an obstacle
    if (en.bodyAlpha > 0.4 && en.step.kind === "height" && en.halfPx <= en.chainHalfPx + 0.5 && en.alpha > 0.3) placed.push({ x0: en.x - en.halfPx, x1: en.x + en.halfPx, y0: o.footY(en.x) - en.extentPx, y1: o.footY(en.x) });
  }
  const out: LabelAt[] = [];
  const ordered = [...entries].filter((en) => en.labelAlpha > 0.05).sort((p, q) => p.rank - q.rank);
  for (const en of ordered) {
    const text = o.text(en.step);
    const w = o.measure(text);
    const foot = o.footY(en.x);
    const top = en.step.kind === "depth" ? foot : foot - Math.max(en.extentPx, TRAIL_MIN_TICK_PX);
    // an object whose top is off the picture (Everest, once the line is near the top for the trench) is not named
    if (en.step.kind !== "depth" && top < o.bounds.y0 + o.lineH) continue;
    const cands: { y: number; leader: boolean }[] = [];
    if (en.step.kind !== "depth" && foot - top >= 22) cands.push({ y: top - 6, leader: false });
    for (let k = 0; k < 5; k++) cands.push({ y: foot - 14 - k * (o.lineH + 4), leader: true });
    for (const c of cands) {
      const r: Rect = { x0: en.x - w / 2, x1: en.x + w / 2, y0: c.y - o.lineH + 3, y1: c.y + 3 };
      if (r.x0 < o.bounds.x0 || r.x1 > o.bounds.x1 || r.y0 < o.bounds.y0 || r.y1 > o.bounds.y1) continue;
      if (placed.some((q) => overlaps(r, q, 3))) continue;
      placed.push(r);
      out.push({ entry: en, text, x: r.x0, y: c.y, w, leader: c.leader ? { x: en.x, y0: c.y + 4, y1: en.step.kind === "depth" ? foot : top } : null });
      break;
    }
  }
  return out;
}
