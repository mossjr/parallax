// Demo 7, "A sense of scale" (design brief from Arjun; ARCHITECTURE 6.9 once Vikram writes it): the steps, the frame of each step, and the facts on its card.
// Pure (no three, no DOM). Every size is a claim in scale-sources.ts (a source, a short quote, the date it was read); every figure on a card is computed here from those sizes and
// the horizon core (horizon.ts), on the same sphere: the IUGG mean radius, 6,371.0088 km. Refraction is off (k = 0, a geometric cut) unless a caller asks for a note.
//
// The picture: a side view of a no-topography Earth. A straight level line (the flat model's level surface) touches the globe's surface directly under the object; the globe's
// curve falls away from it. At each step the camera is zoomed so the object fills FRAME_FILL of the frame's height (of its width for a step that is a width), so the visible drop of
// the curve is the same number the card prints: R - sqrt(R^2 - x^2) at the frame's half-width x, tiny for a person and large for an orbit.
import { RAD } from "./geo";
import { EARTH_RADIUS_M, EYE_HEIGHT_RANGE_M, K_PRESETS, effectiveRadius, horizonDip, horizonDistance, entirelyHiddenDistance } from "./horizon";
import { CLAIMS } from "./sources";

const R_M = EARTH_RADIUS_M;

/**
 * The picture's size is the layout's (ARCHITECTURE 6.9.2, D52; Aditya's gen/scale.py LAYOUTS): the drawing area in pixels and how high the object is drawn in it.
 * The oracle and the card pass a layout; the two constants below are only a documented stand-in for a caller that has none (they were the first draft's frame).
 */
export interface ScaleLayout {
  id: "desktop" | "tablet" | "phone";
  widthPx: number;
  heightPx: number;
  /** How high a standing object is drawn, px. */
  objectPx: number;
  /** widthPx / heightPx */
  aspect: number;
  /** objectPx / heightPx: the share of the picture's height the object takes. */
  fill: number;
}
const layout = (id: ScaleLayout["id"], widthPx: number, heightPx: number, objectPx: number): ScaleLayout => ({ id, widthPx, heightPx, objectPx, aspect: widthPx / heightPx, fill: objectPx / heightPx });
export const SCALE_LAYOUTS: Readonly<Record<ScaleLayout["id"], ScaleLayout>> = Object.freeze({
  desktop: layout("desktop", 1064, 632, 400),
  tablet: layout("tablet", 820, 514, 360),
  phone: layout("phone", 390, 394, 210),
});
export const layoutOf = (id: ScaleLayout["id"]): ScaleLayout => SCALE_LAYOUTS[id];
/** The widest share of the picture a wide object takes: the car, the bus, the United States' arc and the two bodies (ARCHITECTURE 6.9.2 rule 2). */
export const WIDE_OBJECT_MAX_FRACTION = 0.86;
/** Stand-in only: the share of the frame an object fills, and the stage shape, for a caller with no layout. */
export const FRAME_FILL = 0.5;
export const DEFAULT_ASPECT = 16 / 9;

export type StepKind =
  /** An object standing on the surface, its top `extentM` above the level line. */
  | "height"
  /** Something at an altitude above the surface (an airliner, a jump, a satellite); drawn with a height scale from the surface up to it. */
  | "altitude"
  /** Something below the level line: `extentM` is its depth. */
  | "depth"
  /** A distance along the surface, its ends on the curve; `extentM` is the arc length. */
  | "span"
  /** The Earth with the Moon beside it, both at true size; `extentM` is the width of the two together. */
  | "bodies";

export interface ScaleStep {
  id: string;
  /** For the step list and slider: short and plain. */
  label: string;
  kind: StepKind;
  /** Metres. Height above the level line, depth below it, arc length of the span, or the width of the two bodies. */
  extentM: number;
  /** The claims in scale-sources.ts (or horizon-sources.ts, sources.ts) that carry the size, quote and date. The first is the size itself. */
  claimIds: readonly string[];
  /** One line for the card: what exactly the number is (the tip of the torch, the architectural height...). */
  measuredAs: string;
  /** True for a step the tour can skip (the Moon's distance). */
  optional?: boolean;
  /**
   * Metres. The object's width where a source gives one (the car's and the bus's length): the frame is widened so the object takes at most WIDE_OBJECT_MAX_FRACTION of
   * the picture's width. A width that is only the drawing's (Everest's base, the tree, the towers) is NOT here and never changes the frame.
   */
  widthM?: number;
  /** The claim that carries that width. */
  widthClaimId?: string;
}

