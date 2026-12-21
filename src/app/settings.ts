import type { QualityTier } from "../contracts/app";
import type { FlatModelId } from "../contracts/core";
import { parseFlatModel } from "../core/flat-models";
import { LENS_DEFAULT_DEG, LENS_MAX_DEG, LENS_MIN_DEG } from "../core/lens";
import { MATCH_LAT_MAX_DEG, MATCH_LAT_MIN_DEG } from "../core/disc-scale";
import { parseUnits, type Units } from "../core/units";

// Settings live in localStorage under one versioned key. Nothing personal. A poisoned or old value falls back to defaults field by field.

export type MapStyle = "lines" | "satellite";

/** How distances and speeds are written: kilometres or miles (the type lives with Karan's helpers in core/units.ts). */
export type { Units };

/** Which names are drawn in the sky. */
export interface LabelPrefs {
  moon: boolean;
  cities: boolean;
  place: boolean;
  terminator: boolean;
  sun: boolean;
  polaris: boolean;
  sigma: boolean;
  cross: boolean;
}

export interface Settings {
  music: number;
  sfx: number;
  /** Master mute, remembered. Silences everything without moving the sliders. A first visit is muted: the bead is how sound is turned on. */
  muted: boolean;
  /** Shuffle in the music player. On (the default): the title loops Main Title and the demos shuffle the other tracks. Off: the track the listener chose plays on, in list order, whatever the screen. Remembered. */
  shuffle: boolean;
  /** The lens: horizontal field of view in degrees (10 to 180), shared by every demo. Default is the 50 mm "natural view". */
  lensFovDeg: number;
  /** "auto" follows the operating system; "reduced" forces calm motion; "full" forces full motion. */
  motion: "auto" | "reduced" | "full";
  quality: QualityTier;
  /** The map drawn on the globe and the disc. */
  mapStyle: MapStyle;
  labels: LabelPrefs;
  /** Kilometres or miles, for every readout, the flat-model parameters and Flights distances and speeds. Default kilometres. */
  units: Units;
  /**
   * The flat model's disc scale (ARCHITECTURE 6.10, D56): the match latitude, -75 to 90, shared by every module that draws the disc.
   * null = never chosen, so each screen starts from its own default (D58); the first change anywhere sets it for all screens. Reset returns it to null.
   */
  matchLatDeg: number | null;
  /** Which flat map the flat side of every module uses (ARCHITECTURE 6.11, D60). An unknown or missing value is the monopole disc. */
  flatModel: FlatModelId;
}

export const DEFAULT_LABELS: Readonly<LabelPrefs> = { moon: true, cities: true, place: true, terminator: true, sun: true, polaris: true, sigma: true, cross: true };
export const DEFAULT_SETTINGS: Readonly<Settings> = { music: 0.5, sfx: 0.6, muted: true, shuffle: true, lensFovDeg: LENS_DEFAULT_DEG, motion: "auto", quality: "balanced", mapStyle: "lines", labels: { ...DEFAULT_LABELS }, units: "km", matchLatDeg: null, flatModel: "monopole" };
const KEY = "parallax:settings:v1";

const num01 = (v: unknown, d: number): number => (typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);
const bool = (v: unknown, d: boolean): boolean => (typeof v === "boolean" ? v : d);

/** An old blob without the field, a non-number or an out-of-range value is "never chosen". */
export const parseMatchLat = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v >= MATCH_LAT_MIN_DEG && v <= MATCH_LAT_MAX_DEG ? v : null);

