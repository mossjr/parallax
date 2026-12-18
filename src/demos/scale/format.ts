// Demo 7, "A sense of scale": numbers in words, with the Units setting (km or miles) applied at the display edge. The values come from core/scale.ts; this only formats them.
// Heights and lengths under a kilometre keep metres in both settings (the cited figures are metric); from a kilometre up the Units setting decides. Pure.
import { lengthText, quantityText, type FactText, type Quantity } from "../../core/scale";
import { KM_PER_MILE, type Units } from "../../core/units";

const FT_PER_M = 3.280839895;
const group = (n: number): string => Math.round(n).toLocaleString("en-US");
const trimZeros = (s: string): string => (s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s);

/** A length in metres, in the person's units: metres below a kilometre, then km or miles. */
export function lengthIn(m: number, units: Units): string {
  const a = Math.abs(m);
  if (units === "km" || a < 1000) return lengthText(m);
  const mi = m / 1000 / KM_PER_MILE;
  const v = Math.abs(mi);
  return `${v >= 100 ? group(mi) : trimZeros(mi.toPrecision(v >= 10 ? 4 : 3))} mi`;
}

export function quantityIn(q: Quantity, units: Units): string {
  return q.kind === "m" ? lengthIn(q.value, units) : quantityText(q);
}

/** A fact sentence with every length in the person's units. */
export function factIn(f: FactText, units: Units): string {
  return f.template.replace(/\{(\w+)\}/g, (_, k: string) => {
    const q = f.quantities[k];
    return q ? quantityIn(q, units) : "";
  });
}

/** Feet in brackets, for the steps whose cited figure is in feet (the airliner, Concorde and the jump). */
export const feetText = (m: number): string => `${group(m * FT_PER_M)} ft`;
export const FEET_STEPS: ReadonlySet<string> = new Set(["airliner", "concorde", "jump"]);

/** "Step 9 of 17: An airliner at cruise, 10.7 km" for aria-valuetext. */
export const stepValueText = (index: number, count: number, label: string, sizeText: string): string => `Step ${index + 1} of ${count}: ${label}, ${sizeText}`;

/** A pixel size in words: a drop under a pixel is said so. */
export function pixelsText(px: number): string {
  if (!Number.isFinite(px)) return "";
  if (px < 0.001) return "far less than a pixel";
  if (px < 0.1) return `${px.toFixed(3)} px, under a pixel`;
  if (px < 1) return `${px.toFixed(2)} px, under a pixel`;
  return px >= 10 ? `${Math.round(px)} px` : `${px.toFixed(1)} px`;
}

/** An angle: degrees from a tenth of a degree, else arc minutes, else arc seconds. */
export function angleText(deg: number): string {
  if (deg >= 0.1) return `${trimZeros(deg.toFixed(deg < 10 ? 2 : 1))}\u00b0`;
  const arcmin = deg * 60;
  if (arcmin >= 0.1) return `${arcmin.toFixed(2)}\u2032`;
  return `${(arcmin * 60).toFixed(1)}\u2033`;
}