const KM = 1000;
const claim = (id: string) => {
  const c = CLAIMS.find((x) => x.id === id);
  if (!c) throw new Error(`scale.ts: no claim ${id}`);
  return c;
};
/** A step's size comes from its claim, so the two cannot drift: the claim's value in metres (km claims are converted). */
const metresOf = (id: string): number => {
  const c = claim(id);
  if (c.value === undefined) throw new Error(`scale.ts: claim ${id} has no value`);
  return c.unit === "km" ? c.value * KM : c.value;
};

const EARTH_R_M = claim("globe.earth.mean").value! * KM;
const MOON_R_M = claim("globe.moon.radius").value! * KM;
const MOON_DISTANCE_M = claim("globe.moon.distance").value! * KM;
/** The Moon's diameter, two radii of 1,737.4 km: 3,474.8 km, shown as 3,475 km. */
export const MOON_DIAMETER_M = 2 * MOON_R_M;
/** The sphere the steps use is the horizon core's; this is a check that the Earth claim and the core agree (scale.test.ts). */
export const EARTH_CLAIM_RADIUS_M = EARTH_R_M;

/** A span's width on the screen: the horizontal extent of an arc of length W on a circle of radius R is 2 R sin(W / 2R). */
export const spanScreenWidthM = (arcM: number, radiusM: number = R_M): number => 2 * radiusM * Math.sin(arcM / (2 * radiusM));

export const SCALE_STEPS: readonly ScaleStep[] = Object.freeze([
  { id: "person", label: "A person", kind: "height", extentM: metresOf("obj.person"), claimIds: ["obj.person"], measuredAs: "mean height of US men aged 20 and over" },
  { id: "car", label: "A car", kind: "height", extentM: metresOf("scale.car"), claimIds: ["scale.car"], measuredAs: "overall height of one car model", widthM: metresOf("scale.car.length"), widthClaimId: "scale.car.length" },
  { id: "bus", label: "A double-decker bus", kind: "height", extentM: metresOf("scale.bus"), claimIds: ["scale.bus"], measuredAs: "maximum height, unladen", widthM: metresOf("scale.bus.length"), widthClaimId: "scale.bus.length" },
  { id: "statue", label: "The Statue of Liberty", kind: "height", extentM: metresOf("scale.statue"), claimIds: ["scale.statue"], measuredAs: "ground to the tip of the torch" },
  { id: "tree", label: "The tallest known tree", kind: "height", extentM: metresOf("scale.tree"), claimIds: ["scale.tree"], measuredAs: "the tallest known tree, a coast redwood" },
  { id: "eiffel", label: "The Eiffel Tower", kind: "height", extentM: metresOf("scale.eiffel"), claimIds: ["scale.eiffel"], measuredAs: "total height with its antennas" },
  { id: "burj", label: "Burj Khalifa", kind: "height", extentM: metresOf("scale.burj"), claimIds: ["scale.burj"], measuredAs: "architectural height" },
  { id: "everest", label: "Mount Everest", kind: "height", extentM: metresOf("scale.everest"), claimIds: ["scale.everest"], measuredAs: "height above sea level" },
  { id: "airliner", label: "An airliner at cruise", kind: "altitude", extentM: metresOf("scale.airliner"), claimIds: ["scale.airliner"], measuredAs: "35,000 ft, the altitude typical cruise speeds are quoted at" },
  { id: "trench", label: "The Mariana Trench", kind: "depth", extentM: metresOf("scale.trench"), claimIds: ["scale.trench", "scale.everest"], measuredAs: "depth of Challenger Deep below sea level" },
  { id: "concorde", label: "Concorde at cruise", kind: "altitude", extentM: metresOf("scale.concorde"), claimIds: ["scale.concorde"], measuredAs: "the top of its 55,000 to 60,000 ft cruise band" },
  { id: "jump", label: "The highest freefall jump", kind: "altitude", extentM: metresOf("scale.jump.eustace"), claimIds: ["scale.jump.eustace", "scale.jump.baumgartner"], measuredAs: "exit altitude above mean sea level (Alan Eustace, 2014)" },
  { id: "karman", label: "The Karman line", kind: "altitude", extentM: metresOf("scale.karman"), claimIds: ["scale.karman"], measuredAs: "the altitude the FAI uses for the boundary of space" },
  { id: "iss", label: "The International Space Station", kind: "altitude", extentM: metresOf("scale.iss"), claimIds: ["scale.iss"], measuredAs: "orbital altitude, about 250 miles" },
  { id: "us", label: "The width of the contiguous United States", kind: "span", extentM: metresOf("scale.us"), claimIds: ["scale.us"], measuredAs: "the farthest points of the 48 states, along the surface" },
  { id: "earth-moon", label: "The Earth and the Moon", kind: "bodies", extentM: 2 * EARTH_R_M + 2 * MOON_R_M, claimIds: ["globe.earth.mean", "globe.moon.radius"], measuredAs: "the two bodies side by side at true size" },
  { id: "earth-moon-distance", label: "The Moon's distance", kind: "bodies", extentM: MOON_DISTANCE_M + EARTH_R_M + MOON_R_M, claimIds: ["globe.moon.distance", "globe.earth.mean", "globe.moon.radius"], measuredAs: "from the Earth's far edge to the Moon's, at the mean distance", optional: true },
] satisfies readonly ScaleStep[]);

