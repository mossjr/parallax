// Demo 9 on the flat model (ARCHITECTURE 6.11 rules, the same ones as Demo 8's three cells): what the flat sources STATE about why things fall, whether the Earth turns, why weights differ by latitude and
// why the air stays and thins. A "stated" cell names its claims (flyoff-sources.ts); where no source gives the account the cell says "This model doesn't say". Nothing here is our construction, except
// the labelled "Spinning disc (what if)" arrows (discOutwardPush in flyoff.ts), which are arithmetic and not a source's statement.
//
// As in Demo 8: the wiki's pages are about "the Flat Earth Model" without choosing a layout, and the Society's FAQ says the disc is the generally accepted map. The cells are therefore stated on the Monopole
// disc and the Infinite plane (the same disc without a rim), and "doesn't say" on the Bi-polar and Wrap-around maps, where no source ties these accounts to the layout.
import type { FlatModelId } from "../contracts/core";

export type FlyoffTopic = "falls" | "spin" | "weight" | "air-stays" | "air-thins" | "air-moves";
export type FlyoffFlatCell =
  | { status: "stated"; claims: readonly string[]; /** What the source does not give. */ notStated?: string }
  | { status: "doesnt-say"; why: string };

export const FLYOFF_TOPICS: readonly FlyoffTopic[] = Object.freeze(["falls", "spin", "weight", "air-stays", "air-thins", "air-moves"]);
export const FLYOFF_TOPIC_LABEL: Readonly<Record<FlyoffTopic, string>> = Object.freeze({
  falls: "Why things fall",
  spin: "Whether the Earth turns",
  weight: "Why weight differs by latitude",
  "air-stays": "Why the air stays",
  "air-thins": "Why the air thins with height",
  "air-moves": "Why the air moves with the Earth",
});

const stated = (claims: string[], notStated?: string): FlyoffFlatCell => ({ status: "stated", claims, ...(notStated ? { notStated } : {}) });
const doesntSay = (why: string): FlyoffFlatCell => ({ status: "doesnt-say", why });
const NONE = (what: string): FlyoffFlatCell => doesntSay(`No source gives ${what} on this layout.`);

const FALLS = ["flyoff.flat.ua", "flyoff.flat.ua.word", "flyoff.flat.ua.moving"];
const SPIN = ["flyoff.flat.stationary", "flyoff.flat.gyro"];
const WEIGHT = ["flyoff.flat.weight", "flyoff.flat.buoyancy"];
const THINS = ["flyoff.flat.pressure"];
const AIR_MOVES = doesntSay("The wiki's pages on the Earth's upward acceleration say nothing about how the air comes to move with it.");

export const FLYOFF_FLAT_SUPPORT: Readonly<Record<FlatModelId, Readonly<Record<FlyoffTopic, FlyoffFlatCell>>>> = Object.freeze({
  monopole: {
    falls: stated(FALLS, "a calculation: the wiki gives the rate, 9.8 m/s^2, and no account of how the acceleration reaches the objects on the ground beyond the car comparison"),
    spin: stated(SPIN, "any account of the day and night, which the wiki gives by the Sun's motion"),
    weight: stated(WEIGHT, "a number for the effect of pressure, humidity and the rest on a scale"),
    "air-stays": stated(["flyoff.flat.contain", "flyoff.flat.contain.def", "flyoff.flat.contain.lip"], "which of the three ideas holds: the wiki lists them as ideas"),
    "air-thins": stated(THINS, "the reason the pressure falls with height, and the rate"),
    "air-moves": AIR_MOVES,
  },
  plane: {
    falls: stated([...FALLS, "flyoff.flat.davis"], "a calculation; the Davis model's finite pull is described in words"),
    spin: stated(SPIN, "any account of the day and night, which the wiki gives by the Sun's motion"),
    weight: stated(WEIGHT, "a number for the effect of pressure, humidity and the rest on a scale"),
    "air-stays": stated(["flyoff.flat.infinite"], "how the air is held in the region we know; the wiki says only that an infinite earth has nothing for it to fall off"),
    "air-thins": stated(THINS, "the reason the pressure falls with height, and the rate"),
    "air-moves": AIR_MOVES,
  },
  bipolar: { falls: NONE("an account of falling"), spin: NONE("an account of whether it turns"), weight: NONE("an account of weight"), "air-stays": NONE("an account of the air staying"), "air-thins": NONE("an account of the air thinning"), "air-moves": NONE("an account of the air moving with it") },
  periodic: { falls: NONE("an account of falling"), spin: NONE("an account of whether it turns"), weight: NONE("an account of weight"), "air-stays": NONE("an account of the air staying"), "air-thins": NONE("an account of the air thinning"), "air-moves": NONE("an account of the air moving with it") },
});

export const flyoffFlatCell = (model: FlatModelId, topic: FlyoffTopic): FlyoffFlatCell => FLYOFF_FLAT_SUPPORT[model][topic]!;
