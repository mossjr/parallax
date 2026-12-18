// Demo 7, "A sense of scale": where the picture sits and how it moves. Pure (no DOM, no three.js), so a test can call it and compare numbers (ARCHITECTURE 6.9.1).
// The whole picture is a function of one real number p (0 to N - 1): a slider drag sets it; Previous, Next and the tour animate it. Between whole numbers the frame's scale is a
// log zoom (equal ratios take equal time) and the foot of the object moves in a straight line on the screen, so it is on the screen at every p if it is at both ends.
// Every figure comes from core/scale.ts; this file only turns a frame (metres) into pixels.
import { EARTH_CLAIM_RADIUS_M, MOON_DIAMETER_M, SCALE_LAYOUTS, frameFor, tourSteps, type ScaleLayout, type ScaleStep } from "../../core/scale";
import { CLAIMS } from "../../core/sources";

export type LayoutId = ScaleLayout["id"];

/** Whether the optional last step (the Moon at its true distance) is in the tour. Arjun's decision (D55); true while it is undecided, as Aditya's design shows 17 marks. */
export const INCLUDE_OPTIONAL_STEP = true;
export const TOUR_STEPS: readonly ScaleStep[] = tourSteps(INCLUDE_OPTIONAL_STEP);

const claimKm = (id: string): number => {
  const c = CLAIMS.find((x) => x.id === id);
  if (!c || c.value === undefined) throw new Error(`camera.ts: no claim ${id}`);
  return c.value;
};
const MOON_R_M = (MOON_DIAMETER_M / 2);
const MOON_DISTANCE_M = claimKm("globe.moon.distance") * 1000;
export const EARTH_R_M = EARTH_CLAIM_RADIUS_M;
export { MOON_R_M, MOON_DISTANCE_M };

/** The layout is chosen by the width of the free region (the stage beside the panel), not the screen: a portrait tablet's region is as narrow as a phone's. */
export const layoutIdFor = (regionWidthPx: number): LayoutId => (regionWidthPx <= 640 ? "phone" : regionWidthPx <= 1000 ? "tablet" : "desktop");

/** The stage's free region (to the left of the panel on a desktop; the whole width on a tablet and a phone) and the height below which the step bar sits. */
export interface StageInput {
  w: number;
  h: number;
  /** Left and right edge of the region the picture may use, px. */
  x0: number;
  x1: number;
  /** Height kept clear at the bottom for the step bar (desktop and tablet) or the sheet (phone), px. */
  reserveBottom: number;
}
export interface StageBox {
  layout: ScaleLayout;
  /** The drawing area (the picture the card's figures refer to), px. */
  areaX0: number;
  areaW: number;
  areaTop: number;
  areaH: number;
  /** Screen size of the stage. */
  w: number;
  h: number;
  /** drawing-area px over the layout's own px: 1 on the layout's own size. */
  shrink: number;
}

const TOP_FRAC: Readonly<Record<LayoutId, number>> = { desktop: 112 / 900, tablet: 96 / 1100, phone: 76 / 844 };
const BASE_OFFSET_PX: Readonly<Record<LayoutId, number>> = { desktop: 44, tablet: 50, phone: 70 };

/** The drawing area: the layout's own size when it fits across, smaller when it does not, centred in the free region. The height follows the width unless the screen is too short for the object. */
export function stageBox(inp: StageInput, id: LayoutId = layoutIdFor(inp.x1 - inp.x0)): StageBox {
  const L = SCALE_LAYOUTS[id];
  const regionW = Math.max(120, inp.x1 - inp.x0);
  let top = Math.min(TOP_FRAC[id] * inp.h, Math.max(8, inp.h * 0.12));
  const availH = Math.max(120, inp.h - inp.reserveBottom - top);
  let shrink = Math.min(1, regionW / L.widthPx);
  // the object must fit with a little room above it (a short screen, or a phone with its sheet open): then the whole picture shrinks
  if (L.objectPx * shrink > availH - 24 - (id === "phone" ? 56 : 0)) shrink = Math.max(0.2, (availH - 24 - (id === "phone" ? 56 : 0)) / L.objectPx);
  const areaW = L.widthPx * shrink;
  const areaH = Math.min(L.heightPx * shrink, availH);
  // a tall, narrow stage (a portrait tablet): the picture sits in the middle of the free height instead of at the top
  const slack = inp.h - inp.reserveBottom - top - areaH;
  if (inp.w > 640 && slack > 120) top += (slack - 40) / 2;
  return { layout: L, areaX0: inp.x0 + (regionW - areaW) / 2, areaW, areaTop: top, areaH, w: inp.w, h: inp.h, shrink };
}