export const scaleStepById = (id: string): ScaleStep | undefined => SCALE_STEPS.find((s) => s.id === id);
/** The tour: every step but the optional ones unless asked. */
export const tourSteps = (includeOptional = false): readonly ScaleStep[] => SCALE_STEPS.filter((s) => includeOptional || !s.optional);

/* ------------------------------------------------------------------ the frame */

export interface ScaleFrame {
  aspect: number;
  /** The share of the height a standing object was asked to fill (the layout's, or the stand-in). */
  fill: number;
  widthM: number;
  heightM: number;
  /** Half the width: the horizontal reach of the frame either side of the object. */
  halfWidthM: number;
  /** What sets the frame: the object's height (or depth) at the layout's fill, or its width (a cited width, a span, the two bodies). */
  setBy: "height" | "width";
}

/**
 * The frame a step is drawn in. A standing, hanging or sinking object fills `fill` of the frame's height, and the frame's width is aspect x height. If the step has a cited width
 * (the car's and the bus's length) that would take more than WIDE_OBJECT_MAX_FRACTION of that width, the frame is widened until it takes exactly that. A span (the United States) or the
 * two bodies take WIDE_OBJECT_MAX_FRACTION of the width. A drawn width never enters. Pass a layout's aspect and fill (SCALE_LAYOUTS).
 */
export function frameFor(step: ScaleStep, aspect: number = DEFAULT_ASPECT, fill: number = FRAME_FILL): ScaleFrame {
  const a = Number.isFinite(aspect) && aspect > 0 ? aspect : DEFAULT_ASPECT;
  const f = Number.isFinite(fill) && fill > 0 && fill <= 1 ? fill : FRAME_FILL;
  let widthM: number;
  let setBy: ScaleFrame["setBy"] = "height";
  if (step.kind === "span" || step.kind === "bodies") {
    widthM = (step.kind === "span" ? spanScreenWidthM(step.extentM) : step.extentM) / WIDE_OBJECT_MAX_FRACTION;
    setBy = "width";
  } else {
    widthM = (step.extentM / f) * a;
    if (step.widthM !== undefined && step.widthM / widthM > WIDE_OBJECT_MAX_FRACTION) {
      widthM = step.widthM / WIDE_OBJECT_MAX_FRACTION;
      setBy = "width";
    }
  }
  return { aspect: a, fill: f, widthM, heightM: widthM / a, halfWidthM: widthM / 2, setBy };
}

