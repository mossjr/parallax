import type { Control, PanelHandle, PanelSection, SharedState, Store } from "../contracts/app";
import { DISC_MATCH_LAT_DEFAULT_DEG, isDefaultMatchLat, MATCH_LAT_MAX_DEG, MATCH_LAT_MIN_DEG, clampMatchLat, discScaleReadout, matchScale } from "../core/disc-scale";
import type { DiscScaleBinding } from "../app/discScale";
import { fmtKm, fmtKmValue } from "../app/units";
import { PERIODIC_MATCH_LAT_LIMIT_DEG, parseFlatModel } from "../core/flat-models";
import { DEG, EARTH_RADIUS_KM, clamp } from "../core/geo";
import { el, nextId } from "./dom";

/**
 * The disc scale control (ARCHITECTURE 6.10.5), to Aditya's design (docs/design/disc-scale.html): one shared, stated assumption for every module that draws the flat disc.
 *   - `discScaleSection`: the panel section "Disc scale (assumed)". It reuses the panel's marked slider (snapping, PageUp/PageDown, Alt) and adds the facts card and the reset button.
 *   - `buildDiscScaleRow`: the Settings sheet's row (View group), with the plan view and the "not set" state.
 * Both read and write the same shared value through the binding (app/discScale.ts), so they stay in step. Text only through textContent.
 */

export const DISC_SCALE_TITLE = "Disc scale (assumed)";
const ASSUMPTION = "An assumption you set: no flat-model source states how big the disc is. Match latitude is where east\u2013west distances on the disc equal the globe's.";
/** On the periodic rectangle (Aditya, F): the same control in the map\u2019s own words. The scale is cos(match latitude), so the pole is no match and the slider stops at 75\u00b0 either way. */
const RECT_ASSUMPTION =
  "An assumption you set: no flat-model source states how big the map is. This is the latitude where east\u2013west distances on the rectangle equal the globe's. On this map the poles are the top and bottom edges, so the slider stops at 75\u00b0 either way.";
const ONLY_FLAT = "Used by the flat model only. The globe model does not depend on it.";
const FOOT = "\u00d7 1 is the globe's distance. Heights and sizes stay in km as stated; only the map scales.";
/** The slider runs left to right from the pole (the disc's centre) to the limit, towards the rim. */
const SLIDER_MIN = -MATCH_LAT_MAX_DEG;
const SLIDER_MAX = -MATCH_LAT_MIN_DEG;

/** "North Pole", "45° N", "Equator", "45° S". */
export function matchLatText(deg: number): string {
  const d = Math.round(deg * 10) / 10;
  if (d >= 90) return "North Pole";
  if (d === 0) return "Equator";
  return `${Math.abs(d)}\u00b0 ${d > 0 ? "N" : "S"}`;
}

/** The slider's readout: "90° N (North Pole)", "0° (Equator)", "45° S". */
export function matchLatLong(deg: number): string {
  const d = Math.round(deg * 10) / 10;
  if (d >= 90) return "90\u00b0 N (North Pole)";
  if (d === 0) return "0\u00b0 (Equator)";
  return `${Math.abs(d)}\u00b0 ${d > 0 ? "N" : "S"}`;
}

/** The five ticks (Aditya): the four presets and the limit. */
export const DISC_SCALE_TICKS: readonly { lat: number; label: string; detail: string; emphasis?: boolean }[] = Object.freeze([
  { lat: 90, label: "N Pole", detail: "North Pole \u00b7 scale 1" },
  { lat: 45, label: "45\u00b0 N", detail: "45\u00b0 N" },
  { lat: 0, label: "Equator", detail: `Equator \u00b7 scale ${matchScale(0).toFixed(3)} (default)`, emphasis: true },
  { lat: -45, label: "45\u00b0 S", detail: "45\u00b0 S" },
  { lat: MATCH_LAT_MIN_DEG, label: `${Math.abs(MATCH_LAT_MIN_DEG)}\u00b0 S`, detail: `${Math.abs(MATCH_LAT_MIN_DEG)}\u00b0 S (the limit)` },
]);

const times = (v: number): string => `\u00d7 ${v.toFixed(2)}`;

export interface DiscFacts {
  label: string;
  value: string;
  small?: string;
}

/** The latitude the rectangle actually uses: held within 75 degrees (core/flat-models.ts), so a stored 90 N from the disc maps reads as 75 N here. */
export const rectMatchLat = (matchLatDeg: number): number => clamp(matchLatDeg, -PERIODIC_MATCH_LAT_LIMIT_DEG, PERIODIC_MATCH_LAT_LIMIT_DEG);

