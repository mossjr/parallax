// The flat-map rows of a demo's Methods block (ARCHITECTURE 6.11, round 2): for each demo and each map but the monopole, what the sources state, what we construct ("What if") and what the
// model doesn't say. Generated from the same support table the app reads (flat-model-support.ts), so the page and the demo cannot disagree: change a table row and both change.
// Pure data (no DOM, no three).
import type { FlatModelId } from "../contracts/core";
import type { MethodsClaim } from "../contracts/app";
import { FLAT_MODEL_CLAIMS } from "./flat-model-sources";
import { FLAT_MODULE_BODIES, flatSupport, type FlatBody, type FlatModuleId } from "./flat-model-support";

/** The source entry that carries one claim's quote on the Methods page (sources.ts builds one per claim). */
export const fmSourceId = (claimId: string): string => `fm-${claimId.replace(/\./g, "-")}`;

export const FLAT_MAP_NAMES: Readonly<Record<FlatModelId, string>> = Object.freeze({ monopole: "Monopole disc", bipolar: "Bi-polar", periodic: "Wrap-around rectangle (\"Pac-Man\")", plane: "Infinite plane" });
const BODY_NAMES: Readonly<Record<FlatBody, string>> = Object.freeze({
  map: "the map", distances: "distances", sun: "the Sun", moon: "the Moon", "moon-face": "the Moon's face", stars: "the stars", "lit-area": "the lit area", "eclipse-shadow": "the eclipse shadow",
  "cyclone-cause": "the cause of the spin", "air-stationary": "the air on a disc that is not turning", "air-spinning": "the air on a disc that turns",
  "sun-season": "the Sun's path through the year", "moon-tilt": "the tilt of the Moon's path", "moon-axis": "the Moon's axis", "eclipse-rarity": "why eclipses are rare",
  "fall-cause": "why things fall", "air-stays": "why the air stays", "spin-push": "the push from a turning disc",
});
const OTHER_MAPS: readonly FlatModelId[] = Object.freeze(["bipolar", "periodic", "plane"]);

/** The demos whose Methods block carries these rows (the module ids of the support table). */
export type FlatMapDemoId = Exclude<FlatModuleId, "flights" | "title">;

const claimText = (id: string): string => {
  const c = FLAT_MODEL_CLAIMS.find((x) => x.id === id);
  if (!c) throw new Error(`flat-map-demo-methods: no claim ${id}`);
  return c.text;
};

/** Bodies of this demo that are not the map itself, in the demo's order. */
const bodiesOf = (demo: FlatMapDemoId): FlatBody[] => FLAT_MODULE_BODIES[demo].filter((b) => b !== "map");

/** What a source states on each other map for this demo: one claim per stated cell, with the sources it rests on (the monopole's statements are the demo's own claims). */
export function flatMapStatedClaims(demo: FlatMapDemoId): MethodsClaim[] {
  const out: MethodsClaim[] = [];
  for (const id of OTHER_MAPS) {
    for (const body of bodiesOf(demo)) {
      const s = flatSupport(id, body);
      if (s.status !== "stated") continue;
      const lines = s.claims.map(claimText).join(" ");
      out.push({ text: `${FLAT_MAP_NAMES[id]}, ${BODY_NAMES[body]}: ${lines}${s.notStated ? ` Not stated, and ours: ${s.notStated}.` : ""}`, sources: s.claims.map(fmSourceId) });
    }
  }
  return out;
}

/**
 * The nearest thing a source says for each "What if" cell that has one (the sub-point rule on the rectangle and the plane rests on "celestial bodies teleport at the horizon" and "the sun moving
 * overhead"), so the reader can see what is borrowed and that the rest is ours. A claim, with the sources it rests on, never a prediction.
 */
export function flatMapRelatedClaims(demo: FlatMapDemoId): MethodsClaim[] {
  const out: MethodsClaim[] = [];
  for (const id of OTHER_MAPS) {
    for (const body of bodiesOf(demo)) {
      const s = flatSupport(id, body);
      if (s.status !== "what-if" || !s.claims?.length) continue;
      out.push({ text: `${FLAT_MAP_NAMES[id]}, ${BODY_NAMES[body]}, the nearest statement: ${s.claims.map(claimText).join(" ")} How the demo places it (${s.label}) is ours, not the source's.`, sources: s.claims.map(fmSourceId) });
    }
  }
  return out;
}

/** One sentence per (map, body) that is a "What if" or "doesn't say" for this demo: what the demo shows instead. */
export function flatMapLimits(demo: FlatMapDemoId): string[] {
  const out: string[] = [];
  for (const id of OTHER_MAPS) {
    for (const body of bodiesOf(demo)) {
      const s = flatSupport(id, body);
      if (s.status === "what-if") out.push(`${FLAT_MAP_NAMES[id]}, ${BODY_NAMES[body]}: no source states it, so the demo shows our construction (${s.label}) and marks it "What if".`);
      else if (s.status === "not-stated") out.push(`${FLAT_MAP_NAMES[id]}, ${BODY_NAMES[body]}: ${s.why} The demo says "This model doesn't say" and shows no number.`);
    }
  }
  return out;
}