/** Log-zoom between two frames: the frame height at fraction t (0 to 1) is the geometric interpolation, so the zoom feels even at every scale. */
export function interpolateFrameHeightM(a: ScaleFrame, b: ScaleFrame, t: number): number {
  const u = Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0));
  return Math.exp(Math.log(a.heightM) * (1 - u) + Math.log(b.heightM) * u);
}

/** How far the level line sits above the curve at horizontal distance xM from the point where they touch: R - sqrt(R^2 - x^2), computed without cancellation. null when x >= R (the curve turns past vertical). */
export function dropAtM(xM: number, radiusM: number = R_M): number | null {
  const x = Math.abs(xM);
  if (!(x < radiusM)) return null;
  return (x * x) / (radiusM + Math.sqrt(radiusM * radiusM - x * x));
}

/** The drop as pixels on a stage this many pixels high. */
export const dropPixels = (dropM: number, frame: ScaleFrame, stageHeightPx: number): number => (dropM / frame.heightM) * stageHeightPx;

/* ------------------------------------------------------------------ numbers in words */

export type Quantity =
  | { kind: "m"; value: number }
  | { kind: "deg"; value: number }
  | { kind: "x"; value: number }
  | { kind: "pct"; value: number };

const trim = (s: string): string => (s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s);
const group = (n: number): string => Math.round(n).toLocaleString("en-US");
/** A length in metric, with a sensible unit: micrometres, millimetres, metres or kilometres. */
export function lengthText(m: number): string {
  const a = Math.abs(m);
  if (a === 0) return "0 m";
  if (a < 1e-3) return `${trim((m * 1e6).toPrecision(3))} \u00b5m`;
  if (a < 1) return `${trim((m * 1e3).toPrecision(3))} mm`;
  if (a < 1000) return `${trim(m.toPrecision(4))} m`;
  const km = m / 1000;
  return `${Math.abs(km) >= 100 ? group(km) : trim(km.toPrecision(Math.abs(km) >= 10 ? 4 : 3))} km`;
}
export function quantityText(q: Quantity): string {
  switch (q.kind) {
    case "m": return lengthText(q.value);
    case "deg": return `${trim(q.value.toFixed(q.value < 10 ? 2 : 1))}\u00b0`;
    case "x": return q.value >= 100 ? group(q.value) : trim(q.value.toFixed(q.value < 10 ? 2 : 1));
    case "pct": return `${trim(q.value.toFixed(q.value < 1 ? 2 : 1))}%`;
  }
}

/** A sentence with placeholders: {a}, {b}... The caller formats each quantity in its own units (the app's unit switch); `text` is the metric rendering. */
export interface FactText {
  template: string;
  quantities: Readonly<Record<string, Quantity>>;
  text: string;
  /** Claims the sentence rests on (the sizes it compares), so the card can cite them. */
  claimIds: readonly string[];
}
function fact(template: string, quantities: Record<string, Quantity>, claimIds: readonly string[]): FactText {
  const text = template.replace(/\{(\w+)\}/g, (_, k: string) => {
    const q = quantities[k];
    if (!q) throw new Error(`scale.ts: fact has no quantity ${k}`);
    return quantityText(q);
  });
  return { template, quantities, text, claimIds };
}

/* ------------------------------------------------------------------ the facts on a card */

export interface RefractionNote {
  k: number;
  horizonArcM: number;
  dipDeg: number;
  /** How much farther the horizon is than with k = 0, %. */
  horizonExtraPct: number;
}

export interface ScaleFacts {
  step: ScaleStep;
  frame: ScaleFrame;
  /** The size: height, depth, arc length or width, metres (the step's extent). */
  sizeM: number;
  /** Arc distance along the surface from the point under the top to the horizon, metres; null where there is no top above the surface (a trench, a span, the bodies). */
  horizonArcM: number | null;
  /** The straight sight line from the top to the horizon, metres. */
  horizonSightM: number | null;
  /** How far the horizon is below eye level at the top, degrees. */
  dipDeg: number | null;
  /** How far the level line is above the curve at the frame's edges, metres; null if the curve turns past vertical inside the frame. */
  dropAtEdgeM: number | null;
  /** That drop as a fraction of the frame's height: the share of the picture the curve gives up. */
  dropFractionOfFrame: number | null;
  /** True when the frame is wider than the Earth's radius, so the curve is drawn as more than a shallow arc. */
  curveTurnsPast: boolean;
  fact: FactText;
  /** "in this picture, W wide": every figure on the card refers to this frame (the layout's), so the card says so (D52). */
  pictureWidth: FactText;
  refraction: RefractionNote | null;
}