/** The card on the periodic rectangle: the map's width replaces the disc's radius and ring; north-south is true; east-west is cos(match latitude) against cos(your latitude). */
export function rectScaleFacts(matchLatDeg: number, o: { place?: { lat: number; lon: number } | null } = {}): DiscFacts[] {
  const lat = rectMatchLat(matchLatDeg);
  const s = Math.cos(lat * DEG);
  const globeWidth = 2 * Math.PI * EARTH_RADIUS_KM;
  const out: DiscFacts[] = [
    { label: "Map width", value: fmtKm(globeWidth * s, 0), small: `globe ${fmtKmValue(globeWidth, 0)}` },
    { label: "North\u2013south", value: times(1) },
  ];
  if (o.place) {
    const c = Math.cos(o.place.lat * DEG);
    if (c > 1e-6) out.push({ label: "East\u2013west at your place", value: times(s / c) });
  }
  return out;
}

/** The facts the card prints, in the chosen units (pure: the tests read these). `place` only where the demo has an observer; `lightRadiusKm` only in Sunrise and sunset. */
export function discScaleFacts(matchLatDeg: number, o: { place?: { lat: number; lon: number } | null; lightRadiusKm?: number | null } = {}): DiscFacts[] {
  const r = discScaleReadout(matchLatDeg, o.place ?? null, o.lightRadiusKm ?? 14153);
  const out: DiscFacts[] = [
    { label: "Disc radius", value: fmtKm(r.discRadiusKm, 0) },
    { label: "Equator ring", value: fmtKm(r.equatorRingKm, 0), small: `globe ${fmtKmValue(r.globeEquatorKm, 0)}` },
    { label: "North\u2013south", value: times(r.northSouthFactor) },
  ];
  if (o.place && r.eastWestFactorAt !== null) out.push({ label: "East\u2013west at your place", value: times(r.eastWestFactorAt) });
  if (o.lightRadiusKm != null) out.push({ label: "Lit circle on this disc", value: fmtKm(r.litCircleKm, 0), small: `${fmtKm(o.lightRadiusKm, 0)} at the pole` });
  return out;
}

/** "At the North Pole scale. On this disc: 9,010 km." (under Sunrise and sunset's Lit circle radius). */
export const litOnThisDisc = (matchLatDeg: number, lightRadiusKm: number): string => `At the North Pole scale. On this disc: ${fmtKm(discScaleReadout(matchLatDeg, null, lightRadiusKm).litCircleKm, 0)}.`;

function factsCard(facts: DiscFacts[], wide: SVGElement | null, label = "Disc at this scale"): HTMLElement {
  const dl = el("dl", { class: "ds-facts" });
  for (const f of facts) {
    const dd = el("dd", { text: f.value });
    if (f.small) dd.append(el("small", { text: f.small }));
    dl.append(el("div", { class: "ds-row" }, el("dt", { text: f.label }), dd));
  }
  const body: HTMLElement = wide ? el("div", { class: "ds-wide" }, wide as unknown as HTMLElement, dl) : dl;
  return el("div", { class: "ds-card", role: "group", "aria-label": label }, body, el("p", { class: "ds-foot", text: FOOT }));
}

/** The plan view (Settings only): the dotted disc is the North Pole size, the plain one is this scale, the dashed ring is the equator, the red ring the match latitude. */
function planView(matchLatDeg: number): SVGElement {
  const NS = "http://www.w3.org/2000/svg";
  const k = matchScale(matchLatDeg);
  const c0 = ((90 - matchLatDeg) * Math.PI) / 180;
  const mk = (attrs: Record<string, string>): SVGElement => {
    const c = document.createElementNS(NS, "circle");
    for (const [a, v] of Object.entries(attrs)) c.setAttribute(a, v);
    return c;
  };
  const svg = document.createElementNS(NS, "svg");
  const R = 40;
  const radiusKm = discScaleReadout(matchLatDeg).discRadiusKm;
  svg.setAttribute("class", "ds-prev");
  svg.setAttribute("width", "84");
  svg.setAttribute("height", "84");
  svg.setAttribute("viewBox", "0 0 84 84");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `The disc at this scale, drawn inside the default disc (dotted). Radius ${fmtKm(radiusKm, 0)}.`);
  svg.append(
    mk({ cx: "42", cy: "42", r: String(R), fill: "none", stroke: "var(--line-3)", "stroke-width": "1", "stroke-dasharray": "2 3" }),
    mk({ cx: "42", cy: "42", r: (R * k).toFixed(2), fill: "#131A27", stroke: "var(--model-flat)", "stroke-width": "1.6" }),
    mk({ cx: "42", cy: "42", r: (R * k * 0.5).toFixed(2), fill: "none", stroke: "var(--ivory-300)", "stroke-opacity": ".55", "stroke-width": "1", "stroke-dasharray": "2 2" }),
    mk({ cx: "42", cy: "42", r: Math.max(0, (R * k * c0) / Math.PI).toFixed(2), fill: "none", stroke: "#EE4E5E", "stroke-width": "1.6" }),
    mk({ cx: "42", cy: "42", r: "1.8", fill: "var(--ivory-100)" }),
  );
  return svg;
}

