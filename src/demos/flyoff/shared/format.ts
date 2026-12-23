// Demo 9, shared formatting: the words and numbers the panel and the picture print (one place, so the canvas and the readouts cannot disagree: every number on the canvas is also in the DOM, 6.13.1).

/** A number to n significant figures, no exponent for the ranges the demo shows. */
import { fmtKm, fmtKmh } from "../../../app/units";

/** A distance in km written in the chosen unit (km or miles): one decimal under 10, none above. */
export const kmText = (km: number): string => fmtKm(km, Math.abs(km) < 10 && km !== Math.round(km) ? 1 : 0);

export function sig(x: number, n = 3): string {
  if (!Number.isFinite(x)) return "\u2014";
  if (x === 0) return "0";
  const a = Math.abs(x);
  if (a >= 1e-3 && a < 1e6) {
    const d = Math.max(0, n - 1 - Math.floor(Math.log10(a)));
    return x.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: Math.min(d, 8) });
  }
  return x.toExponential(Math.max(0, n - 1)).replace("e+", "e").replace("e", " \u00d7 10^");
}

/** The length of a day: "23 h 56 min", "84.5 min", "45 s". */
export function dayLengthText(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "does not turn";
  if (seconds >= 7200) {
    const m = Math.round(seconds / 60);
    const h = Math.floor(m / 60);
    return `${h.toLocaleString("en-US")} h ${String(m % 60)} min`;
  }
  if (seconds >= 120) return `${sig(seconds / 60, 3)} min`;
  return `${sig(seconds, 3)} s`;
}

/** "1 in 290": two significant figures (the rounding rule of 6.13.2). Infinity: "none". */
export function oneInText(share: number): string {
  if (!(share > 1e-9)) return "none"; // float noise at the pole counts as none
  if (share >= 1 - 1e-9) return "all of it"; // only when it really cancels all of it
  if (share >= 0.05) return percentText(share); // "1 in N" only reads well for a small share
  const n = 1 / share;
  const e = Math.floor(Math.log10(n));
  const step = 10 ** Math.max(0, e - 1);
  return `1 in ${(Math.round(n / step) * step).toLocaleString("en-US")}`;
}

/** A share (0 to 1) as a percent with two significant figures: "0.35 percent". */
export function percentText(share: number): string {
  const p = share * 100;
  if (Math.abs(p) < 1e-9) return "0%"; // float noise is none
  if (p >= 99 && p < 100 - 1e-9) return `${Math.floor(p * 100) / 100}%`; // never "100%" below all of it
  return `${sig(p, 2)}%`;
}

/** m/s and km/h: "465 m/s (1,674 km/h)". */
export function speedText(ms: number): string {
  const kmh = ms * 3.6;
  const d = Math.abs(ms) >= 100 ? 0 : 1;
  return `${ms.toLocaleString("en-US", { maximumFractionDigits: d })} m/s (${fmtKmh(kmh, 0)})`;
}

/** An acceleration, m/s^2, three significant figures, as a plain number: "0.0339". */
export function accelText(a: number): string {
  if (Math.abs(a) < 1e-9) return "0"; // float noise is none
  return sig(a, 3);
}

/** A multiple: "1\u00d7", "17\u00d7", "0.35\u00d7". */
export function multText(m: number): string {
  if (m === 0) return "0\u00d7";
  return `${m >= 10 ? sig(m, 3) : m >= 1 ? sig(m, 3) : sig(m, 2)}\u00d7`;
}

/** A length in metres, chosen unit: "1.02 mm", "7.1 cm", "2.05 m", "949 m", "8.4 km". */
export function lengthText(m: number): string {
  const a = Math.abs(m);
  if (a < 1e-9) return "0 m"; // below a nanometre is none
  if (a < 1e-2) return `${sig(m * 1000, 3)} mm`;
  if (a < 1) return `${sig(m * 100, 3)} cm`;
  if (a < 1000) return `${sig(m, 3)} m`;
  return kmText(m / 1000);
}

export const DEG = Math.PI / 180;
