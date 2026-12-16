import type { QualityTier } from "../contracts/app";

// Settings live in localStorage under one versioned key. Nothing personal. A poisoned or old value falls back to defaults field by field.

export interface Settings {
  music: number;
  sfx: number;
  /** "auto" follows the operating system; "reduced" forces calm motion; "full" forces full motion. */
  motion: "auto" | "reduced" | "full";
  quality: QualityTier;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = { music: 0.5, sfx: 0.6, motion: "auto", quality: "balanced" };
const KEY = "parallax:settings:v1";

const num01 = (v: unknown, d: number): number => (typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);

export function parseSettings(raw: string | null): Settings {
  if (!raw) return { ...DEFAULT_SETTINGS };
  let o: unknown;
  try {
    o = JSON.parse(raw);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
  if (typeof o !== "object" || o === null) return { ...DEFAULT_SETTINGS };
  const r = o as Record<string, unknown>;
  return {
    music: num01(r["music"], DEFAULT_SETTINGS.music),
    sfx: num01(r["sfx"], DEFAULT_SETTINGS.sfx),
    motion: r["motion"] === "reduced" || r["motion"] === "full" || r["motion"] === "auto" ? r["motion"] : "auto",
    quality: r["quality"] === "low" || r["quality"] === "high" || r["quality"] === "balanced" ? r["quality"] : "balanced",
  };
}

export function loadSettings(): Settings {
  try {
    return parseSettings(localStorage.getItem(KEY));
  } catch {
    return { ...DEFAULT_SETTINGS }; // storage blocked
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage blocked or full: settings simply do not persist */
  }
}
