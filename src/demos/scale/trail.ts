// Demo 7: the earlier objects stay on the stage (Aditya's round 2 rules, docs/design/gen/scale_trail.py on design-scale; this is that spec in code).
//  1. Every earlier object that stands on the ground is drawn with its own silhouette at the CURRENT scale, so its height on screen is its cited height times s.
//  2. They line up right to left from the current object, nearest first, GAP px apart.
//  3. Under 2 px tall a silhouette is a tick (1.4 px wide, at least 3 px tall): a symbol, enlarged, and the legend says so.
//  4. Other earlier objects: a marker at its altitude on a dotted stem (enlarged symbol), a depth bar below the line (the trench), or, for the Karman line, a dashed line across the frame (no slot).
//  5. The last four earlier objects keep a label above them. In a zoom the fifth label fades out as the next fades in.
//  6. Placement stops when the next slot would end less than EDGE px from the left edge of the drawing area; the rest are counted ("+7 not shown"). A slot may run off the left edge (a wide mountain does): clipped, not shrunk.
//  7. No trail on the trench cut, the United States, the Earth and Moon, or the Moon's distance.
//  8. In a zoom the leaving object slides from the centre to its slot, finishing at 62% of the way, while everything shrinks with the log zoom; the new object fades in at the centre.
// Pure: positions, fades and counts only. draw.ts paints them.
import type { ScaleStep } from "../../core/scale";

/** The short name over the slider's knob, also the label on a trailing object. */
export const SHORT_NAME: Readonly<Record<string, string>> = Object.freeze({
  person: "Person", car: "Car", bus: "Bus", statue: "Statue", tree: "Redwood", eiffel: "Eiffel", burj: "Burj", everest: "Everest", airliner: "Airliner", trench: "Trench",
  concorde: "Concorde", jump: "41 km jump", karman: "K\u00e1rm\u00e1n", iss: "ISS", us: "United States", "earth-moon": "Earth and Moon", "earth-moon-distance": "Moon distance",
});

export const TRAIL_GAP_PX = 12;
export const TRAIL_EDGE_PX = 40;
export const TRAIL_TICK_MIN_PX = 3;
export const TRAIL_SMALL_PX = 2;
export const TRAIL_LABELLED = 4;
/** The slide finishes at this share of the move (rule 8). */
export const TRAIL_SLIDE_DONE = 0.62;
/** A small symbol on the trail is this wide, px (16 on a phone). */
export const TRAIL_MARKER_PX = 24;
export const TRAIL_MARKER_COMPACT_PX = 16;
export const TRAIL_BAR_PX = 4;

export type TrailKind = "up" | "alt" | "line" | "down";

/** The kinds of step that have a trail on their own frame: things that stand or float. */
export const trailOnFrame = (st: ScaleStep): boolean => st.kind === "height" || st.kind === "altitude";
/** The kinds that can be left behind. */
export const leavesTrail = (st: ScaleStep): boolean => st.kind === "height" || st.kind === "altitude" || st.kind === "depth";
/** The altitude steps that have a marker; the other altitude (the Karman line) is a line across the frame. */
const MARKER_STEPS = new Set(["airliner", "concorde", "jump", "iss"]);
const kindOf = (st: ScaleStep): TrailKind => (st.kind === "height" ? "up" : st.kind === "depth" ? "down" : MARKER_STEPS.has(st.id) ? "alt" : "line");

export interface TrailEntry {
  step: ScaleStep;
  index: number;
  kind: TrailKind;
  /** Screen x of the slot's centre (the foot's x); null for a line across the frame. */
  x: number | null;
  /** The slot's width, px. */
  slotPx: number;
  /** The object's own extent at this scale, px. */
  extentPx: number;
  /** Fade of its label, 0 to 1. */
  labelAlpha: number;
  /** A silhouette under 2 px is a tick. */
  tick: boolean;
}

export interface TrailInput {
  steps: readonly ScaleStep[];
  a: number;
  b: number;
  t: number;
  /** px per metre at this frame. */
  s: number;
  cx: number;
  /** Where the drawing area's left edge is; the trail stops EDGE px in from it. */
  areaX0: number;
  compact: boolean;
  /** Half the width the object takes when it is the current one, px (a standing silhouette's half width, a marker's ring, 0 for a depth). */
  frontHalf: (st: ScaleStep, s: number) => number;
  /** Half the object's own drawn width at this scale, px (a standing silhouette). */
  ownHalf: (st: ScaleStep, s: number) => number;
  /** Width of the label's text, px. */
  labelW: (st: ScaleStep) => number;
}

