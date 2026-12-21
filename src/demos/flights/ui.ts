// Demo 4 (Flight paths): the pieces of panel and overlay that are more than a slider: the route picker, the airport search, the comparison card,
// the "all routes at this scale" table and the flight clock. Text only ever goes in through textContent (the route file is data); links must be https.
import type { Airport } from "../../core/flights-types";
import type { RouteFileRecord } from "../../core/flight-routes";
import type { SourceRef } from "../../core/flights-types";
import { airportLabel, searchAirports } from "../../core/airports";
import { SLIDER_MATCH_LAT_MIN_DEG } from "../../core/flights-ui";
import { fmtKm, fmtKmh } from "../../app/units";
import { clear, el, nextId, safeLink } from "../../ui/dom";
import { icon } from "../../ui/icons";
import { FLAT_MAP_WHAT_IF } from "../../ui/flatMapControl";
import type { FlatModelId } from "../../contracts/core";
import { routeMeasures, type RouteMeasures } from "../../core/flight-traced";
import { DOESNT_SAY, DOESNT_SAY_WHY } from "./maps";
import { measureTable, measureView, pctText, TRACED_NOTE, type MeasureModel } from "./measure";
import { SPEED_STEPS, hm, latText, minutesText, placeOf, type Comparison, type RouteSel, type SpeedStep, type TableRow, type TimeBasis, type Timing } from "./model";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-12-17" as "17 Dec 2026". */
export function dateText(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? m[2]} ${m[1]}`;
}

/** The site a source came from, for the short link text: "airportia.com". */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "source";
  }
}

/** "Sydney (Mascot)" is the airport's district in the data; the route reads "Sydney". */
export const cityOf = (a: Airport): string => (a.city || a.name).replace(/\s*\(.*?\)\s*/g, " ").trim();
export const routeTitle = (sel: RouteSel): string => `${cityOf(sel.from)} to ${cityOf(sel.to)}`;

function sourceLine(s: SourceRef): HTMLElement {
  return el("span", { class: "fl-src" }, safeLink(s.url, hostOf(s.url), "fl-src-link"), ` · read ${dateText(s.retrieved)}`);
}

/* ------------------------------------------------------------------ airport search */

export interface Combo {
  root: HTMLElement;
  set(a: Airport | null): void;
}

/** A small accessible search box (the combobox pattern): type a city, a name or a code; arrows and Enter choose; Esc closes. */
export function airportCombo(label: string, airports: readonly Airport[], value: Airport | null, onPick: (a: Airport) => void): Combo {
  const id = nextId("fl-ap");
  const input = el("input", { class: "input fl-input", id, type: "text", role: "combobox", "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": `${id}-list`, autocomplete: "off", spellcheck: "false", placeholder: "City, airport or code" });
  const list = el("ul", { class: "fl-options", id: `${id}-list`, role: "listbox", "aria-label": `${label} airports`, hidden: true });
  const root = el("div", { class: "field fl-combo" }, el("label", { class: "field-label", for: id, text: label }), input, list);
  let found: Airport[] = [];
  let active = -1;
  let current: Airport | null = value;
  const show = (a: Airport | null): void => {
    input.value = a ? airportLabel(a) : "";
  };
  show(value);
  const close = (): void => {
    list.hidden = true;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    active = -1;
  };
  const setActive = (i: number): void => {
    active = i;
    [...list.children].forEach((c, n) => {
      c.setAttribute("aria-selected", n === i ? "true" : "false");
      c.classList.toggle("is-active", n === i);
    });
    if (i >= 0) input.setAttribute("aria-activedescendant", `${id}-o${i}`);
    else input.removeAttribute("aria-activedescendant");
  };
  const choose = (a: Airport): void => {
    current = a;
    show(a);
    close();
    onPick(a);
  };
  const open = (): void => {
    clear(list);
    found = searchAirports(airports, input.value, 8);
    found.forEach((a, i) => {
      const o = el("li", { class: "fl-option", id: `${id}-o${i}`, role: "option", "aria-selected": "false" }, el("strong", { text: a.iata }), ` ${airportLabel(a)}`, el("span", { class: "fl-option-name", text: ` · ${a.name}` }));
      o.addEventListener("mousedown", (e) => {
        e.preventDefault();
        choose(a);
      });
      list.append(o);
    });
    if (found.length === 0) list.append(el("li", { class: "fl-option fl-option-none", role: "presentation", text: input.value.trim() ? "No airport found" : "Type to search" }));
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
    setActive(found.length ? 0 : -1);
  };
  input.addEventListener("input", open);
  input.addEventListener("focus", () => input.select());
  input.addEventListener("blur", () => {
    close();
    show(current);
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (list.hidden) open();
      else if (found.length) setActive((active + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length);
    } else if (e.key === "Enter") {
      const a = found[active];
      if (!list.hidden && a) {
        e.preventDefault();
        choose(a);
      }
    } else if (e.key === "Escape" && !list.hidden) {
      e.preventDefault();
      e.stopPropagation();
      close();
      show(current);
    }
  });
  return {
    root,
    set(a) {
      current = a;
      show(a);
    },
  };
}

/* ------------------------------------------------------------------ route picker */

export interface PickerDeps {
  routes: readonly RouteFileRecord[];
  byIata: ReadonlyMap<string, Airport>;
  airports: readonly Airport[];
  current(): RouteSel;
  onPick(sel: RouteSel): void;
  sfx(): void;
}
export interface Picker {
  mount(host: HTMLElement): void;
  refresh(): void;
}

export function routePicker(d: PickerDeps): Picker {
  let nowEl: HTMLElement;
  let buttons: { rec: RouteFileRecord; b: HTMLButtonElement }[] = [];
  let from: Combo;
  let to: Combo;
  return {
    mount(host) {
      const listId = nextId("fl-routes");
      nowEl = el("div", { class: "fl-now", "aria-live": "polite" });
      const toggle = el("button", { class: "btn btn-secondary fl-change", type: "button", "aria-expanded": "false", "aria-controls": listId }, "Change route");
      const body = el("div", { class: "fl-routes", id: listId, hidden: true });
      toggle.addEventListener("click", () => {
        const on = body.hidden;
        body.hidden = !on;
        toggle.setAttribute("aria-expanded", String(on));
        toggle.textContent = on ? "Hide the route list" : "Change route";
      });
      const group = (title: string, g: RouteFileRecord["group"]): void => {
        const items = d.routes.filter((r) => r.group === g && d.byIata.has(r.from) && d.byIata.has(r.to));
        if (!items.length) return;
        body.append(el("p", { class: "chips-title", text: title }));
        const col = el("div", { class: "fl-route-list", role: "group", "aria-label": title });
        for (const rec of items) {
          const a = d.byIata.get(rec.from)!;
          const b = d.byIata.get(rec.to)!;
          const btn = el("button", { class: "fl-route", type: "button", "aria-pressed": "false" }, el("span", { class: "fl-route-codes", text: `${rec.from} → ${rec.to}` }), el("span", { class: "fl-route-name", text: `${cityOf(a)} to ${cityOf(b)}` }), el("span", { class: "fl-route-flight", text: `${rec.flightNumber} · ${rec.airline}` }));
          btn.addEventListener("click", () => {
            d.sfx();
            d.onPick({ from: a, to: b, record: rec });
          });
          buttons.push({ rec, b: btn });
          col.append(btn);
        }
        body.append(col);
      };
      group("Southern hemisphere routes", "southern");
      group("Northern hemisphere routes", "northern");
      body.append(el("p", { class: "chips-title", text: "Any two airports" }));
      const cur = d.current();
      const pick = (): void => {
        const fa = fromSel;
        const tb = toSel;
        if (fa && tb && fa.iata !== tb.iata) {
          d.sfx();
          d.onPick({ from: fa, to: tb });
        }
      };
      let fromSel: Airport | null = cur.from;
      let toSel: Airport | null = cur.to;
      from = airportCombo("From", d.airports, cur.from, (a) => {
        fromSel = a;
        pick();
      });
      to = airportCombo("To", d.airports, cur.to, (a) => {
        toSel = a;
        pick();
      });
      body.append(from.root, to.root, el("p", { class: "hint", text: "There is no published time for a route that is not in the list, so the card then shows distances and times at the cruise speed only." }));
      host.append(nowEl, toggle, body);
      this.refresh();
    },
    refresh() {
      const s = d.current();
      clear(nowEl);
      nowEl.append(el("div", { class: "fl-now-codes", text: `${s.from.iata} → ${s.to.iata}` }), el("div", { class: "fl-now-name", text: routeTitle(s) }), el("div", { class: "fl-now-flight", text: s.record ? `${s.record.flightNumber} · ${s.record.airline}` : "Any two airports" }));
      for (const { rec, b } of buttons) b.setAttribute("aria-pressed", String(s.record?.id === rec.id));
      from?.set(s.from);
      to?.set(s.to);
    },
  };
}

/* ------------------------------------------------------------------ each path measured on each model (round 3) */

const swatch = (path: "globe" | "flat"): HTMLElement => el("i", { class: `fl-swatch fl-swatch-${path}`, "aria-hidden": "true" });

/**
 * The route's distance in the model being looked at, with the other model's path traced onto it, then all four numbers in a 2 x 2 so nothing is hidden.
 * The swatches are the colours of the drawn paths (steel for the globe route, clay for the flat route) whichever model measures them.
 */
export function renderMeasure(host: HTMLElement, m: RouteMeasures | null, model: MeasureModel, mapName?: string): void {
  clear(host);
  if (m === null) {
    // a map with no line between these two places: nothing is measured on it, and the page says so (Kyle's rule)
    host.append(el("p", { class: "fl-measure-head", "aria-live": "polite", text: model === "flat" ? `Measured on the flat map${mapName ? ` (${mapName})` : ""}` : "Measured on the globe" }), el("p", { class: "fm-none", text: DOESNT_SAY }), el("p", { class: "fm-why", text: DOESNT_SAY_WHY }));
    return;
  }
  const v = measureView(m, model, mapName);
  const line = (l: typeof v.own, cls: string): HTMLElement =>
    el("div", { class: `fl-measure-line ${cls}` }, swatch(l.path), el("span", { class: "fl-measure-label", text: l.label }), el("strong", { text: fmtKm(l.km) }), l.note ? el("small", { text: l.note }) : null);
  const head = el("p", { class: "fl-measure-head", "aria-live": "polite", text: v.heading });
  const t = measureTable(m);
  const cell = (c: { km: number; kind: "own" | "traced" }, path: "globe" | "flat", col: MeasureModel): HTMLElement => {
    const word = c.kind === "traced" ? "traced" : path === "globe" ? "great circle" : "straight line";
    return el("td", { class: col === model ? "is-current" : "" }, el("strong", { text: fmtKm(c.km) }), el("small", { text: word }));
  };
  const table = el("table", { class: "fl-measure-table" });
  table.append(
    el("caption", { class: "fl-sr", text: "Each path measured on each model" }),
    el("thead", {}, el("tr", {}, el("td"), el("th", { scope: "col", class: model === "globe" ? "is-current" : "", text: "On the globe" }), el("th", { scope: "col", class: model === "flat" ? "is-current" : "", text: mapName ? "On the flat map" : "On the flat disc" }))),
    el(
      "tbody",
      {},
      ...t.rows.map((r) => el("tr", {}, el("th", { scope: "row" }, swatch(r.path), r.label), cell(r.onGlobe, r.path, "globe"), cell(r.onDisc, r.path, "flat"))),
    ),
  );
  host.append(head, line(v.own, "is-own"), line(v.traced, "is-traced"), table, el("p", { class: "fl-foot", text: TRACED_NOTE }));
}

/* ------------------------------------------------------------------ the comparison card */

export function renderCard(host: HTMLElement, sel: RouteSel, c: Comparison, basis: TimeBasis): void {
  clear(host);
  const head = el("div", { class: "fl-card-row fl-card-head" }, el("span"), el("span", { class: "fl-tone fl-tone-globe" }, el("i", { class: "tone-dot" }), "Globe model predicts"), el("span", { class: "fl-tone fl-tone-flat" }, el("i", { class: "tone-dot" }), "Flat model predicts"));
  const row = (label: string, g: HTMLElement | string, f: HTMLElement | string): HTMLElement => el("div", { class: "fl-card-row" }, el("span", { class: "fl-card-label", text: label }), el("span", { class: "fl-card-val" }, g), el("span", { class: "fl-card-val" }, f));
  const val = (main: string, sub?: string): HTMLElement => el("span", {}, el("strong", { text: main }), sub ? el("small", { text: sub }) : null);
  // Aditya's card (flat-map.html, E): a cell the map does not give says so in its own words and names what it is waiting for
  const none = (main: string, sub: string): HTMLElement => el("span", { class: "fm-cell-none" }, el("strong", { text: main }), el("small", { text: sub }));
  const kmh = c.rc.cruise.speedKmh;
  const said = Number.isFinite(c.flatKm);
  const NEEDS = "Needs a distance";
  const rows: HTMLElement[] = [
    row("Distance", val(fmtKm(c.globeKm), "Great circle"), said ? val(fmtKm(c.flatKm), c.mapFlight ? "Straight line on the map" : "Straight line on the disc") : none(DOESNT_SAY, DOESNT_SAY_WHY)),
    row(`Time at ${fmtKmh(kmh)}`, val(hm(c.rc.cruise.globeHours)), said ? val(hm(c.rc.cruise.flatHours)) : none("\u2014", NEEDS)),
  ];
  const whatIf = FLAT_MAP_WHAT_IF[c.model as FlatModelId] ?? null;
  const note = whatIf
    ? el("div", { class: "fl-card-row fm-card-note" }, el("span", { class: "fm-chip is-whatif", text: "What if" }), el("span", { text: cardNote(c.model as FlatModelId, sel, said) }))
    : null;
  if (c.time && c.needGlobeKmh !== null && !said) {
    rows.push(row(`Speed needed to match the ${c.time.basis} time`, val(fmtKmh(c.needGlobeKmh), `${(c.needGlobeKmh / kmh).toFixed(2)}× cruise`), none("\u2014", NEEDS)));
  } else if (c.time && c.needGlobeKmh !== null && c.needFlatKmh !== null) {
    rows.push(row(`Speed needed to match the ${c.time.basis} time`, val(fmtKmh(c.needGlobeKmh), `${(c.needGlobeKmh / kmh).toFixed(2)}× cruise`), val(fmtKmh(c.needFlatKmh), `${(c.needFlatKmh / kmh).toFixed(2)}× cruise`)));
  } else {
    rows.push(row("Speed needed to match an airline time", val("—", sel.record ? `No ${basis} time for this route` : "No published time"), val("—", sel.record ? `No ${basis} time for this route` : "No published time")));
  }
  if (c.mapFlight) {
    // the matching latitude where flat equals globe is a statement about the monopole's scale; another map does not have it
    host.append(head);
    if (note) host.append(note);
    host.append(...rows);
    if (!said) host.append(el("div", { class: "fl-card-eq" }, el("span", { class: "fl-card-label", text: "Matching latitude where flat equals globe" }), none("\u2014", NEEDS)));
    // when the map gives no line the cell already says why; a note is for what a drawn line does (the wrap-around)
    if (said && c.mapFlight.note) host.append(el("p", { class: "fm-why", text: c.mapFlight.note }));
    host.append(scheduleBlock(sel));
    return;
  }
  const eq = el("div", { class: "fl-card-eq" });
  eq.append(el("span", { class: "fl-card-label", text: "Matching latitude where flat equals globe" }));
  if (c.equalAtLat === null) eq.append(el("strong", { text: "None" }), el("small", { text: "Even the largest disc leaves the flat line shorter than the great circle." }));
  else {
    const beyond = c.equalAtLat < SLIDER_MATCH_LAT_MIN_DEG;
    eq.append(el("strong", { text: latText(c.equalAtLat) }), el("small", { text: beyond ? "Beyond the end of the slider." : `At that latitude the straight line on the disc is as long as the great circle: ${fmtKm(c.globeKm)}.` }));
  }
  host.append(head);
  if (note) host.append(note);
  host.append(...rows, eq);
  host.append(scheduleBlock(sel));
}

/** The card's "What if" line for a map nobody lays out; a bi-polar line also says which half it is on. */
function cardNote(model: FlatModelId, sel: RouteSel, said: boolean): string {
  if (model === "bipolar") {
    const south = sel.from.lat < 0 && sel.to.lat < 0;
    return `No source gives the two-disc layout.${said ? ` This line is on the ${south ? "southern" : "northern"} half.` : ""}`;
  }
  if (model === "periodic") return "No source gives the rectangle layout.";
  return "No source gives this map\u2019s layout.";
}

function scheduleBlock(sel: RouteSel): HTMLElement {
  const box = el("div", { class: "fl-sched" }, el("p", { class: "chips-title", text: "What airlines schedule" }));
  const r = sel.record;
  if (!r) {
    box.append(el("p", { class: "fl-sched-none", text: "No published time for this route. Pick one of the listed routes to compare with an airline's time." }));
  } else {
    box.append(el("p", { class: "fl-sched-flight", text: `${r.flightNumber} · ${r.airline} · ${routeTitle(sel)}` }));
    const dl = el("dl", { class: "fl-sched-list" });
    const item = (label: string, value: string, src: SourceRef, extra?: string): void => {
      dl.append(el("dt", { text: label }), el("dd", {}, el("strong", { text: value }), extra ? el("small", { text: extra }) : null, el("small", {}, sourceLine(src))));
    };
    item("Scheduled time", minutesText(r.blockMin), r.blockSource, r.period);
    if (r.typicalMin !== undefined && r.typicalSource) item("Typical time of recent flights", minutesText(r.typicalMin), r.typicalSource);
    if (r.airlineCheck) {
      const d = r.airlineCheck.differenceMin;
      item("Airline's own page", minutesText(r.airlineCheck.minutes), r.airlineCheck.source, d === 0 ? "Same as the scheduled time" : `The scheduled time is ${Math.abs(d)} min ${d > 0 ? "longer" : "shorter"}`);
    }
    box.append(dl);
  }
  box.append(el("p", { class: "fl-foot", text: "Scheduled times include taxi, winds, routing and traffic, which neither model includes. The speeds are distance divided by time, not measured speeds." }));
  return box;
}

/* ------------------------------------------------------------------ all routes at this scale */

const measureCache = new Map<string, RouteMeasures>();
/** The four numbers for a listed route at a matching latitude, kept so a repaint does not redo the sampling. */
export function measuresFor(r: TableRow, matchLatDeg: number): RouteMeasures {
  const key = `${r.record.id}|${matchLatDeg}`;
  let m = measureCache.get(key);
  if (!m) {
    m = routeMeasures(placeOf(r.from), placeOf(r.to), matchLatDeg);
    measureCache.set(key, m);
    if (measureCache.size > 400) measureCache.delete(measureCache.keys().next().value as string);
  }
  return m;
}

const tracedCells = (m: RouteMeasures): HTMLElement[] => [
  el("td", {}, `${fmtKm(m.flatOnGlobeKm)} `, el("small", { text: pctText(m.flatOnGlobeExtraPct) })),
  el("td", {}, `${fmtKm(m.globeOnDiscKm)} `, el("small", { text: pctText(m.globeOnDiscExtraPct) })),
];

export function renderTable(host: HTMLElement, rows: readonly TableRow[], selectedId: string | undefined, matchLatDeg: number, onPick: (r: TableRow) => void, traced = false, onTraced?: (on: boolean) => void, onDisc = true): void {
  clear(host);
  host.append(el("p", { class: "hint", text: `At the matching circle set above (${latText(matchLatDeg)}).` }));
  const id = nextId("fl-traced");
  const box = el("input", { type: "checkbox", id, class: "fl-traced-box" }) as HTMLInputElement;
  box.checked = traced;
  box.addEventListener("change", () => onTraced?.(box.checked));
  // the traced columns are the monopole disc's; on another map the route card carries that map's own four figures
  if (onDisc) host.append(el("label", { class: "fl-traced-toggle", for: id }, box, " Show the traced figures"));
  else traced = false;
  const table = el("table", { class: "fl-table" });
  const heads = [el("th", { scope: "col", text: "Route" }), el("th", { scope: "col", text: "Globe" }), el("th", { scope: "col", text: "Flat" }), el("th", { scope: "col", text: "Flat ÷ globe" })];
  if (traced) heads.push(el("th", { scope: "col", text: "Flat route on the globe" }), el("th", { scope: "col", text: "Globe route on the disc" }));
  table.append(el("caption", { class: "fl-sr", text: "Every listed route at the current matching circle" }), el("thead", {}, el("tr", {}, ...heads)));
  const body = el("tbody");
  for (const r of rows) {
    const btn = el("button", { class: "fl-table-pick", type: "button", "aria-pressed": String(r.record.id === selectedId) }, `${r.record.from} to ${r.record.to}`, el("small", { text: r.record.flightNumber }));
    btn.addEventListener("click", () => onPick(r));
    body.append(el("tr", { class: r.record.id === selectedId ? "is-selected" : "" }, el("th", { scope: "row" }, btn), el("td", { text: fmtKm(r.globeKm) }), el("td", { text: Number.isFinite(r.flatKm) ? fmtKm(r.flatKm) : DOESNT_SAY }), el("td", { text: Number.isFinite(r.flatKm) ? `${(r.flatKm / r.globeKm).toFixed(2)}×` : "—" }), ...(traced ? tracedCells(measuresFor(r, matchLatDeg)) : [])));
  }
  table.append(body);
  host.append(table);
}

/* ------------------------------------------------------------------ the flight clock */

export interface ClockDeps {
  onPlay(): void;
  onRestart(): void;
  onScrub(hours: number): void;
  onSpeed(step: SpeedStep): void;
  /** The player folded into, or unfolded from, its bead (the caller remembers it). */
  onCollapse?(collapsed: boolean): void;
}
export interface ClockView {
  root: HTMLElement;
  /** The plane bead that stands for the folded player. Mount it beside the mute bead. */
  bead: HTMLButtonElement;
  readonly collapsed: boolean;
  /** `focus`: move keyboard focus to whichever control is now showing (a person who folded it with the keyboard stays oriented). */
  setCollapsed(collapsed: boolean, focus?: boolean): void;
  toggle(focus?: boolean): void;
  update(s: { clockH: number; playing: boolean; step: SpeedStep; timing: Timing; reduced: boolean; airline?: { label: string; minutes: number }; third: boolean; flatSaid?: boolean }): void;
}

export function clockBar(d: ClockDeps): ClockView {
  const play = el("button", { class: "btn btn-primary fl-play", type: "button", "aria-label": "Play the flights" });
  const restart = el("button", { class: "btn btn-secondary fl-restart", type: "button", text: "Restart" });
  const scrubId = nextId("fl-scrub");
  const scrub = el("input", { class: "slider fl-scrub", id: scrubId, type: "range", min: "0", max: "1000", step: "1", value: "0", "aria-label": "Flight clock" });
  const now = el("span", { class: "fl-clock-now", "aria-hidden": "true" });
  const times = el("div", { class: "fl-clock-times" });
  const speed = el("div", { class: "fl-speed", role: "group", "aria-label": "Playback speed" });
  const speedBtns = SPEED_STEPS.map((s) => {
    const b = el("button", { class: "fl-speed-btn", type: "button", "aria-pressed": "false", text: `${s}×` });
    b.addEventListener("click", () => d.onSpeed(s));
    speed.append(b);
    return b;
  });
  let span = 1;
  play.addEventListener("click", () => d.onPlay());
  restart.addEventListener("click", () => d.onRestart());
  scrub.addEventListener("input", () => d.onScrub((Number(scrub.value) / 1000) * span));
  const note = el("p", { class: "fl-clock-note", hidden: true, text: "Animation is off (reduced motion). Use the slider to move the flights." });
  const clockId = nextId("fl-clock");
  const fold = el("button", { class: "bead bead-small fl-fold", type: "button", title: "Fold the flight player (F)", "aria-label": "Fold the flight player", "aria-expanded": "true", "aria-controls": clockId, "aria-keyshortcuts": "F" }, icon("chevronDown", 18));
  const bead = el("button", { class: "bead fl-bead", type: "button", title: "Open the flight player (F)", "aria-label": "Open the flight player", "aria-expanded": "false", "aria-controls": clockId, "aria-keyshortcuts": "F" }, icon("plane", 20));
  let collapsed = false;
  const root = el("section", { class: "fl-clock glass", id: clockId, "aria-label": "Flight clock" }, el("div", { class: "fl-clock-row" }, play, restart, scrub, fold), el("div", { class: "fl-clock-row fl-clock-meta" }, now, speed), times, note);
  const last: Record<string, string> = {};
  const set = (key: string, node: HTMLElement, text: string): void => {
    if (last[key] !== text) {
      last[key] = text;
      node.textContent = text;
    }
  };
  const chip = (cls: string, label: string): HTMLElement => el("span", { class: `fl-chip ${cls}` }, el("i", { class: "tone-dot" }), el("span", { class: "fl-chip-label", text: label }), el("strong"));
  const gChip = chip("fl-tone-globe", "Globe model");
  const fChip = chip("fl-tone-flat", "Flat model");
  const tChip = chip("fl-tone-globe fl-chip-third", "Globe route on the disc");
  const bChip = chip("fl-chip-block", "Airline time");
  times.append(gChip, fChip, tChip, bChip);
  const strong = (c: HTMLElement): HTMLElement => c.querySelector("strong")!;
  const setCollapsed = (c: boolean, focus = false): void => {
    if (c === collapsed && root.classList.contains("is-collapsed") === c) return;
    collapsed = c;
    root.classList.toggle("is-collapsed", c);
    bead.classList.toggle("is-shown", c);
    // a folded player is out of the tab order and invisible to a screen reader, but it keeps playing and keeps its place
    if (c) root.setAttribute("inert", "");
    else root.removeAttribute("inert");
    fold.setAttribute("aria-expanded", String(!c));
    bead.setAttribute("aria-expanded", String(!c));
    bead.tabIndex = c ? 0 : -1;
    if (c) bead.removeAttribute("aria-hidden");
    else bead.setAttribute("aria-hidden", "true");
    if (focus) (c ? bead : fold).focus({ preventScroll: true });
    d.onCollapse?.(c);
  };
  fold.addEventListener("click", () => setCollapsed(true, true));
  bead.addEventListener("click", () => setCollapsed(false, true));
  bead.tabIndex = -1;
  bead.setAttribute("aria-hidden", "true");
  return {
    root,
    bead,
    get collapsed() {
      return collapsed;
    },
    setCollapsed,
    toggle: (focus = true) => setCollapsed(!collapsed, focus),
    update(s) {
      bead.classList.toggle("is-playing", s.playing);
      bead.setAttribute("aria-label", s.playing ? "Open the flight player (flying now)" : "Open the flight player");
      span = s.timing.spanHours;
      const clock = Math.min(s.clockH, span);
      if (document.activeElement !== scrub) scrub.value = String(Math.round((clock / span) * 1000));
      scrub.setAttribute("aria-valuetext", `${hm(clock)} of ${hm(span)}`);
      set("now", now, `Flight clock ${hm(clock)}`);
      const done = clock >= span - 1e-9;
      const label = s.playing ? "Pause" : done ? "Replay" : "Play";
      if (last["playLabel"] !== label) {
        last["playLabel"] = label;
        clear(play);
        play.append(icon(s.playing ? "pause" : "play", 18), el("span", { text: label }));
        play.setAttribute("aria-label", `${label} the flights`);
      }
      play.disabled = s.reduced;
      note.hidden = !s.reduced;
      speedBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(SPEED_STEPS[i] === s.step)));
      const state = (h: number): string => (clock >= h - 1e-9 ? `Arrived ${hm(h)}` : `${hm(h)} flight`);
      set("g", strong(gChip), state(s.timing.globeHours));
      set("f", strong(fChip), s.flatSaid === false ? DOESNT_SAY : state(s.timing.flatHours));
      tChip.hidden = !s.third;
      set("t", strong(tChip), state(s.timing.thirdHours));
      bChip.hidden = !s.airline;
      if (s.airline) {
        set("bl", bChip.querySelector(".fl-chip-label") as HTMLElement, s.airline.label);
        set("b", strong(bChip), minutesText(s.airline.minutes));
      }
    },
  };
}
