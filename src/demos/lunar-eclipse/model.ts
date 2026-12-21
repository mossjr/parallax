// Demo 6, the lunar eclipse: the module's own logic, pure (no DOM, no three.js), so the readouts, the tiles and the chips can be tested against core.
// The maths is all in core (eclipse.ts for the shadow and the contacts, eclipses.ts for the catalogue, moon.ts for the Moon's sight frame, flat.ts for the flat
// model); this file picks which eclipse and which observers, and turns the numbers into what the panel prints.
import type { FlatParams, LatLon, MoonView, PhotoRecord } from "../../contracts/core";
import { contactsAtEnlargements, contactsFor, shadowAt, shadowOnMoon, umbralCoverage, ENLARGEMENT_RANGE, type ComputedContacts, type EclipseStage, type ShadowOnMoon } from "../../core/eclipse";
import { DEFAULT_OBSERVERS, LUNAR_ECLIPSES, OBSERVER_PRESETS, contactMs, eclipseById, greatestMs, type ContactName, type LunarEclipse } from "../../core/eclipses";
import { refractionDeg } from "../../core/astro";
import { flatSunView } from "../../core/flat";
import { DEG } from "../../core/geo";
import { flatMoonView, moonView } from "../../core/moon";
import { fmtLocal } from "../../app/shared";
import { gateOf } from "../../app/flatGate";

export const DEFAULT_ECLIPSE_ID = "2025-09-07";
export const MAX_OBSERVERS = 4;
const MIN = 60_000;
/** The clock runs from this long before P1 to this long after P4. */
export const WINDOW_MARGIN_MS = 30 * MIN;

export interface Observer {
  id: string;
  name: string;
  lat: number;
  lon: number;
  timezone: string;
}

export const presetObserver = (id: string): Observer | null => {
  const p = OBSERVER_PRESETS.find((o) => o.id === id);
  return p ? { id: p.id, name: p.name, lat: p.lat, lon: p.lon, timezone: p.timezone } : null;
};

export const defaultObservers = (): Observer[] => DEFAULT_OBSERVERS.map((id) => presetObserver(id)).filter((o): o is Observer => o !== null);

/** Adds an observer (a preset or a picked place), up to four; the same id twice is ignored. */
export function addObserver(list: readonly Observer[], o: Observer): Observer[] {
  if (list.length >= MAX_OBSERVERS || list.some((x) => x.id === o.id)) return [...list];
  return [...list, o];
}
export const removeObserver = (list: readonly Observer[], id: string): Observer[] => (list.length <= 1 ? [...list] : list.filter((o) => o.id !== id));

/* ------------------------------------------------------------------ the eclipse and its clock window */

export const eclipses = (): readonly LunarEclipse[] => LUNAR_ECLIPSES;
export const eclipseOrDefault = (id: string): LunarEclipse => eclipseById(id) ?? eclipseById(DEFAULT_ECLIPSE_ID) ?? LUNAR_ECLIPSES[0]!;

export const eclipseWindow = (e: LunarEclipse): { fromMs: number; toMs: number } => {
  const p1 = contactMs(e, "P1") ?? greatestMs(e) - 3 * 3_600_000;
  const p4 = contactMs(e, "P4") ?? greatestMs(e) + 3 * 3_600_000;
  return { fromMs: p1 - WINDOW_MARGIN_MS, toMs: p4 + WINDOW_MARGIN_MS };
};

export const clampToWindow = (e: LunarEclipse, ms: number): number => {
  const w = eclipseWindow(e);
  return Math.min(w.toMs, Math.max(w.fromMs, ms));
};

export const eclipseLabel = (e: LunarEclipse): string => {
  const d = new Date(`${e.id}T12:00:00Z`);
  const date = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(d);
  return `${date}, ${e.type}`;
};

/* ------------------------------------------------------------------ contacts: NASA's list beside ours */

export type ChipKey = ContactName | "Greatest";
export const CHIP_ORDER: readonly ChipKey[] = ["P1", "U1", "U2", "Greatest", "U3", "U4", "P4"];
export const CHIP_NAMES: Record<ChipKey, string> = {
  P1: "Penumbra touches the Moon",
  U1: "Partial phase begins",
  U2: "Total phase begins",
  Greatest: "Greatest eclipse",
  U3: "Total phase ends",
  U4: "Partial phase ends",
  P4: "Penumbra leaves the Moon",
};

