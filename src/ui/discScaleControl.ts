import type { SharedState, Store } from "../contracts/app";
import { DISC_SCALE_PRESETS, MATCH_LAT_MAX_DEG, MATCH_LAT_MIN_DEG, clampMatchLat, discScaleReadout } from "../core/disc-scale";
import type { DiscScaleBinding } from "../app/discScale";
import { fmtKm } from "../app/units";
import { el, nextId } from "./dom";

/**
 * The disc scale control (ARCHITECTURE 6.10.5): one shared, stated assumption for every module that draws the flat disc.
 * A slider by latitude (the "match latitude": where the disc's east-west distances equal the globe's), four preset buttons, a reset and the figures it implies.
 * Used in every flat-capable demo's "Model parameters" and in the Settings sheet; both read and write the same shared value, so they stay in step.
 * Text only through textContent.
 */

export interface DiscScaleControlOptions {
  state: Store<SharedState>;
  binding: DiscScaleBinding;
}

/** "North Pole", "45° N", "Equator", "45° S". */
export function matchLatText(deg: number): string {
  const d = Math.round(deg * 10) / 10;
  if (d >= 90) return "North Pole";
  if (d === 0) return "Equator";
  return `${Math.abs(d)}\u00b0 ${d > 0 ? "N" : "S"}`;
}

const factor = (v: number): string => `\u00d7${v.toFixed(2)}`;

/** The readout lines for a match latitude, in the chosen units (pure: the tests read these). */
export function discScaleLines(matchLatDeg: number, place: { lat: number; lon: number } | null, lightRadiusKm: number): { label: string; value: string }[] {
  const r = discScaleReadout(matchLatDeg, place, lightRadiusKm);
  const out = [
    { label: "Disc radius", value: fmtKm(r.discRadiusKm, 0) },
    { label: "Equator ring", value: `${fmtKm(r.equatorRingKm, 0)} (globe ${fmtKm(r.globeEquatorKm, 0)})` },
  ];
  if (r.eastWestFactorAt !== null) out.push({ label: "East\u2013west at your place", value: factor(r.eastWestFactorAt) });
  out.push({ label: "North\u2013south", value: factor(r.northSouthFactor) });
  out.push({ label: "Lit circle on this disc", value: fmtKm(r.litCircleKm, 0) });
  return out;
}

export function mountDiscScaleControl(host: HTMLElement, o: DiscScaleControlOptions): { dispose(): void; root: HTMLElement } {
  const { state, binding } = o;
  const idSlider = nextId("ds-r");
  const label = el("label", { class: "ds-label", for: idSlider, text: "Disc scale (assumed): match latitude" });
  const val = el("output", { class: "ds-val", for: idSlider });
  const range = el("input", { class: "st-range ds-range", id: idSlider, type: "range", min: MATCH_LAT_MIN_DEG, max: MATCH_LAT_MAX_DEG, step: 1, "aria-describedby": `${idSlider}-note` });
  const presets = el("div", { class: "chips ds-presets", role: "group", "aria-label": "Disc scale presets" });
  const buttons = DISC_SCALE_PRESETS.map((p) => {
    const b = el("button", { class: "chip-btn place-chip ds-preset", type: "button", text: p.label, "aria-pressed": "false" });
    b.addEventListener("click", () => binding.choose(p.matchLatDeg));
    presets.append(b);
    return b;
  });
  const rows = el("dl", { class: "ds-rows" });
  const reset = el("button", { class: "btn btn-ghost ds-reset", type: "button", text: "Reset disc scale" });
  reset.addEventListener("click", () => binding.reset());
  const note = el("p", { id: `${idSlider}-note`, class: "st-note ds-note", text: "No flat-model source gives the disc's scale, so it is an assumption you can change. Only the map scales: heights and sizes stay as stated." });
  const root = el("div", { class: "ds" }, label, el("div", { class: "ds-slider" }, range, val), presets, rows, reset, note);

  const paint = (): void => {
    const s = state.get();
    const lat = clampMatchLat(s.flat.matchLatDeg ?? binding.resolved());
    range.value = String(lat);
    range.style.setProperty("--v", `${((lat - MATCH_LAT_MIN_DEG) / (MATCH_LAT_MAX_DEG - MATCH_LAT_MIN_DEG)) * 100}%`);
    const text = matchLatText(lat);
    val.textContent = text;
    range.setAttribute("aria-valuetext", `${text}, match latitude`);
    DISC_SCALE_PRESETS.forEach((p, i) => buttons[i]!.setAttribute("aria-pressed", String(Math.abs(p.matchLatDeg - lat) < 0.5)));
    rows.replaceChildren();
    for (const l of discScaleLines(lat, s.place, s.flat.lightRadiusKm)) rows.append(el("div", { class: "ds-row" }, el("dt", { text: l.label }), el("dd", { text: l.value })));
    reset.disabled = !binding.chosen();
  };
  range.addEventListener("input", () => binding.choose(Number(range.value)));
  paint();
  host.append(root);
  const off = state.subscribe((n, p) => {
    if (n.flat.matchLatDeg !== p.flat.matchLatDeg || n.flat.lightRadiusKm !== p.flat.lightRadiusKm || n.place !== p.place) paint();
  });
  // Reset-all in Settings can change the persisted value without the store moving (the screen default already matched): repaint when the control is touched
  root.addEventListener("focusin", paint);
  return {
    root,
    dispose() {
      off();
      root.remove();
    },
  };
}
