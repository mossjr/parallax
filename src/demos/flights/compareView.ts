// Flight paths, round 2: "Compare every route". One sheet, both models side by side and calculated the same way: a table grouped by hemisphere (sortable on every
// column), a mode switch (airline time to speed, or cruise speed to time) and a chart of the speed each model needs against the route's midpoint latitude.
// Labels are the fixed set in ARCHITECTURE 6.4.10: they say what a number is and nothing more. Text goes in through textContent only.
import { fmtKm, fmtKmh, speedUnit } from "../../app/units";
import { aircraftTypeById } from "../../core/flight-cruise";
import { clear, el, nextId, safeLink } from "../../ui/dom";
import { icon } from "../../ui/icons";
import {
  COMPARE_MODES, GENERAL_CRUISE, bandCruise, chartPoints, chartSummary, chartTopKmh, compareRows, groupRows, oneList,
  type CompareMode, type CruiseRef, type ModelNumbers, type RouteCompare, type SortDir, type SortKey,
} from "./compare";
import { latText, minutesText, type TableRow, type TimeBasis } from "./model";
import { kmOrSay } from "./maps";

const MINUS = "\u2212";
const signed = (v: number, text: string): string => (v > 0.0000001 ? `+${text}` : v < -0.0000001 ? `${MINUS}${text}` : text);

/** "932 km/h" (in the person's unit), whole numbers: these are sums of published times, not measurements. */
export const speedText = (kmh: number): string => fmtKmh(kmh);

/** The second line of the cruise cell: the aircraft type the speed belongs to, or "General figure" where no source states the route's type (6.4.10). */
export const cruiseCaption = (c: RouteCompare): string => (c.cruise.general || !c.cruise.typeId ? "General figure" : (aircraftTypeById(c.cruise.typeId)?.label ?? "General figure"));

/** The difference in two lines, the absolute figure and then the percentage: "+32 km/h" over "+3.6%". `\n` separates them (the cell renders two lines). */
export function deviationParts(mode: CompareMode, m: ModelNumbers): [string, string] | null {
  if (mode === "airline-time") {
    if (m.speedDevKmh === null || m.speedDevPct === null) return null;
    return [signed(Math.round(m.speedDevKmh), fmtKmh(Math.round(Math.abs(m.speedDevKmh)))), signed(m.speedDevPct, `${Math.abs(m.speedDevPct).toFixed(1)}%`)];
  }
  if (m.timeDevMin === null || m.timeDevPct === null) return null;
  return [signed(Math.round(m.timeDevMin), minutesText(Math.abs(Math.round(m.timeDevMin)))), signed(m.timeDevPct, `${Math.abs(m.timeDevPct).toFixed(1)}%`)];
}
/** One line for a card or a tooltip: "+32 km/h (+3.6%)". */
export function deviationText(mode: CompareMode, m: ModelNumbers): string {
  const p = deviationParts(mode, m);
  return p ? `${p[0]} (${p[1]})` : "\u2014";
}
/** The mode's own number: the speed needed, or the time at cruise. */
export const keyText = (mode: CompareMode, m: ModelNumbers): string => (mode === "airline-time" ? (m.speedNeededKmh === null ? "\u2014" : speedText(m.speedNeededKmh)) : minutesText(m.timeMin));
export const keyLabel = (mode: CompareMode, model: "Globe" | "Flat"): string => (mode === "airline-time" ? `Speed needed on the ${model.toLowerCase()} model` : `Time at cruise on the ${model.toLowerCase()} model`);
export const devLabel = (mode: CompareMode, model: "Globe" | "Flat"): string => (mode === "airline-time" ? `Difference from typical cruise, ${model.toLowerCase()}` : `Difference from airline time, ${model.toLowerCase()}`);
/** The percentage is one number written two ways (tX / T = vX / c): the panel says so under the toggle. */
export const SAME_PERCENTAGE = "The two views give the same percentage: the time at cruise divided by the airline's time is the speed needed divided by the cruise speed.";