const ratioQ = (v: number): Quantity => ({ kind: "x", value: v });
const mQ = (v: number): Quantity => ({ kind: "m", value: v });
const degQ = (v: number): Quantity => ({ kind: "deg", value: v });

const step = (id: string): ScaleStep => {
  const s = scaleStepById(id);
  if (!s) throw new Error(`scale.ts: no step ${id}`);
  return s;
};
const ext = (id: string): number => step(id).extentM;
const horizonArcAt = (hM: number, k = 0): number => effectiveRadius(k) * horizonDip(hM, k);
const dipAt = (hM: number, k = 0): number => horizonDip(hM, k) * RAD;

function factFor(s: ScaleStep): FactText {
  const h = s.extentM;
  switch (s.id) {
    case "person": return fact("Two people this tall, standing on calm water, are hidden from each other by the curve beyond {a}, with no refraction.", { a: mQ(entirelyHiddenDistance(h, h)) }, ["obj.person"]);
    case "car": return fact("A standing person ({a}) is {b} times the height of this car.", { a: mQ(ext("person")), b: ratioQ(ext("person") / h) }, ["obj.person", "scale.car"]);
    case "bus": return fact("This bus is {a} times the height of a person.", { a: ratioQ(h / ext("person")) }, ["scale.bus", "obj.person"]);
    case "tree": return fact("The tallest known tree is {a} times the height of the Cape Hatteras light ({b}).", { a: ratioQ(h / claim("obj.lighthouse").value!), b: mQ(claim("obj.lighthouse").value!) }, ["scale.tree", "obj.lighthouse"]);
    case "statue": return fact("The tallest known tree ({a}) is {b} taller than the Statue of Liberty from the ground to the torch.", { a: mQ(ext("tree")), b: mQ(ext("tree") - h) }, ["scale.tree", "scale.statue"]);
    case "eiffel": return fact("The Eiffel Tower is {a} times the height of the Statue of Liberty from the ground to the torch.", { a: ratioQ(h / ext("statue")) }, ["scale.eiffel", "scale.statue"]);
    case "burj": return fact("Burj Khalifa is {a} times the height of the Eiffel Tower.", { a: ratioQ(h / ext("eiffel")) }, ["scale.burj", "scale.eiffel"]);
    case "everest": return fact("From the summit the horizon is {a} away along the surface.", { a: mQ(horizonArcAt(h)) }, ["scale.everest"]);
    case "airliner": return fact("From a cruising airliner the horizon is {a} away along the surface, and it sits {b} below eye level.", { a: mQ(horizonArcAt(h)), b: degQ(dipAt(h)) }, ["scale.airliner"]);
    case "trench": return fact("The Mariana Trench is {a} deeper than Mount Everest is high.", { a: mQ(h - ext("everest")) }, ["scale.trench", "scale.everest"]);
    case "concorde": return fact("Concorde's cruise altitude is {a} times that of an airliner.", { a: ratioQ(h / ext("airliner")) }, ["scale.concorde", "scale.airliner"]);
    case "jump": return fact("Felix Baumgartner stepped out at {a} (FAI). Alan Eustace's exit was {b} higher.", { a: mQ(metresOf("scale.jump.baumgartner")), b: mQ(h - metresOf("scale.jump.baumgartner")) }, ["scale.jump.baumgartner", "scale.jump.eustace"]);
    case "karman": return fact("The line is a convention. The FAI uses {a}, and the same page reports analyses that argue for {b}.", { a: mQ(h), b: mQ(metresOf("scale.karman.80")) }, ["scale.karman", "scale.karman.80"]);
    case "iss": return fact("The station orbits at {a} times the height of the Karman line.", { a: ratioQ(h / ext("karman")) }, ["scale.iss", "scale.karman"]);
    case "us": {
      const theta = h / R_M;
      const chord = 2 * R_M * Math.sin(theta / 2);
      return fact("The widest line across the 48 states is {a} of the globe's surface, {b} of arc. A straight line between its ends is {c} shorter, and passes {d} below the surface at its middle.", {
        a: { kind: "deg", value: theta * RAD }, b: mQ(h), c: mQ(h - chord), d: mQ(R_M * (1 - Math.cos(theta / 2))),
      }, ["scale.us"]);
    }
    case "earth-moon": {
      const moonH = MOON_R_M * horizonDip(EYE_HEIGHT_RANGE_M.default, 0, MOON_R_M);
      const earthH = R_M * horizonDip(EYE_HEIGHT_RANGE_M.default, 0, R_M);
      return fact("The Earth's diameter is {a} times the Moon's. From a 2 m eye height over a smooth surface, the horizon is {b} away along the surface on the Earth and {c} on the Moon.", {
        a: ratioQ(EARTH_R_M / MOON_R_M), b: mQ(earthH), c: mQ(moonH),
      }, ["globe.earth.mean", "globe.moon.radius"]);
    }
    case "earth-moon-distance": return fact("The Moon is {a} away, {b} Earth diameters, measured centre to centre.", { a: mQ(MOON_DISTANCE_M), b: ratioQ(MOON_DISTANCE_M / (2 * EARTH_R_M)) }, ["globe.moon.distance", "globe.earth.mean"]);
    default: throw new Error(`scale.ts: no fact for ${s.id}`);
  }
}