export interface DiscScaleSectionOptions {
  /** The demo has an observer, so the card says how east-west distances scale at the observer's place. */
  observer?: boolean;
  /** Sunrise and sunset: the card gets "Lit circle on this disc", and the Lit circle radius slider gets the "On this disc" line under its own hint. */
  lit?: { controlId: string; baseHint: string };
  /** Folded by default (every demo but Flights, which keeps it open). */
  defaultOpen?: boolean;
}

/**
 * The panel section. `panel` is the demo's own handle (so the slider and the reset button are updated through the panel); `state` and the shared binding carry the value.
 * Without a binding (a test harness) the controls are inert.
 */
export function discScaleSection(state: Store<SharedState>, panel: PanelHandle, binding: DiscScaleBinding | null, o: DiscScaleSectionOptions = {}): PanelSection {
  const isRect = (): boolean => parseFlatModel(state.get().flat.model) === "periodic";
  const rawLat = (): number => clampMatchLat(state.get().flat.matchLatDeg ?? binding?.resolved() ?? DISC_MATCH_LAT_DEFAULT_DEG);
  // on the rectangle the value in use is held within 75 degrees (the slider keeps its range; its far end reads as 75 N)
  const latNow = (): number => (isRect() ? rectMatchLat(rawLat()) : rawLat());
  const resetLabel = (): string => `Back to the ${matchLatText(binding?.screenDefault() ?? DISC_MATCH_LAT_DEFAULT_DEG)}`;
  const controls: Control[] = [
    {
      type: "custom",
      id: "ds-only",
      label: "Used by",
      mount(h) {
        h.append(el("p", { class: "ds-only", text: ONLY_FLAT }));
        return { dispose() {} };
      },
    },
    {
      type: "slider",
      id: "ds-lat",
      label: "Match latitude",
      hint: ASSUMPTION,
      // left to right as the disc is drawn: the North Pole is the centre, the south is towards the rim
      min: SLIDER_MIN,
      max: SLIDER_MAX,
      step: 1,
      value: 0 - latNow(),
      marks: DISC_SCALE_TICKS.map((t) => ({ value: 0 - t.lat, label: t.label, detail: t.detail, ...(t.emphasis ? { emphasis: true } : {}) })),
      snapWithin: 1.5,
      format: (v) => matchLatLong(0 - v),
      shortFormat: (v) => matchLatLong(0 - v),
      onChange: (v) => binding?.choose(isRect() ? rectMatchLat(0 - v) : 0 - v),
    },
    {
      type: "custom",
      id: "ds-card",
      label: "Disc at this scale",
      mount(host) {
        const holder = el("div", {});
        host.append(holder);
        const paint = (): void => {
          const s = state.get();
          const lat = latNow();
          const rect = isRect();
          holder.replaceChildren(
            factsCard(rect ? rectScaleFacts(lat, { place: o.observer ? s.place : null }) : discScaleFacts(lat, { place: o.observer ? s.place : null, lightRadiusKm: o.lit ? s.flat.lightRadiusKm : null }), null, rect ? "Map at this scale" : undefined),
          );
          panel.update("ds-lat", { hint: rect ? RECT_ASSUMPTION : ASSUMPTION });
          // the folded header carries the value, in Clay when it is not the standard map
          const head = host.closest(".section")?.querySelector<HTMLElement>(".section-head");
          if (head) {
            let v = head.querySelector<HTMLElement>(".section-value");
            if (!v) {
              v = el("span", { class: "section-value" });
              head.insertBefore(v, head.lastElementChild);
            }
            v.textContent = matchLatText(lat);
            v.classList.toggle("is-changed", !isDefaultMatchLat(lat));
          }
          panel.update("ds-lat", { value: 0 - lat });
          panel.update("ds-reset", { label: resetLabel(), disabled: !(binding?.chosen() ?? false) });
          if (o.lit) panel.update(o.lit.controlId, { hint: `${o.lit.baseHint} ${litOnThisDisc(lat, s.flat.lightRadiusKm)}` });
        };
        const off = state.subscribe((n, p) => {
          if (n.flat.matchLatDeg !== p.flat.matchLatDeg || n.flat.lightRadiusKm !== p.flat.lightRadiusKm || n.place !== p.place || n.flat.model !== p.flat.model) paint();
        });
        requestAnimationFrame(paint);
        paint();
        return { dispose: () => off() };
      },
    },
    { type: "button", id: "ds-reset", label: resetLabel(), variant: "secondary", disabled: !(binding?.chosen() ?? false), onClick: () => binding?.reset() },
  ];
  return { id: "disc-scale", title: DISC_SCALE_TITLE, icon: "orbit", collapsible: true, defaultOpen: o.defaultOpen ?? false, controls };
}