export interface CompareDeps {
  onPick(row: TableRow): void;
  onMode(mode: CompareMode): void;
  onClose(): void;
  /** The pointer is over (or left) a marker on the chart; x and y are page pixels. */
  onMarker?(id: string | null, x: number, y: number): void;
}
export interface CompareState {
  rows: readonly TableRow[];
  basis: TimeBasis;
  mode: CompareMode;
  matchLatDeg: number;
  /** The disc scale k at that latitude, for the table's heading. */
  discScale: number;
  selectedId?: string;
  cruiseFor?: (r: TableRow["record"]) => CruiseRef;
}
export interface CompareView {
  root: HTMLElement;
  readonly isOpen: boolean;
  open(opener?: HTMLElement | null): void;
  close(focus?: boolean): void;
  update(s: CompareState): void;
}

interface Col {
  key: SortKey;
  /** Header text; `full` is what the button announces and the tooltip says. */
  label: (mode: CompareMode, basis: TimeBasis) => string;
  full: (mode: CompareMode, basis: TimeBasis) => string;
  /** Plain-text cell, or two lines (absolute, then percentage). */
  cell: (c: RouteCompare, mode: CompareMode) => string | [string, string];
  num?: true;
}

const COLS: readonly Col[] = [
  { key: "route", label: () => "Route", full: () => "Route", cell: (c) => `${c.row.record.from} to ${c.row.record.to}` },
  { key: "midLat", label: () => "Midpoint latitude", full: () => "Latitude of the route's midpoint", cell: (c) => latText(c.midLat), num: true },
  { key: "globeKm", label: () => "Globe model distance", full: () => "Globe model distance", cell: (c) => fmtKm(c.globe.km), num: true },
  { key: "flatKm", label: () => "Flat model distance", full: () => "Flat model distance", cell: (c) => kmOrSay(c.flat.km, fmtKm), num: true },
  { key: "airline", label: (_m, b) => `Airline time (${b})`, full: (_m, b) => `Airline time (${b})`, cell: (c) => (c.airline ? minutesText(c.airline.minutes) : "\u2014"), num: true },
  { key: "cruise", label: () => "Typical cruise speed", full: () => "Typical cruise speed", cell: (c) => [speedText(c.cruise.kmh), cruiseCaption(c)], num: true },
  { key: "globeKey", label: (m) => keyLabel(m, "Globe"), full: (m) => keyLabel(m, "Globe"), cell: (c, m) => keyText(m, c.globe), num: true },
  { key: "flatKey", label: (m) => keyLabel(m, "Flat"), full: (m) => keyLabel(m, "Flat"), cell: (c, m) => keyText(m, c.flat), num: true },
  { key: "globeDev", label: (m) => devLabel(m, "Globe"), full: (m) => devLabel(m, "Globe"), cell: (c, m) => deviationParts(m, c.globe) ?? "\u2014", num: true },
  { key: "flatDev", label: (m) => devLabel(m, "Flat"), full: (m) => devLabel(m, "Flat"), cell: (c, m) => deviationParts(m, c.flat) ?? "\u2014", num: true },
];

const SVGNS = "http://www.w3.org/2000/svg";
function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, ...kids: (Node | string)[]): SVGElementTagNameMap[K] {
  const n = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  for (const c of kids) n.append(c);
  return n;
}

export interface ChartHooks {
  onPick(id: string): void;
  onMarker?(id: string | null, x: number, y: number): void;
}

/**
 * The chart: the latitude of a route's midpoint (x, 90 S to 90 N, the equator marked) against the speed each model needs (y, from 0), two series (a circle for the globe
 * model, a diamond for the flat one, so it reads in greyscale), and the typical cruise band. It is an image with a sentence generated from the data; the table is its
 * accessible equivalent. The speed is always the speed needed, whichever mode the table is in.
 */