export interface Chip {
  key: ChipKey;
  name: string;
  /** NASA's published instant, epoch ms (UT); null when the eclipse has no such contact. */
  nasaMs: number | null;
  /** Ours, from the ephemeris at the chosen enlargement; null when the Moon never reaches it. */
  computedMs: number | null;
}

const cache = new Map<string, ComputedContacts>();
/** The computed contacts for an eclipse at an enlargement (cached: the bisection runs a few hundred shadow evaluations). */
export function computedContacts(e: LunarEclipse, enlargement: number): ComputedContacts {
  const k = `${e.id}|${enlargement}`;
  let c = cache.get(k);
  if (!c) {
    c = contactsFor(e, { enlargement });
    cache.set(k, c);
    if (cache.size > 64) cache.delete(cache.keys().next().value as string);
  }
  return c;
}

export function chipsFor(e: LunarEclipse, enlargement: number): Chip[] {
  const c = computedContacts(e, enlargement);
  const out: Chip[] = [];
  for (const key of CHIP_ORDER) {
    const nasaMs = key === "Greatest" ? greatestMs(e) : contactMs(e, key);
    const computedMs = key === "Greatest" ? c.greatestMs : (c.contactsMs[key] ?? null);
    if (nasaMs === null && computedMs === null) continue;
    out.push({ key, name: CHIP_NAMES[key], nasaMs, computedMs });
  }
  return out;
}

/** The same table at 0, 1 and 2 per cent: how much the published times depend on the convention (the Methods page prints it too). */
export const enlargementTable = (e: LunarEclipse): ReturnType<typeof contactsAtEnlargements> => contactsAtEnlargements(e);

/** Seconds as "1 h 22 min 06 s" (or "27 min 06 s"). */
export function durationText(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const two = (n: number): string => String(n).padStart(2, "0");
  return h > 0 ? `${h} h ${two(m)} min ${two(r)} s` : `${m} min ${two(r)} s`;
}

/** Duration of totality: NASA's printed value and ours (U3 minus U2); null when the eclipse is not total. */
export function totalityDuration(e: LunarEclipse, enlargement: number): { nasaSeconds: number | null; computedSeconds: number | null } {
  const c = computedContacts(e, enlargement);
  const u2 = c.contactsMs.U2;
  const u3 = c.contactsMs.U3;
  return { nasaSeconds: e.durationsSeconds.total, computedSeconds: u2 !== undefined && u3 !== undefined ? (u3 - u2) / 1000 : null };
}

/* ------------------------------------------------------------------ what each observer sees at one instant */

export const STAGE_TEXT: Record<EclipseStage, string> = { none: "No eclipse yet", penumbral: "Penumbral", partial: "Partial", total: "Total" };

export interface TileNumbers {
  observer: Observer;
  /** The Moon as this observer sees it, in the active model (the globe's, or the flat model's own Moon). */
  view: MoonView;
  /** The globe model's shadow on the Moon's disc in this observer's sight frame; null on the flat model, whose sources state no shadow. */
  shadow: ShadowOnMoon | null;
  /** Share of the Moon's disc inside the umbra, 0 to 1 (globe only). */
  coverage: number;
  stage: EclipseStage;
  /** The top of the Moon's disc is above the horizon as seen (standard refraction on the globe model, which is what lifts it at a selenelion). On the flat model, the centre is above. */
  moonUp: boolean;
  /** Geometric altitude of the Moon's centre minus nothing: `view.altDeg`. Apparent altitude of the top of the disc (centre + refraction + semi-diameter), globe only. */
  topApparentAltDeg: number | null;
}

export function tileAt(obs: Observer, epochMs: number, model: "globe" | "flat", flat: FlatParams, enlargement: number, deltaTSeconds?: number): TileNumbers {
  const at: LatLon = { lat: obs.lat, lon: obs.lon };
  const params = deltaTSeconds === undefined ? { enlargement } : { enlargement, deltaTSeconds };
  if (model === "flat") {
    const view = flatMoonView(at, epochMs, flat, null);
    return { observer: obs, view, shadow: null, coverage: 0, stage: "none", moonUp: view.altDeg > 0, topApparentAltDeg: null };
  }
  const view = moonView(at, epochMs);
  const shadow = shadowOnMoon(at, epochMs, params);
  const top = view.altDeg + refractionDeg(view.altDeg) + view.angularDiameterDeg / 2;
  return {
    observer: obs,
    view,
    shadow,
    coverage: umbralCoverage(shadow.centreDistance, shadow.umbraRadius),
    stage: shadow.stage,
    moonUp: top >= 0,
    topApparentAltDeg: top,
  };
}