/** The refraction note is offered only up to the eye heights the Over the horizon calculator covers (1,000 m): the k values we cite are surface-layer values. */
export const REFRACTION_NOTE_MAX_HEIGHT_M = EYE_HEIGHT_RANGE_M.max;
const STANDARD_K = K_PRESETS.find((p) => p.id === "standard")!.k;

export interface ScaleOptions {
  /** A layout's preset (desktop, tablet, phone); aspect and fill, if also given, override it. With none of the three the stand-in 16:9 and 0.5 are used. */
  layout?: ScaleLayout["id"];
  aspect?: number;
  fill?: number;
  /** The refraction coefficient for the optional note only. */
  k?: number;
}

/** Everything a step's card and stage need. `k` is the refraction coefficient for the optional note only; the main figures are always geometric (k = 0). */
export function scaleFacts(id: string, opts: ScaleOptions = {}): ScaleFacts {
  const s = step(id);
  const lay = opts.layout ? SCALE_LAYOUTS[opts.layout] : undefined;
  const frame = frameFor(s, opts.aspect ?? lay?.aspect, opts.fill ?? lay?.fill);
  const standing = s.kind === "height" || s.kind === "altitude";
  const hM = standing ? s.extentM : null;
  const drop = dropAtM(frame.halfWidthM);
  const k = opts.k ?? STANDARD_K;
  let refraction: RefractionNote | null = null;
  if (hM !== null && hM <= REFRACTION_NOTE_MAX_HEIGHT_M) {
    const arc0 = horizonArcAt(hM, 0);
    const arc = horizonArcAt(hM, k);
    refraction = { k, horizonArcM: arc, dipDeg: dipAt(hM, k), horizonExtraPct: (arc / arc0 - 1) * 100 };
  }
  return {
    step: s,
    frame,
    sizeM: s.extentM,
    horizonArcM: hM === null ? null : horizonArcAt(hM),
    horizonSightM: hM === null ? null : horizonDistance(hM, 0),
    dipDeg: hM === null ? null : dipAt(hM),
    dropAtEdgeM: drop,
    dropFractionOfFrame: drop === null ? null : drop / frame.heightM,
    curveTurnsPast: drop === null,
    fact: factFor(s),
    pictureWidth: fact("in this picture, {w} wide", { w: mQ(frame.widthM) }, []),
    refraction,
  };
}

export const allScaleFacts = (opts: ScaleOptions = {}): ScaleFacts[] => SCALE_STEPS.map((s) => scaleFacts(s.id, opts));