/** Where a step is drawn: s px per metre; (cx, by) the screen position of the point where the level line touches the surface (the foot). */
export interface Placement {
  s: number;
  cx: number;
  by: number;
  /** For the two-body steps: the screen x of the Earth's centre is cx; the Moon's centre is cx + moonDx. Absent otherwise. */
  moonDx?: number;
  /** Screen px of the break between the two bodies on the Earth and Moon step (the gap is not to scale). */
  gapPx?: number;
}

export function placementFor(step: ScaleStep, box: StageBox): Placement {
  const L = box.layout;
  const frame = frameFor(step, L.aspect, L.fill);
  const s = box.areaW / frame.widthM;
  const areaCx = box.areaX0 + box.areaW / 2;
  const bot = box.areaTop + box.areaH;
  const u = box.shrink;
  const objectCx = L.id === "phone" ? box.areaX0 + (120 / 390) * box.areaW : areaCx;
  // headroom above a standing or floating object: a marker's ring and its note hang above the point at its altitude
  const head = L.id === "phone" ? 56 : 0;
  const offset = Math.max(6, Math.min(BASE_OFFSET_PX[L.id] * u, box.areaH - L.objectPx * u - head));
  switch (step.kind) {
    case "height":
    case "altitude":
      return { s, cx: objectCx, by: bot - offset };
    case "depth":
      return { s, cx: objectCx, by: box.areaTop + 96 * u };
    case "span":
      return { s, cx: areaCx, by: box.areaTop + 0.3 * box.areaH };
    case "bodies": {
      const distance = step.id === "earth-moon-distance";
      const rE = EARTH_R_M * s;
      const rM = MOON_R_M * s;
      // the Earth sits BELOW the level line, as in every other frame: the line touches it at the top (the foot), so `by` is the top of the disc
      if (distance) {
        const left = areaCx - (step.extentM * s) / 2;
        return { s, cx: left + rE, by: box.areaTop + 0.45 * box.areaH - rE, moonDx: MOON_DISTANCE_M * s };
      }
      const gapPx = 0.03 * box.areaW;
      const total = 2 * rE + gapPx + 2 * rM;
      const left = areaCx - total / 2;
      return { s, cx: left + rE, by: Math.max(8, bot - 6 * u - 2 * rE), moonDx: rE + gapPx + rM, gapPx };
    }
  }
}

