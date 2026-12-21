// What each flat map's sources let a module show (ARCHITECTURE 6.11.4, D63): per model and body, the flat prediction as stated, with a "What if" chip, or "This model doesn't say".
// The matrix is data (docs/FLAT-MODELS-RESEARCH.md section 5): a module asks flatSupport() and renders the answer, so a source found later changes a table row, not a module. A "stated" cell has
// to name claims (flat-model-sources.ts), and tests/flat-model-support.test.ts fails if one is missing, unknown, off the flat side or unsourced. Pure; no three, no DOM.
import type { FlatModelId } from "../contracts/core";
import { parseFlatModel } from "./flat-models";

export type FlatBody = "map" | "distances" | "sun" | "moon" | "moon-face" | "stars" | "lit-area" | "eclipse-shadow" | "cyclone-cause" | "air-stationary" | "air-spinning" | "fall-cause" | "air-stays" | "spin-push";
export type FlatModuleId = "flights" | "star-trails" | "sunrise-sunset" | "moon-face" | "lunar-eclipse" | "title" | "cyclones" | "flyoff";

/** The bodies each module reads from the flat side. */
export const FLAT_MODULE_BODIES: Readonly<Record<FlatModuleId, readonly FlatBody[]>> = Object.freeze({
  flights: ["map", "distances"],
  "star-trails": ["map", "stars"],
  "sunrise-sunset": ["map", "sun", "lit-area"],
  "moon-face": ["map", "moon", "moon-face", "sun"],
  "lunar-eclipse": ["map", "sun", "moon", "eclipse-shadow"],
  title: ["map"],
  flyoff: ["map", "fall-cause", "air-stays", "spin-push"],
  cyclones: ["map", "cyclone-cause", "air-stationary", "air-spinning"],
});

export type FlatSupport =
  /** The source gives the rule; `notStated` says what part of it we supply (a height, say). */
  | { status: "stated"; claims: readonly string[]; notStated?: string }
  /** No source gives it, one sensible construction exists: shown with the "What if" chip. */
  | { status: "what-if"; label: string; rule: string; claims?: readonly string[] }
  /** The module shows "This model doesn't say" in place of the flat prediction. */
  | { status: "not-stated"; why: string };

const stated = (claims: string[], notStated?: string): FlatSupport => ({ status: "stated", claims, ...(notStated ? { notStated } : {}) });
const whatIf = (label: string, rule: string, claims?: string[]): FlatSupport => ({ status: "what-if", label, rule, ...(claims ? { claims } : {}) });
const doesntSay = (why: string): FlatSupport => ({ status: "not-stated", why });

/** Demo 8 (ARCHITECTURE 6.12.7). The Flat Earth Society's wiki states a cause for the spin of cyclones, in words, and states that the Earth is not rotating (claims in cyclone-sources.ts). It gives no calculation. The air drawn on the disc is ours. */
const CYCLONE_CAUSE = ["cyclone.flat.directions", "cyclone.flat.cause", "cyclone.flat.counter", "cyclone.flat.vortex"];
const CYCLONE_CAUSE_NOT_STATED = "any calculation: the page gives no equation, speed or latitude rule";
const STATIONARY = ["cyclone.flat.stationary", "cyclone.flat.notrotating"];
const STATIONARY_NOT_STATED = "the flow of air on the disc: the wiki says nothing of how air moves round a low on a disc that is not turning, so the air drawn is ours";
const SPINNING_LABEL = "the disc turning about its centre, once a sidereal day";
const SPINNING_RULE = "rotating-frame physics on the disc (f = 2 Omega everywhere)";
const NO_CYCLONES = (m: string): string => `No source gives a cause, a rotation centre or a flow for cyclones on the ${m}.`;
/** Demo 9 (ARCHITECTURE 6.13.6). The wiki's accounts of falling (an upward acceleration of the Earth, or on the Davis model a finite pull) and of the air staying are about "the Earth" and "finite earth models"; they name no map, so they are stated once for every layout. The infinite plane has no edge to keep the air in. No source says a disc turns: the push of a turning disc is a what-if, on the monopole and the plane only (D85). */
const FALL_CAUSE = ["flyoff.flat.ua", "flyoff.flat.ua.word", "flyoff.flat.ua.weight", "flyoff.flat.ua.moving", "flyoff.flat.terminal"];
const FALL_CAUSE_NOT_STATED = "any calculation beyond the 9.8 m/s^2: the page gives no account of what the Earth pushes against or how the push reaches each object; the density and buoyancy it mentions concern scale readings, not falling";
const AIR_FINITE = ["flyoff.flat.contain", "flyoff.flat.contain.def", "flyoff.flat.contain.lip"];
const AIR_FINITE_NOT_STATED = "which of the three ideas holds (the wiki lists them as ideas), and the rate at which the air thins";
const AIR_INFINITE = ["flyoff.flat.infinite"];
const AIR_INFINITE_NOT_STATED = "how the air thins with height; the wiki says only that an infinite earth has nothing for the air to fall off";
const SPIN_PUSH_LABEL = "the disc turning about its centre, once a sidereal day: a push along the ground, away from the centre, of omega^2 r";
const SPIN_PUSH_RULE = "rotating-frame arithmetic on the disc (no source says it turns)";
const NO_SPIN_PUSH = (m: string): string => `No source gives a turn, a rotation centre or an outward push on the ${m}.`;