/* ------------------------------------------------------------------ the Settings row */

/** Slider position (0 to 1000) of a latitude, and back, snapping within 1.5 degrees of a tick. */
export const rowPos = (lat: number): number => Math.round(((MATCH_LAT_MAX_DEG - lat) / (MATCH_LAT_MAX_DEG - MATCH_LAT_MIN_DEG)) * 1000);
export const rowLat = (p: number): number => {
  const raw = MATCH_LAT_MAX_DEG - (p / 1000) * (MATCH_LAT_MAX_DEG - MATCH_LAT_MIN_DEG);
  const near = DISC_SCALE_TICKS.find((t) => Math.abs(t.lat - raw) < 1.5);
  return near ? near.lat : Math.round(raw);
};
export const DISC_SCALE_UNSET = "Not set: every demo starts at the Equator";

export function buildDiscScaleRow(state: Store<SharedState>, binding: DiscScaleBinding): { root: HTMLElement; dispose(): void } {
  const nameId = nextId("st-r");
  const link = el("button", { class: "ds-link", type: "button", text: "Back to each demo's start" });
  const range = el("input", { class: "st-range", type: "range", min: 0, max: 1000, step: 1, "aria-labelledby": nameId });
  const marks = el("div", { class: "st-marks" });
  const markBtns = DISC_SCALE_TICKS.map((t) => {
    const b = el("button", { class: "st-mark", type: "button", title: t.detail, "aria-label": t.detail, text: t.label });
    b.style.left = `${(rowPos(t.lat) / 1000) * 100}%`;
    b.addEventListener("click", () => binding.choose(t.lat));
    marks.append(b);
    return b;
  });
  const out = el("output", { class: "st-val st-lens-read" });
  const card = el("div", {});
  const root = el(
    "div",
    { class: "st-row is-stacked ds-row-st" },
    el(
      "div",
      { class: "st-label" },
      el("span", { class: "ds-st-top" }, el("span", { class: "st-name", id: nameId, text: DISC_SCALE_TITLE }), link),
      el("span", { class: "st-hint", text: `${ASSUMPTION} The same setting as the Disc scale control in each demo.` }),
    ),
    el("div", { class: "st-lens" }, range, marks, out),
    card,
  );
  const latNow = (): number => clampMatchLat(state.get().flat.matchLatDeg ?? binding.resolved());
  const paint = (): void => {
    const unset = !binding.chosen();
    const lat = unset ? DISC_MATCH_LAT_DEFAULT_DEG : latNow();
    root.classList.toggle("is-unset", unset);
    range.value = String(rowPos(lat));
    range.style.setProperty("--v", unset ? "0%" : `${rowPos(lat) / 10}%`);
    const text = unset ? DISC_SCALE_UNSET : `Match latitude ${matchLatLong(lat)}`;
    range.setAttribute("aria-valuetext", text);
    out.textContent = text;
    markBtns.forEach((b, i) => b.classList.toggle("is-on", !unset && DISC_SCALE_TICKS[i]!.lat === lat));
    link.disabled = unset;
    if (unset) {
      card.replaceChildren(el("div", { class: "ds-card" }, el("p", { class: "ds-unset", text: "Every demo starts at the Equator. Move the slider to use another scale everywhere." })));
    } else {
      card.replaceChildren(factsCard(discScaleFacts(lat), planView(lat)));
    }
  };
  range.addEventListener("input", () => binding.choose(rowLat(Number(range.value))));
  link.addEventListener("click", () => binding.reset());
  paint();
  const off = state.subscribe((n, p) => {
    if (n.flat.matchLatDeg !== p.flat.matchLatDeg) paint();
  });
  root.addEventListener("focusin", paint);
  return {
    root,
    dispose() {
      off();
      root.remove();
    },
  };
}