export const localTime = (ms: number, tz: string): string => fmtLocal(ms, tz, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
export const localClock = (ms: number, tz: string): string => fmtLocal(ms, tz, { hour: "2-digit", minute: "2-digit", hour12: false });
export const utcClock = (ms: number): string => fmtLocal(ms, "UTC", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });

/** What the eclipse looks like from the Moon-above-the-horizon point of view, in words ("seen from moonrise", "to moonset"), at P1 and P4. */
export function riseSetNote(obs: Observer, e: LunarEclipse): string {
  const p1 = contactMs(e, "P1");
  const p4 = contactMs(e, "P4");
  if (p1 === null || p4 === null) return "";
  const at: LatLon = { lat: obs.lat, lon: obs.lon };
  const upAtStart = moonView(at, p1).altDeg > 0;
  const upAtEnd = moonView(at, p4).altDeg > 0;
  if (upAtStart && upAtEnd) return "The Moon is up for the whole eclipse.";
  if (!upAtStart && !upAtEnd) {
    // up at some point in between?
    for (let t = p1; t <= p4; t += 10 * MIN) if (moonView(at, t).altDeg > 0) return "The Moon is below the horizon at the start and the end, and up for part of it.";
    return "The Moon is below the horizon for the whole eclipse.";
  }
  return upAtStart ? "The Moon sets during the eclipse." : "The Moon rises during the eclipse.";
}

/* ------------------------------------------------------------------ the globe model's readouts for one instant */

export interface ShadowReadout {
  stage: EclipseStage;
  umbralMagnitude: number;
  penumbralMagnitude: number;
  /** The umbra's width in Moon diameters (its radius over the Moon's radius: 2.73 on 2025-09-07 at the default). */
  umbraMoonDiameters: number;
  penumbraMoonDiameters: number;
  umbraRadiusKm: number;
}

export function shadowReadout(epochMs: number, enlargement: number, deltaTSeconds?: number): ShadowReadout {
  const s = shadowAt(epochMs, deltaTSeconds === undefined ? { enlargement } : { enlargement, deltaTSeconds });
  return {
    stage: s.stage,
    umbralMagnitude: s.umbralMagnitude,
    penumbralMagnitude: s.penumbralMagnitude,
    umbraMoonDiameters: s.umbraRadiusMoonRadii,
    penumbraMoonDiameters: s.penumbraRadiusMoonRadii,
    umbraRadiusKm: s.umbraRadiusKm,
  };
}

/** The umbra's width in Moon diameters at greatest eclipse of every catalogued eclipse: it varies with the Moon's distance. */
export function umbraAcrossEclipses(enlargement: number): { id: string; type: string; moonDiameters: number }[] {
  return LUNAR_ECLIPSES.map((e) => ({ id: e.id, type: e.type, moonDiameters: shadowReadout(greatestMs(e), enlargement, e.deltaTSeconds).umbraMoonDiameters }));
}

/* ------------------------------------------------------------------ the flat model: only what it states */