export function speedChart(rows: readonly RouteCompare[], cruise: CruiseRef, hooks: ChartHooks, selectedId?: string): SVGSVGElement {
  const pts = chartPoints(rows);
  const mph = speedUnit() !== "km/h";
  const conv = (kmh: number): number => (mph ? kmh / 1.609344 : kmh);
  const W = 640;
  const H = 300;
  const m = { l: 56, r: 16, t: 14, b: 44 };
  const topKm = chartTopKmh(pts, cruise);
  const step = mph ? 250 : 500;
  const top = Math.ceil(conv(topKm) / step) * step;
  const X = (v: number): number => m.l + ((v + 90) / 180) * (W - m.l - m.r);
  const Y = (v: number): number => H - m.b - (conv(v) / top) * (H - m.t - m.b);
  const summary = chartSummary(pts, cruise, (kmh) => fmtKmh(kmh));
  const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, class: "fl-chart", role: "img", "aria-label": summary });
  root.append(svg("title", {}, summary));
  root.append(svg("rect", { class: "fl-chart-band", x: m.l, y: Y(cruise.maxKmh), width: W - m.l - m.r, height: Math.max(1, Y(cruise.minKmh) - Y(cruise.maxKmh)) }));
  for (let v = 0; v <= top; v += step) {
    const y = H - m.b - (v / top) * (H - m.t - m.b);
    root.append(svg("line", { class: "fl-chart-grid", x1: m.l, x2: W - m.r, y1: y, y2: y }));
    root.append(svg("text", { class: "fl-chart-tick", x: m.l - 8, y: y + 4, "text-anchor": "end" }, v.toLocaleString("en-US")));
  }
  for (let v = -90; v <= 90; v += 30) {
    root.append(svg("line", { class: v === 0 ? "fl-chart-eq" : "fl-chart-grid", x1: X(v), x2: X(v), y1: m.t, y2: H - m.b }));
    root.append(svg("text", { class: "fl-chart-tick", x: X(v), y: H - m.b + 16, "text-anchor": "middle" }, v === 0 ? "0\u00b0 equator" : `${Math.abs(v)}\u00b0 ${v > 0 ? "N" : "S"}`));
  }
  root.append(svg("text", { class: "fl-chart-axis", x: (m.l + W - m.r) / 2, y: H - 6, "text-anchor": "middle" }, "Latitude of the route's midpoint"));
  root.append(svg("text", { class: "fl-chart-axis", x: 14, y: (m.t + H - m.b) / 2, "text-anchor": "middle", transform: `rotate(-90 14 ${(m.t + H - m.b) / 2})` }, `Speed needed (${speedUnit()})`));
  for (const p of pts) {
    const g = svg("g", { class: `fl-chart-pt${p.id === selectedId ? " is-selected" : ""}`, "data-id": p.id });
    g.append(svg("line", { class: "fl-chart-pair", x1: X(p.x), x2: X(p.x), y1: Y(p.globeKmh), y2: Y(p.flatKmh) }));
    g.append(svg("circle", { class: "fl-chart-globe", cx: X(p.x), cy: Y(p.globeKmh), r: 5 }));
    const d = 6;
    g.append(svg("path", { class: "fl-chart-flat", d: `M${X(p.x)} ${Y(p.flatKmh) - d} L${X(p.x) + d} ${Y(p.flatKmh)} L${X(p.x)} ${Y(p.flatKmh) + d} L${X(p.x) - d} ${Y(p.flatKmh)} Z` }));
    // a generous invisible target so a marker is easy to hit
    g.append(svg("rect", { class: "fl-chart-hit", x: X(p.x) - 9, y: Math.min(Y(p.globeKmh), Y(p.flatKmh)) - 9, width: 18, height: Math.abs(Y(p.globeKmh) - Y(p.flatKmh)) + 18 }));
    g.addEventListener("click", () => hooks.onPick(p.id));
    g.addEventListener("pointermove", (e) => hooks.onMarker?.(p.id, e.clientX, e.clientY));
    g.addEventListener("pointerleave", () => hooks.onMarker?.(null, 0, 0));
    root.append(g);
  }
  return root;
}

