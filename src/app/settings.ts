import type { QualityTier } from "../contracts/app";

// Settings live in localStorage under one versioned key. Nothing personal. A poisoned or old value falls back to defaults field by field.

export type MapStyle = "lines" | "satellite";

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
  /** Master mute, remembered. Silences everything without moving the sliders. */
  muted: boolean;
  /** "auto" follows the operating system; "reduced" forces calm motion; "full" forces full motion. */
  motion: "auto" | "reduced" | "full";
  quality: QualityTier;
  /** The map drawn on the globe and the disc. */
  mapStyle: MapStyle;
  labels: LabelPrefs;
}

export const DEFAULT_LABELS: Readonly<LabelPrefs> = { moon: true, cities: true, place: true, terminator: true, sun: true, polaris: true, sigma: true, cross: true };
export const DEFAULT_SETTINGS: Readonly<Settings> = { music: 0.5, sfx: 0.6, muted: false, motion: "auto", quality: "balanced", mapStyle: "lines", labels: { ...DEFAULT_LABELS } };
const KEY = "parallax:settings:v1";

const num01 = (v: unknown, d: number): number => (typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);
const bool = (v: unknown, d: boolean): boolean => (typeof v === "boolean" ? v : d);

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
    muted: bool(r["muted"], false),
    motion: r["motion"] === "reduced" || r["motion"] === "full" || r["motion"] === "auto" ? r["motion"] : "auto",
    quality: r["quality"] === "low" || r["quality"] === "high" || r["quality"] === "balanced" ? r["quality"] : "balanced",
    mapStyle: r["mapStyle"] === "satellite" ? "satellite" : "lines",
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