const angleBetween = (az1: number, alt1: number, az2: number, alt2: number): number => {
  const a1 = alt1 * DEG;
  const a2 = alt2 * DEG;
  const c = Math.sin(a1) * Math.sin(a2) + Math.cos(a1) * Math.cos(a2) * Math.cos((az1 - az2) * DEG);
  return (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
};

export interface FlatPositions {
  sunAltDeg: number;
  sunAzDeg: number;
  moonAltDeg: number;
  moonAzDeg: number;
  /** Angle between the flat model's Sun and Moon as this observer sees them. */
  sunMoonDeg: number;
}

/** Where the flat model's own Sun and Moon are for one observer at one instant: the only numbers its sources let us compute (no shadow geometry is stated). */
export function flatPositions(obs: Observer, epochMs: number, flat: FlatParams): FlatPositions | null {
  // D71: no numbers where the matrix does not place the Sun or the Moon on this map (bi-polar)
  if (!gateOf(flat.model, "sun").shows || !gateOf(flat.model, "moon").shows) return null;
  const at: LatLon = { lat: obs.lat, lon: obs.lon };
  const s = flatSunView(at, epochMs, flat);
  const m = flatMoonView(at, epochMs, flat, null);
  return { sunAltDeg: s.altDeg, sunAzDeg: s.azDeg, moonAltDeg: m.altDeg, moonAzDeg: m.azDeg, sunMoonDeg: angleBetween(s.azDeg, s.altDeg, m.azDeg, m.altDeg) };
}

/* ------------------------------------------------------------------ colour of totality (an illustration, labelled as one) */

export const DANJON_RANGE = Object.freeze({ min: 0, max: 4, default: 2, step: 0.1 });
export const DANJON_WORDS: readonly string[] = ["Very dark, the Moon almost invisible", "Dark grey or brownish", "Deep red or rust, brighter at the umbra's edge", "Brick red, often with a bright rim", "Copper-red or orange, very bright"];
const CORE: readonly (readonly [number, number, number])[] = [[0.03, 0.02, 0.02], [0.12, 0.06, 0.05], [0.32, 0.12, 0.07], [0.55, 0.22, 0.1], [0.85, 0.45, 0.2]];
const RIM: readonly (readonly [number, number, number])[] = [[0.1, 0.07, 0.06], [0.28, 0.15, 0.1], [0.65, 0.35, 0.18], [0.85, 0.55, 0.28], [1.0, 0.75, 0.45]];

/** The colour at the middle of the umbra and at its edge for a Danjon value 0 to 4 (linear between the five steps). An illustration, not a prediction. */
export function danjonColours(L: number): { core: [number, number, number]; rim: [number, number, number] } {
  const x = Math.min(DANJON_RANGE.max, Math.max(DANJON_RANGE.min, L));
  const i = Math.min(3, Math.floor(x));
  const f = x - i;
  const mix = (t: readonly (readonly [number, number, number])[]): [number, number, number] => [0, 1, 2].map((c) => t[i]![c]! * (1 - f) + t[i + 1]![c]! * f) as [number, number, number];
  return { core: mix(CORE), rim: mix(RIM) };
}

/* ------------------------------------------------------------------ photographs */

export const eclipsePhotos = (all: readonly PhotoRecord[]): PhotoRecord[] => all.filter((p) => p.demo === "lunar-eclipse");

/** Photos of the chosen eclipse first, then the others. */
export function photosFor(all: readonly PhotoRecord[], eclipseId: string): { ordered: PhotoRecord[]; count: number } {
  const mine = eclipsePhotos(all).filter((p) => p.eclipseId === eclipseId);
  const rest = eclipsePhotos(all).filter((p) => p.eclipseId !== eclipseId);
  return { ordered: [...mine, ...rest], count: mine.length };
}

export interface PhotoPrediction {
  eclipse: LunarEclipse;
  place: string;
  /** At greatest eclipse, from the photographer's stated place. */
  moonAltDeg: number;
  moonAzDeg: number;
  moonUp: boolean;
  stage: EclipseStage;
  umbraMoonDiameters: number;
  localTime: string | null;
}

/** What the globe model gives for the place and eclipse a photograph states. A photo with no stated eclipse or place gets none. The photograph states no time, so greatest eclipse is used. */
export function photoPrediction(p: PhotoRecord, enlargement: number, timezoneOf?: (lat: number, lon: number) => string | null): PhotoPrediction | null {
  if (!p.eclipseId || typeof p.lat !== "number" || typeof p.lon !== "number") return null;
  const e = eclipseById(p.eclipseId);
  if (!e) return null;
  const t = greatestMs(e);
  const v = moonView({ lat: p.lat, lon: p.lon }, t);
  const r = shadowReadout(t, enlargement, e.deltaTSeconds);
  const tz = timezoneOf?.(p.lat, p.lon) ?? null;
  return { eclipse: e, place: p.place ?? "the stated place", moonAltDeg: v.altDeg, moonAzDeg: v.azDeg, moonUp: v.altDeg > 0, stage: r.stage, umbraMoonDiameters: r.umbraMoonDiameters, localTime: tz ? localTime(t, tz) : null };
}

export { ENLARGEMENT_RANGE };