export interface TrailResult {
  entries: TrailEntry[];
  /** How many earlier objects did not fit before the left edge. */
  dropped: number;
  /** Whole-trail fade from the frames either side of p (rule 7). */
  alpha: number;
  /** Where the step being left is drawn (the centre at a whole step). */
  xa: number;
  /** Anything to show or to count (the legend). */
  any: boolean;
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** The earlier steps that can be on the trail, nearest first. */
export const previousOf = (steps: readonly ScaleStep[], front: number): number[] => {
  const out: number[] = [];
  for (let j = front - 1; j >= 0; j--) if (leavesTrail(steps[j]!)) out.push(j);
  return out;
};

/** Label alpha of each earlier step: the nearest four are 1, the fifth fades out as the next arrives; mid-move the leaving object's label fades in with the move. */
export function labelAlphas(steps: readonly ScaleStep[], front: number, t: number): Map<number, number> {
  const out = new Map<number, number>();
  for (const j of previousOf(steps, front)) {
    const age = front - 1 - j + (t - 1);
    out.set(j, clamp(TRAIL_LABELLED - age, 0, 1));
  }
  if (front >= 1 && t < 1 && leavesTrail(steps[front - 1]!)) out.set(front - 1, t);
  return out;
}

interface Slot {
  x: number;
  w: number;
}

function layoutAt(inp: TrailInput, front: number, alphaOf: Map<number, number>): { slots: Map<number, Slot>; dropped: number } {
  const { steps, s, cx, areaX0, compact, frontHalf, ownHalf, labelW } = inp;
  const slots = new Map<number, Slot>();
  let dropped = 0;
  const fs = steps[front]!;
  let edge = cx - (trailOnFrame(fs) ? frontHalf(fs, s) : 0) - TRAIL_GAP_PX;
  for (const j of previousOf(steps, front)) {
    const st = steps[j]!;
    const kind = kindOf(st);
    if (kind === "line") continue;
    const alpha = alphaOf.get(j) ?? 0;
    const base = kind === "up" ? Math.max(2 * ownHalf(st, s), 6) : kind === "alt" ? (compact ? TRAIL_MARKER_COMPACT_PX : TRAIL_MARKER_PX) : TRAIL_BAR_PX;
    const w = alpha > 0 ? Math.max(base, 6 + (labelW(st) - 6) * alpha) : base;
    if (edge < areaX0 + TRAIL_EDGE_PX) {
      dropped++;
      continue;
    }
    slots.set(j, { x: edge - w / 2, w });
    edge -= w + TRAIL_GAP_PX;
  }
  return { slots, dropped };
}

export function trailFor(inp: TrailInput): TrailResult {
  const { steps, a, b, t, s } = inp;
  const moving = t > 1e-9 && b !== a;
  const e = moving ? clamp(t / TRAIL_SLIDE_DONE, 0, 1) : 0;
  const front = moving ? b : a;
  const alphaOf = labelAlphas(steps, front, moving ? t : 1);
  const lb = layoutAt(inp, front, alphaOf);
  const la = moving ? layoutAt(inp, a, labelAlphas(steps, a, 1)) : null;
  const on = (st: ScaleStep): number => (trailOnFrame(st) ? 1 : 0);
  const alpha = moving ? on(steps[a]!) * (1 - t) + on(steps[b]!) * t : on(steps[a]!);
  const entries: TrailEntry[] = [];
  let xa = inp.cx;
  for (const j of previousOf(steps, front)) {
    const st = steps[j]!;
    const kind = kindOf(st);
    const extentPx = st.extentM * s;
    const labelAlpha = alphaOf.get(j) ?? 0;
    if (kind === "line") {
      entries.push({ step: st, index: j, kind, x: null, slotPx: 0, extentPx, labelAlpha, tick: false });
      continue;
    }
    const sb = lb.slots.get(j);
    if (!sb) continue;
    let x = sb.x;
    if (la) {
      const from = j === a ? inp.cx : la.slots.get(j)?.x ?? sb.x;
      x = from + (sb.x - from) * e;
    }
    if (j === a && moving) xa = x;
    entries.push({ step: st, index: j, kind, x, slotPx: sb.w, extentPx, labelAlpha, tick: kind === "up" && extentPx < TRAIL_SMALL_PX });
  }
  return { entries, dropped: lb.dropped, alpha, xa, any: entries.length > 0 || lb.dropped > 0 };
}
