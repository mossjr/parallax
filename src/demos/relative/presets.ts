// Demo 10, "Relative to...": the four guided presets (ARCHITECTURE 6.14.6, D106). A preset is data: steps that set the frame, the span, the arcs, the camera and the time through the same setters the controls use,
// plus one or two neutral sentences; every figure on a card comes from the core (the dynamic captions read the core, never a typed number).
import { RELATIVE_CONSTANTS, eclipseMargin, seasonInstants, type RelativeFrame, type TimeSpanId } from "../../core/relative";
import type { ArcId } from "./arcs-list";

export interface PresetCtx { epochMs: number; lat: number; lon: number }
export interface PresetStep {
  caption: string | ((c: PresetCtx) => string);
  frame?: RelativeFrame;
  span?: TimeSpanId;
  /** The arcs that are on in this step (the rest are off). */
  arcs?: ArcId[];
  orbitShape?: boolean;
  /** An instant for this step. */
  time?: (c: PresetCtx) => number;
  camera?: { yaw?: number; pitch?: number; dist?: number; focus?: "earth" };
  /** Play at this many seconds of the span a second? (true: the usual speed.) */
  play?: boolean;
}
export interface Preset {
  id: "seasons" | "eclipse" | "face" | "noon";
  title: string;
  /** The line under the title: "The Sun, a year, the axial tilt". */
  line: string;
  steps: PresetStep[];
  /** Links to other screens, offered on the card. */
  links?: { label: string; demo: string }[];
}

const yearOf = (ms: number): number => new Date(ms).getUTCFullYear();
const solstice = (c: PresetCtx, which: "June" | "December"): number => seasonInstants(yearOf(c.epochMs)).find((s) => s.month === which)!.epochMs;
/** The solstice at which the Sun is highest at the place: June in the north, December in the south. */
const summerOf = (c: PresetCtx): number => solstice(c, c.lat >= 0 ? "June" : "December");
const winterOf = (c: PresetCtx): number => solstice(c, c.lat >= 0 ? "December" : "June");
const deg = (x: number): string => x.toFixed(1);

export const PRESETS: readonly Preset[] = Object.freeze([
  {
    id: "seasons", title: "Why seasons", line: "The Sun, a year, the axial tilt",
    steps: [
      { frame: "sun", span: "year", arcs: ["earth-axial-tilt"], orbitShape: false, camera: { yaw: 0.35, pitch: 0.12 }, time: (c) => solstice(c, "December"),
        caption: "The Earth's axis keeps pointing the same way while the Earth goes round the Sun. This is the December solstice: the south leans toward the Sun." },
      { frame: "sun", span: "year", arcs: ["earth-axial-tilt"], time: (c) => solstice(c, "June"),
        caption: "Half a year later the same axis, pointing the same way, leans the other way: now the north leans toward the Sun." },
      { frame: "sun", span: "year", arcs: ["earth-axial-tilt"], orbitShape: true,
        caption: "The Earth is nearest the Sun in early January and farthest in early July. The orbit is drawn 20 times too far off-centre so the difference shows; the distance is not what causes the seasons." },
    ],
  },
  {
    id: "eclipse", title: "Why not an eclipse every month", line: "The Sun, the Moon's orbit and its nodes",
    links: [{ label: "The lunar eclipse", demo: "lunar-eclipse" }],
    steps: [
      { frame: "sun", span: "year", arcs: ["moon-orbit-ecliptic", "sun-node"], camera: { yaw: 0.5, pitch: 0.35, focus: "earth" },
        caption: "The Moon's path is tilted about 5 degrees to the Earth's. The two diamonds are the nodes, where the Moon's path crosses the plane of the Earth's." },
      { frame: "sun", span: "year", arcs: ["moon-orbit-ecliptic", "sun-node"], camera: { focus: "earth" },
        time: (c) => eclipseMargin(c.epochMs).nextNewMoon.epochMs,
        caption: (c) => { const z = eclipseMargin(c.epochMs).nextNewMoon; return `At this new Moon the Moon is ${deg(Math.abs(z.moonLatDeg))} degrees ${z.moonLatDeg >= 0 ? "north" : "south"} of the Sun's path, and the Sun is ${deg(z.nodeDistanceDeg)} degrees from the nearest node. An eclipse needs both to be small.`; } },
      { frame: "sun", span: "year", arcs: ["moon-orbit-ecliptic", "sun-node"], camera: { focus: "earth" }, play: true,
        caption: "The Sun, the Earth and the Moon line up only when a new or full Moon falls near a node. That happens in two seasons a year, about every 173 days." },
    ],
  },
  {
    id: "face", title: "Why we always see one face of the Moon", line: "The Moon, a lunar month",
    steps: [
      { frame: "moon", span: "year", arcs: [], camera: { yaw: 0.2, pitch: 0.18, dist: 16 },
        caption: "From the Moon, the Earth hangs in nearly one place in the sky. The Moon turns once for each trip round the Earth." },
      { frame: "moon", span: "year", arcs: ["moon-axis"],
        caption: `The Moon's own axis leans only 1.54 degrees from the axis of the Earth's orbit. Its turn and its orbit both take ${RELATIVE_CONSTANTS.moonSiderealDays} days.` },
      { frame: "moon", span: "year", arcs: ["moon-axis"], play: true,
        caption: "The Earth rocks a little in the Moon's sky, because the Moon's orbit is not a circle and its axis is tilted; it stays in the same part of that sky." },
    ],
  },
  {
    id: "noon", title: "Why the noon Sun is higher in summer", line: "You, a year",
    links: [{ label: "Sunrise and sunset", demo: "sunrise-sunset" }],
    steps: [
      { frame: "you", span: "year", arcs: ["noon-sun-height", "sun-declination"], camera: { yaw: 0, pitch: 0.35 }, time: (c) => summerOf(c),
        caption: "The Sun at noon at the summer solstice: this is the highest it gets here." },
      { frame: "you", span: "year", arcs: ["noon-sun-height", "sun-declination"], time: (c) => winterOf(c),
        caption: "The Sun at noon at the winter solstice: the lowest it gets here." },
      { frame: "you", span: "year", arcs: ["noon-sun-height", "sun-declination"],
        caption: "At noon the Sun's height is 90 degrees minus how far you are from the latitude where it is overhead. That latitude moves between 23.44 degrees north and south over the year." },
    ],
  },
]);