export function parseSettings(raw: string | null): Settings {
  const fresh = (): Settings => ({ ...DEFAULT_SETTINGS, labels: { ...DEFAULT_LABELS } });
  if (!raw) return fresh();
  let o: unknown;
  try {
    o = JSON.parse(raw);
  } catch {
    return fresh();
  }
  if (typeof o !== "object" || o === null) return fresh();
  const r = o as Record<string, unknown>;
  const l = typeof r["labels"] === "object" && r["labels"] !== null ? (r["labels"] as Record<string, unknown>) : {};
  return {
    music: num01(r["music"], DEFAULT_SETTINGS.music),
    sfx: num01(r["sfx"], DEFAULT_SETTINGS.sfx),
    muted: bool(r["muted"], DEFAULT_SETTINGS.muted),
    shuffle: bool(r["shuffle"], DEFAULT_SETTINGS.shuffle),
    lensFovDeg: typeof r["lensFovDeg"] === "number" && Number.isFinite(r["lensFovDeg"]) && r["lensFovDeg"] >= LENS_MIN_DEG && r["lensFovDeg"] <= LENS_MAX_DEG ? r["lensFovDeg"] : LENS_DEFAULT_DEG,
    motion: r["motion"] === "reduced" || r["motion"] === "full" || r["motion"] === "auto" ? r["motion"] : "auto",
    quality: r["quality"] === "low" || r["quality"] === "high" || r["quality"] === "balanced" ? r["quality"] : "balanced",
    mapStyle: r["mapStyle"] === "satellite" ? "satellite" : "lines",
    units: parseUnits(r["units"]),
    matchLatDeg: parseMatchLat(r["matchLatDeg"]),
    flatModel: parseFlatModel(r["flatModel"]),
    labels: {
      moon: bool(l["moon"], DEFAULT_LABELS.moon),
      cities: bool(l["cities"], DEFAULT_LABELS.cities),
      place: bool(l["place"], DEFAULT_LABELS.place),
      terminator: bool(l["terminator"], DEFAULT_LABELS.terminator),
      sun: bool(l["sun"], DEFAULT_LABELS.sun),
      polaris: bool(l["polaris"], DEFAULT_LABELS.polaris),
      sigma: bool(l["sigma"], DEFAULT_LABELS.sigma),
      cross: bool(l["cross"], DEFAULT_LABELS.cross),
    },
  };
}

/** `fov=` in the link (query or hash query): a lens value for this visit only. Anything outside 10 to 180 degrees, or not a number, is ignored. */
export function lensFromLink(search: string, hash: string): number | null {
  const q = hash.includes("?") ? hash.slice(hash.indexOf("?") + 1) : "";
  const raw = new URLSearchParams(search).get("fov") ?? new URLSearchParams(q).get("fov");
  if (raw === null || !/^\d{1,3}(\.\d+)?$/.test(raw.trim())) return null;
  const v = Number(raw);
  return v >= LENS_MIN_DEG && v <= LENS_MAX_DEG ? v : null;
}

export function loadSettings(): Settings {
  try {
    return parseSettings(localStorage.getItem(KEY));
  } catch {
    return parseSettings(null); // storage blocked
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage blocked or full: settings simply do not persist */
  }
}

// One shared copy for the whole page, so the shell and the demos never overwrite each other's changes.
let current: Settings | null = null;
export const currentSettings = (): Settings => (current ??= loadSettings());
export function updateSettings(patch: Partial<Settings>): Settings {
  current = { ...currentSettings(), ...patch };
  saveSettings(current);
  return current;
}
export function setLabelPref(key: keyof LabelPrefs, value: boolean): void {
  updateSettings({ labels: { ...currentSettings().labels, [key]: value } });
}

/** The Settings sheet's Labels switch: every label on or off at once. The per-demo chips still work and are seeded from this. */
export function allLabels(on: boolean): LabelPrefs {
  return Object.fromEntries(Object.keys(DEFAULT_LABELS).map((k) => [k, on])) as unknown as LabelPrefs;
}

/** "all" when every label is on, "none" when every label is off, "mixed" otherwise (some switched off in a demo). */
export function labelsState(l: LabelPrefs): "all" | "none" | "mixed" {
  const v = Object.values(l);
  return v.every(Boolean) ? "all" : v.some(Boolean) ? "mixed" : "none";
}

/** Reset all settings to their defaults. The sound choice (muted or not) is left alone: Reset never switches the music on. */
export function resetSettings(): Settings {
  const keepMuted = currentSettings().muted;
  current = { ...DEFAULT_SETTINGS, labels: { ...DEFAULT_LABELS }, muted: keepMuted };
  saveSettings(current);
  return current;
}