const SUBPOINT = "sub-point rule";
const SUBPOINT_LABEL = "each body above the ground point that is under it on the globe";

/** The matrix (docs/FLAT-MODELS-RESEARCH.md section 5). A "stated" cell names the claims it relies on; flat-models.test.ts fails if one is missing or unknown. */
export const FLAT_SUPPORT: Readonly<Record<FlatModelId, Readonly<Record<FlatBody, FlatSupport>>>> = Object.freeze({
  monopole: {
    map: stated(["flat.mono.map", "flat.mono.pole"], "the disc's scale (the Match latitude)"),
    distances: stated(["flat.mono.map"], "the straight line is the app's reading of the map"),
    sun: stated(["flat.mono.sun.height", "flat.mono.sun.rotation"], "the seasonal radius of the Sun's circuit"),
    moon: stated(["flat.mono.sun.height"], "the Moon's own path"),
    "moon-face": whatIf("a face rule", "moon-face rule", []),
    stars: stated(["flat.mono.stars.height", "flat.mono.stars.rate"]),
    "lit-area": whatIf("a lit circle of 14,153 km x k (12-hour equator day)", "lit circle"),
    "eclipse-shadow": doesntSay("The sources state no shadow geometry for an eclipse."),
    "fall-cause": stated(FALL_CAUSE, FALL_CAUSE_NOT_STATED),
    "air-stays": stated(AIR_FINITE, AIR_FINITE_NOT_STATED),
    "spin-push": whatIf(SPIN_PUSH_LABEL, SPIN_PUSH_RULE),
    "cyclone-cause": stated(CYCLONE_CAUSE, CYCLONE_CAUSE_NOT_STATED),
    "air-stationary": stated(STATIONARY, STATIONARY_NOT_STATED),
    "air-spinning": whatIf(SPINNING_LABEL, SPINNING_RULE),
  },
  bipolar: {
    map: whatIf("two discs side by side", "bipolar two discs", ["flat.bipolar.poles", "flat.bipolar.icewall", "flat.bipolar.layout.unknown"]),
    distances: whatIf("a straight line on one disc; none between the two", "bipolar same disc", ["flat.bipolar.layout.unknown"]),
    sun: doesntSay("The sources say the Sun goes round each centre for six months, but give no rule for where it is hour by hour."),
    moon: doesntSay("The sources say only that the same explanation applies to the Moon, with different periods and altitudes."),
    "moon-face": doesntSay("No source places the Moon on this model."),
    stars: stated(["flat.bipolar.centres.stars", "flat.bipolar.centres.wiki"], "the stars' height"),
    "lit-area": doesntSay("The wiki gives a figure-eight light area at the equinox only."),
    "eclipse-shadow": doesntSay("The sources state no shadow geometry for an eclipse."),
    "fall-cause": stated(FALL_CAUSE, FALL_CAUSE_NOT_STATED),
    "air-stays": stated(AIR_FINITE, AIR_FINITE_NOT_STATED),
    "spin-push": doesntSay(NO_SPIN_PUSH("bi-polar map")),
    "cyclone-cause": doesntSay(NO_CYCLONES("bi-polar map")),
    "air-stationary": doesntSay(NO_CYCLONES("bi-polar map")),
    "air-spinning": doesntSay(NO_CYCLONES("bi-polar map")),
  },
  periodic: {
    map: whatIf("a wrap-around rectangle", "periodic rectangle", ["flat.pacman.wrap", "flat.pacman.diamond"]),
    distances: whatIf("the shortest straight line, through the seam if shorter", "periodic shortest", ["flat.pacman.wrap"]),
    sun: whatIf(SUBPOINT_LABEL, SUBPOINT, ["flat.pacman.teleport"]),
    moon: whatIf(SUBPOINT_LABEL, SUBPOINT, ["flat.pacman.teleport"]),
    "moon-face": doesntSay("No source gives the Moon's face on this model."),
    stars: whatIf(SUBPOINT_LABEL, SUBPOINT, ["flat.pacman.teleport"]),
    "lit-area": doesntSay("No source gives a lit area on this model."),
    "eclipse-shadow": doesntSay("The sources state no shadow geometry for an eclipse."),
    "fall-cause": stated(FALL_CAUSE, FALL_CAUSE_NOT_STATED),
    "air-stays": stated(AIR_FINITE, AIR_FINITE_NOT_STATED),
    "spin-push": doesntSay(NO_SPIN_PUSH("wrap-around map")),
    "cyclone-cause": doesntSay(NO_CYCLONES("wrap-around map")),
    "air-stationary": doesntSay(NO_CYCLONES("wrap-around map")),
    "air-spinning": doesntSay(NO_CYCLONES("wrap-around map")),
  },
  plane: {
    map: whatIf("the monopole's known region with no rim", "known region", ["flat.plane.sentence"]),
    distances: whatIf("the same straight lines as the monopole", "known region", ["flat.plane.sentence"]),
    sun: whatIf(SUBPOINT_LABEL, SUBPOINT, ["flat.plane.sentence"]),
    moon: whatIf(SUBPOINT_LABEL, SUBPOINT, ["flat.plane.sentence"]),
    "moon-face": doesntSay("No source gives the Moon's face on this model."),
    stars: whatIf(SUBPOINT_LABEL, SUBPOINT, ["flat.plane.sentence"]),
    "lit-area": doesntSay("No source gives a lit area on this model."),
    "eclipse-shadow": doesntSay("The sources state no shadow geometry for an eclipse."),
    "fall-cause": stated(FALL_CAUSE.concat(["flyoff.flat.davis"]), FALL_CAUSE_NOT_STATED),
    "air-stays": stated(AIR_INFINITE, AIR_INFINITE_NOT_STATED),
    "spin-push": whatIf(SPIN_PUSH_LABEL, SPIN_PUSH_RULE, ["flat.plane.sentence"]),
    "cyclone-cause": stated(CYCLONE_CAUSE.concat([]), CYCLONE_CAUSE_NOT_STATED),
    "air-stationary": stated(STATIONARY.concat(["flat.plane.sentence"]), STATIONARY_NOT_STATED),
    "air-spinning": whatIf(SPINNING_LABEL, SPINNING_RULE, ["flat.plane.sentence"]),
  },
});

/** What a module may show for one body of one model: the prediction, the prediction with a "What if" chip, or "This model doesn't say". */
export const flatSupport = (model: FlatModelId | unknown, body: FlatBody): FlatSupport => FLAT_SUPPORT[parseFlatModel(model)][body];
/** The cells a module reads, in the module's own order. */
export const flatSupportForModule = (model: FlatModelId | unknown, moduleId: FlatModuleId): { body: FlatBody; support: FlatSupport }[] =>
  FLAT_MODULE_BODIES[moduleId].map((body) => ({ body, support: flatSupport(model, body) }));
/** True when the module has at least one body it cannot show on this model: the panel then carries the "This model doesn't say" line. */
export const flatModuleSaysNothing = (model: FlatModelId | unknown, moduleId: FlatModuleId): boolean =>
  flatSupportForModule(model, moduleId).some((c) => c.support.status === "not-stated" && c.body !== "map");