export interface FrameAt {
  /** The steps either side of p (a === b on a whole number) and how far between them, 0 to 1. */
  a: number;
  b: number;
  t: number;
  place: Placement;
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** Log zoom between two placements: s = exp((1 - t) ln sa + t ln sb); the foot's screen position is a straight line. */
export function placementBetween(pa: Placement, pb: Placement, t: number): Placement {
  const u = clamp(t, 0, 1);
  const lerp = (x: number, y: number): number => x + (y - x) * u;
  const out: Placement = { s: Math.exp(Math.log(pa.s) * (1 - u) + Math.log(pb.s) * u), cx: lerp(pa.cx, pb.cx), by: lerp(pa.by, pb.by) };
  return out;
}

export function frameAt(p: number, box: StageBox, steps: readonly ScaleStep[] = TOUR_STEPS): FrameAt {
  const n = steps.length;
  const q = clamp(Number.isFinite(p) ? p : 0, 0, n - 1);
  const a = Math.min(n - 1, Math.floor(q + 1e-9));
  const t = q - a < 1e-9 ? 0 : q - a;
  const b = Math.min(n - 1, a + (t > 0 ? 1 : 0));
  const pa = placementFor(steps[a]!, box);
  if (b === a) return { a, b, t: 0, place: pa };
  return { a, b, t, place: placementBetween(pa, placementFor(steps[b]!, box), t) };
}

/** Seconds a move between two steps takes: 0.8 s plus 0.18 s per unit of |ln(zoom ratio)|, at most 2.8 s (ARCHITECTURE 6.9.1). */
export function travelSeconds(from: number, to: number, box: StageBox, steps: readonly ScaleStep[] = TOUR_STEPS): number {
  const f = Math.max(0, Math.min(steps.length - 1, Math.round(from)));
  const g = Math.max(0, Math.min(steps.length - 1, Math.round(to)));
  if (f === g) return 0;
  const sa = placementFor(steps[f]!, box).s;
  const sb = placementFor(steps[g]!, box).s;
  return clamp(0.8 + 0.18 * Math.abs(Math.log(sb / sa)), 0.8, 2.8);
}

export const smoothstep = (t: number): number => {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
};

/** The tour's hold on each step, seconds (a longer hold with reduced motion). */
export const TOUR_HOLD_S = 5;
export const TOUR_HOLD_REDUCED_S = 6;

/**
 * The one thing that moves: p. `moveTo` starts an eased move to a whole step; `tick` advances it; a slider drag calls `set`, which cancels any move.
 * The tour is a Mover plus a hold: after a move arrives it waits `hold` seconds, then moves to the next step, and stops at the last.
 */
export class Mover {
  p = 0;
  private from = 0;
  private to = 0;
  private dur = 0;
  private elapsed = 0;
  moving = false;
  playing = false;
  private holdLeft = 0;
  holdS = TOUR_HOLD_S;
  readonly last: number;
  constructor(readonly steps: number, private readonly travel: (from: number, to: number) => number, private readonly reduced: () => boolean = () => false) {
    this.last = steps - 1;
  }
  /** A whole step reached (the card updates only then, or when a drag stops). */
  onArrive: ((step: number) => void) | null = null;

  set(p: number): void {
    this.p = clamp(p, 0, this.last);
    this.moving = false;
  }
  stopTour(): void {
    this.playing = false;
  }
  moveTo(step: number, opts: { keepTour?: boolean } = {}): void {
    const to = clamp(Math.round(step), 0, this.last);
    if (!opts.keepTour) this.playing = false;
    if (this.reduced() || to === this.p) {
      // reduced motion: no travel (the picture cross-fades between whole steps)
      this.p = to;
      this.moving = false;
      // a tour that cuts from step to step still holds on each one
      this.holdLeft = this.holdS;
      this.onArrive?.(to);
      return;
    }
    this.from = this.p;
    this.to = to;
    this.dur = Math.max(0.2, this.travel(this.from, to));
    this.elapsed = 0;
    this.moving = true;
  }
  /** Previous and Next from wherever p is: to the next whole number in that direction. */
  nextWhole(dir: 1 | -1): number {
    const q = this.p;
    return dir > 0 ? Math.min(this.last, Math.floor(q + 1e-9) + 1) : Math.max(0, Math.ceil(q - 1e-9) - 1);
  }
  play(): void {
    this.playing = true;
    this.holdS = this.reduced() ? TOUR_HOLD_REDUCED_S : TOUR_HOLD_S;
    this.holdLeft = this.moving ? 0 : this.holdS;
    if (this.p >= this.last - 1e-9) {
      // from the end, the tour starts again from the first step
      this.p = 0;
      this.moving = false;
      this.holdLeft = this.holdS;
      this.onArrive?.(0);
    }
  }
  tick(dt: number): boolean {
    let changed = false;
    if (this.moving) {
      this.elapsed += dt;
      const t = this.dur <= 0 ? 1 : this.elapsed / this.dur;
      if (t >= 1) {
        this.p = this.to;
        this.moving = false;
        this.holdLeft = this.holdS;
        this.onArrive?.(this.to);
      } else {
        this.p = this.from + (this.to - this.from) * smoothstep(t);
      }
      changed = true;
    } else if (this.playing) {
      this.holdLeft -= dt;
      if (this.holdLeft <= 0) {
        if (this.p >= this.last - 1e-9) this.playing = false;
        else this.moveTo(this.p + 1, { keepTour: true });
        changed = true;
      }
    }
    return changed;
  }
}
