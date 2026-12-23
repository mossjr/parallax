// Demo 9 on the flat model (ARCHITECTURE 6.13.6): what the flat sources STATE about why things fall, whether the Earth turns, why weights differ by latitude, why the air stays and thins, and how the air
// comes to move with the ground. The three cells the module gates on (why things fall, why the air stays, the push from a turning disc) are in the support matrix (flat-model-support.ts) like every flat
// cell; the rest are the extra lines of the "what the flat sources state" block. A "stated" cell names claims (flyoff-sources.ts); where no source gives the account the cell says "This model doesn't say".
// Nothing here is our construction, except the labelled "Spinning disc (what if)" arrows (discOutwardPush in flyoff.ts), which are arithmetic and not a source's statement.
//
// The wiki's pages on falling, the Earth's rest, weights and the air are about "the Earth" and "finite earth models" and name no map, so they are stated once for every layout; the only layout-specific
// accounts are the Davis model (an infinite plane) and the infinite earth's air. No source gives a turn or an outward push on any layout: that cell is a what-if on the monopole and plane and "doesn't say" elsewhere.
import type { FlatModelId } from "../contracts/core";
import { flatSupport, type FlatSupport } from "./flat-model-support";

export type FlyoffTopic = "falls" | "spin" | "weight" | "air-stays" | "air-thins" | "air-moves" | "push";
export const FLYOFF_TOPICS: readonly FlyoffTopic[] = Object.freeze(["falls", "spin", "weight", "air-stays", "air-thins", "air-moves", "push"]);
export const FLYOFF_TOPIC_LABEL: Readonly<Record<FlyoffTopic, string>> = Object.freeze({
  falls: "Why things fall",
  spin: "Whether the Earth turns",
  weight: "Why weight differs by latitude",
  "air-stays": "Why the air stays",
  "air-thins": "Why the air thins with height",
  "air-moves": "Why the air moves with the Earth",
  push: "The push from a turning disc",
});

const stated = (claims: string[], notStated?: string): FlatSupport => ({ status: "stated", claims, ...(notStated ? { notStated } : {}) });
const SPIN = stated(["flyoff.flat.stationary", "flyoff.flat.gyro"], "any account of the day and night, which the wiki gives by the Sun's motion");
const WEIGHT = stated(["flyoff.flat.weight", "flyoff.flat.buoyancy", "flyoff.flat.rotation"], "a number for the effect of pressure, humidity and the rest on a scale; the last claim is the wiki's description of the round-earth account, not its own");
const THINS = stated(["flyoff.flat.pressure"], "the reason the pressure falls with height, and the rate");
const AIR_MOVES: FlatSupport = { status: "not-stated", why: "The wiki's pages on the Earth's upward acceleration say nothing of how the air comes to move with it." };

/** The cells the support matrix does not hold: the same on every layout (see the head of the file). */
const EXTRA: Readonly<Record<"spin" | "weight" | "air-thins" | "air-moves", FlatSupport>> = Object.freeze({ spin: SPIN, weight: WEIGHT, "air-thins": THINS, "air-moves": AIR_MOVES });

export function flyoffFlatCell(model: FlatModelId, topic: FlyoffTopic): FlatSupport {
  if (topic === "falls") return flatSupport(model, "fall-cause");
  if (topic === "air-stays") return flatSupport(model, "air-stays");
  if (topic === "push") return flatSupport(model, "spin-push");
  return EXTRA[topic];
}