export function compareView(deps: CompareDeps): CompareView {
  const titleId = nextId("fl-cmp-title");
  const close = el("button", { class: "bead bead-small fl-cmp-close", type: "button", "aria-label": "Close the comparison", title: "Close (Esc)" }, icon("close", 18));
  const modeGroup = el("div", { class: "fl-modes", role: "group", "aria-label": "How to compare" });
  const modeBtns = COMPARE_MODES.map((m) => {
    const b = el("button", { class: "fl-mode-btn", type: "button", "aria-pressed": "false", title: m.hint, text: m.label });
    b.addEventListener("click", () => deps.onMode(m.id));
    modeGroup.append(b);
    return b;
  });
  const grouping = el("div", { class: "fl-modes fl-grouping", role: "group", "aria-label": "Grouping" });
  const groupBtns = [
    { id: true, label: "Group by hemisphere" },
    { id: false, label: "One list" },
  ].map((g) => {
    const b = el("button", { class: "fl-mode-btn", type: "button", "aria-pressed": "false", text: g.label });
    b.addEventListener("click", () => {
      grouped = g.id;
      render();
    });
    grouping.append(b);
    return { b, id: g.id };
  });
  const modeHint = el("p", { class: "fl-cmp-hint" });
  const same = el("p", { class: "fl-cmp-hint", text: SAME_PERCENTAGE });
  const heading = el("p", { class: "fl-cmp-setting" });
  const tableWrap = el("div", { class: "fl-cmp-scroll", tabindex: 0, role: "region", "aria-label": "Every route, both models" });
  const chartWrap = el("div", { class: "fl-cmp-chart" });
  const legend = el("p", { class: "fl-cmp-legend" });
  const notes = el("div", { class: "fl-cmp-notes" });
  const root = el(
    "section",
    { class: "fl-compare glass", role: "dialog", "aria-labelledby": titleId, hidden: true },
    el("div", { class: "fl-cmp-head" }, el("h2", { class: "fl-cmp-title", id: titleId, text: "Compare every route" }), close),
    el("div", { class: "fl-cmp-controls" }, modeGroup, grouping),
    modeHint,
    same,
    heading,
    tableWrap,
    el("h3", { class: "fl-cmp-sub", text: "Speed needed, by the route's midpoint latitude" }),
    chartWrap,
    legend,
    notes,
  );
  let opener: HTMLElement | null = null;
  let open = false;
  let last: CompareState | null = null;
  let grouped = true;
  // the first look is the pattern, not the alphabet: south to north by the route's midpoint
  let sortKey: SortKey = "midLat";
  let sortDir: SortDir = "asc";

  const doClose = (focus = true): void => {
    if (!open) return;
    open = false;
    root.hidden = true;
    deps.onMarker?.(null, 0, 0);
    if (focus) (opener ?? null)?.focus({ preventScroll: true });
    deps.onClose();
  };
  close.addEventListener("click", () => doClose());
  root.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      doClose();
    }
  });

  const cellInto = (td: HTMLElement, v: string | [string, string]): void => {
    if (typeof v === "string") td.textContent = v;
    else td.append(el("span", { class: "fl-dev-abs", text: v[0] }), el("span", { class: "fl-dev-pct", text: v[1] }));
  };

  const render = (): void => {
    const s = last;
    if (!s || !open) return;
    const mode = s.mode;
    modeBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(COMPARE_MODES[i]!.id === mode)));
    groupBtns.forEach((g) => g.b.setAttribute("aria-pressed", String(g.id === grouped)));
    modeHint.textContent = COMPARE_MODES.find((m) => m.id === mode)!.hint;
    heading.textContent = `Flat model at a matching latitude of ${latText(s.matchLatDeg)}, disc scale ${s.discScale.toFixed(3)}. The globe model does not depend on it.`;
    const comp = compareRows(s.rows, s.basis, s.cruiseFor);
    const groups = grouped ? groupRows(comp, sortKey, sortDir, mode) : oneList(comp, sortKey, sortDir, mode);
    const keep = tableWrap.scrollTop;
    clear(tableWrap);
    const table = el("table", { class: "fl-cmp-table" });
    table.append(el("caption", { class: "fl-sr", text: "Every listed route, with each model's distance and the numbers worked out from the airline's time or a typical cruise speed" }));
    table.append(el("thead", {}, el("tr", {}, ...COLS.map((c) => headCell(c, mode, s.basis)))));
    for (const g of groups) {
      const body = el("tbody", { class: "fl-cmp-group" });
      if (grouped) body.append(el("tr", { class: "fl-cmp-grouprow" }, el("th", { scope: "colgroup", colspan: String(COLS.length), text: `${g.label} \u00b7 ${g.rows.length} route${g.rows.length === 1 ? "" : "s"}` })));
      for (const c of g.rows) {
        const id = c.row.record.id;
        const pick = el("button", { class: "fl-table-pick", type: "button", "aria-pressed": String(id === s.selectedId) }, `${c.row.record.from} to ${c.row.record.to}`, el("small", { text: `${c.row.record.flightNumber} \u00b7 ${c.row.record.airline}` }));
        pick.addEventListener("click", () => deps.onPick(c.row));
        const tr = el("tr", { class: id === s.selectedId ? "is-selected" : "" }, el("th", { scope: "row" }, pick));
        for (const col of COLS.slice(1)) {
          const td = el("td", { class: col.num ? "num" : "" });
          cellInto(td, col.cell(c, mode));
          if (col.key === "airline" && c.airline) td.title = `${c.airline.basis === "typical" ? "Typical" : "Scheduled"} time`;
          if (col.key === "cruise") td.title = `${c.cruise.label}: ${c.cruise.basis}`;
          tr.append(td);
        }
        body.append(tr);
      }
      table.append(body);
    }
    tableWrap.append(table);
    tableWrap.scrollTop = keep;
    clear(chartWrap);
    const cruise = comp.length ? bandCruise(comp) : GENERAL_CRUISE;
    chartWrap.append(
      speedChart(
        comp,
        cruise,
        {
          onPick: (id) => {
            const c = comp.find((x) => x.row.record.id === id);
            if (c) deps.onPick(c.row);
          },
          ...(deps.onMarker ? { onMarker: deps.onMarker } : {}),
        },
        s.selectedId,
      ),
    );
    legend.replaceChildren(
      el("span", { class: "fl-chip fl-tone-globe" }, el("i", { class: "tone-dot" }), "Globe model"),
      el("span", { class: "fl-chip fl-tone-flat" }, el("i", { class: "tone-dot fl-dot-flat" }), "Flat model"),
      el("span", { class: "fl-chip" }, el("i", { class: "tone-dot fl-dot-band" }), `Typical cruise ${fmtKmh(cruise.minKmh)} to ${fmtKmh(cruise.maxKmh)}`),
    );
    clear(notes);
    notes.append(
      el("p", { text: "Both models are calculated the same way; only the distance differs. The airline's time is gate to gate, as published (its source is in the route card)." }),
      el("p", { text: `Typical cruise speed: ${cruise.basis}` }),
      el("p", { text: "Not modelled: winds, the route actually flown, and taxi, climb and descent time. A cruise speed is a true airspeed, not a ground speed. A difference is the gap between two numbers, shown as it is." }),
    );
    const src = el("p", { class: "fl-cmp-src" }, "Cruise sources: ");
    cruise.sources.forEach((r, i) => {
      if (i) src.append(" \u00b7 ");
      src.append(safeLink(r.url, new URL(r.url).hostname.replace(/^www\./, ""), "fl-src-link"));
    });
    notes.append(src);
  };

  function headCell(c: Col, mode: CompareMode, basis: TimeBasis): HTMLElement {
    const active = sortKey === c.key;
    const b = el("button", { class: "fl-sort", type: "button", "aria-label": `Sort by ${c.full(mode, basis).toLowerCase()}` }, el("span", { text: c.label(mode, basis) }), el("i", { class: "fl-sort-mark", "aria-hidden": "true", text: active ? (sortDir === "asc" ? "\u25b2" : "\u25bc") : "" }));
    b.addEventListener("click", () => {
      if (sortKey === c.key) sortDir = sortDir === "asc" ? "desc" : "asc";
      else {
        sortKey = c.key;
        sortDir = "asc";
      }
      render();
    });
    return el("th", { scope: "col", class: c.num ? "num" : "", "aria-sort": active ? (sortDir === "asc" ? "ascending" : "descending") : "none" }, b);
  }

  return {
    root,
    get isOpen() {
      return open;
    },
    open(o) {
      opener = o ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
      open = true;
      root.hidden = false;
      render();
      close.focus({ preventScroll: true });
    },
    close: doClose,
    update(s) {
      last = s;
      render();
    },
  };
}
