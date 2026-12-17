// Flight paths, round 2: "Compare every route". One sheet, both models side by side and calculated the same way: a table grouped by hemisphere (sortable on every
// column), a mode switch (airline time to speed, or cruise speed to time) and a chart of the speed each model needs against where the route lies.
// Labels say what the number is and nothing more: no verdicts. Text goes in through textContent only.
import { fmtKm, fmtKmh } from "../../app/units";
import { clear, el, nextId, safeLink } from "../../ui/dom";
import { icon } from "../../ui/icons";
import {
  COMPARE_MODES, chartPoints, chartTopKmh, compareRows, groupRows, type CompareMode, type CruiseRef, type ModelNumbers, type RouteCompare, type SortDir, type SortKey,
  GENERAL_CRUISE,
} from "./compare";
import { hm, latText, minutesText, type TableRow, type TimeBasis } from "./model";

const MINUS = "\u2212";
const signed = (v: number, text: string): string => (v > 0.0000001 ? `+${text}` : v < -0.0000001 ? `${MINUS}${text}` : text);

/** "932 km/h" (in the person's unit), with no decimals: these are scheduled-time sums, not measurements. */
export const speedText = (kmh: number): string => fmtKmh(kmh);
/** "+32 km/h (+3.6%)" or "−12 min (−1.6%)". */
export function deviationText(mode: CompareMode, m: ModelNumbers): string {
  if (mode === "airline-time") {
    if (m.speedDevKmh === null || m.speedDevPct === null) return "—";
    return `${signed(Math.round(m.speedDevKmh), fmtKmh(Math.round(Math.abs(m.speedDevKmh))))} (${signed(m.speedDevPct, `${Math.abs(m.speedDevPct).toFixed(1)}%`)})`;
  }
  if (m.timeDevMin === null || m.timeDevPct === null) return "—";
  return `${signed(m.timeDevMin, minutesText(Math.abs(m.timeDevMin)))} (${signed(m.timeDevPct, `${Math.abs(m.timeDevPct).toFixed(1)}%`)})`;
}
/** The mode's own number: the speed needed, or the time predicted. */
export const keyText = (mode: CompareMode, m: ModelNumbers): string => (mode === "airline-time" ? (m.speedNeededKmh === null ? "—" : speedText(m.speedNeededKmh)) : minutesText(m.timeMin));
export const keyLabel = (mode: CompareMode, model: "Globe" | "Flat"): string => (mode === "airline-time" ? `Speed needed on the ${model.toLowerCase()} model` : `Time predicted on the ${model.toLowerCase()} model`);
export const devLabel = (mode: CompareMode): string => (mode === "airline-time" ? "Deviation from typical cruise" : "Deviation from the airline's time");

export interface CompareDeps {
  onPick(row: TableRow): void;
  onMode(mode: CompareMode): void;
  onClose(): void;
}
export interface CompareState {
  rows: readonly TableRow[];
  basis: TimeBasis;
  mode: CompareMode;
  matchLatDeg: number;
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
  /** The header text; `full` is what a screen reader hears. */
  label: (mode: CompareMode) => string;
  full: (mode: CompareMode) => string;
  cell: (c: RouteCompare, mode: CompareMode) => string;
  num?: true;
}

const COLS: readonly Col[] = [
  { key: "route", label: () => "Route", full: () => "Route", cell: (c) => `${c.row.record.from} to ${c.row.record.to}` },
  { key: "midLat", label: () => "Mid-latitude", full: () => "Latitude of the route's midpoint", cell: (c) => latText(c.midLat), num: true },
  { key: "globeKm", label: () => "Globe", full: () => "Distance on the globe model", cell: (c) => fmtKm(c.globe.km), num: true },
  { key: "flatKm", label: () => "Flat", full: () => "Distance on the flat model", cell: (c) => fmtKm(c.flat.km), num: true },
  { key: "airline", label: () => "Airline time", full: () => "Airline time", cell: (c) => (c.airline ? minutesText(c.airline.minutes) : "—"), num: true },
  { key: "globeKey", label: (m) => (m === "airline-time" ? "Speed needed" : "Time"), full: (m) => keyLabel(m, "Globe"), cell: (c, m) => keyText(m, c.globe), num: true },
  { key: "globeDev", label: () => "Deviation", full: (m) => `${devLabel(m)}, globe model`, cell: (c, m) => deviationText(m, c.globe), num: true },
  { key: "flatKey", label: (m) => (m === "airline-time" ? "Speed needed" : "Time"), full: (m) => keyLabel(m, "Flat"), cell: (c, m) => keyText(m, c.flat), num: true },
  { key: "flatDev", label: () => "Deviation", full: (m) => `${devLabel(m)}, flat model`, cell: (c, m) => deviationText(m, c.flat), num: true },
];

const SVGNS = "http://www.w3.org/2000/svg";
function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, ...kids: (Node | string)[]): SVGElementTagNameMap[K] {
  const n = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  for (const c of kids) n.append(c);
  return n;
}

/** The chart: where a route lies (x, the latitude of its midpoint) against the speed each model needs (y), with the typical cruise band. Points are shapes as well as colours. */
export function speedChart(rows: readonly RouteCompare[], cruise: CruiseRef, onPick: (id: string) => void, selectedId?: string): SVGSVGElement {
  const pts = chartPoints(rows);
  const W = 640;
  const H = 300;
  const m = { l: 56, r: 16, t: 14, b: 44 };
  const top = chartTopKmh(pts, cruise);
  const xs = pts.map((p) => p.x);
  const lo = Math.min(-15, Math.floor(Math.min(0, ...xs) / 15) * 15);
  const hi = Math.max(15, Math.ceil(Math.max(0, ...xs) / 15) * 15);
  const X = (v: number): number => m.l + ((v - lo) / (hi - lo)) * (W - m.l - m.r);
  const Y = (v: number): number => H - m.b - (v / top) * (H - m.t - m.b);
  const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, class: "fl-chart", role: "img", "aria-label": `Speed needed on each model against the latitude of the route's midpoint, for ${pts.length} routes. The same numbers are in the table.` });
  root.append(svg("title", {}, "Speed needed on each model, against where the route lies"));
  // the typical cruise band first, so everything draws over it
  root.append(svg("rect", { class: "fl-chart-band", x: m.l, y: Y(cruise.maxKmh), width: W - m.l - m.r, height: Math.max(1, Y(cruise.minKmh) - Y(cruise.maxKmh)) }));
  for (let v = 0; v <= top; v += 500) {
    root.append(svg("line", { class: "fl-chart-grid", x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v) }));
    root.append(svg("text", { class: "fl-chart-tick", x: m.l - 8, y: Y(v) + 4, "text-anchor": "end" }, v.toLocaleString("en-US")));
  }
  for (let v = lo; v <= hi; v += 15) {
    if (v % 30 !== 0 && hi - lo > 90) continue;
    root.append(svg("line", { class: v === 0 ? "fl-chart-eq" : "fl-chart-grid", x1: X(v), x2: X(v), y1: m.t, y2: H - m.b }));
    root.append(svg("text", { class: "fl-chart-tick", x: X(v), y: H - m.b + 16, "text-anchor": "middle" }, v === 0 ? "0°" : `${Math.abs(v)}° ${v > 0 ? "N" : "S"}`));
  }
  root.append(svg("text", { class: "fl-chart-axis", x: (m.l + W - m.r) / 2, y: H - 6, "text-anchor": "middle" }, "Latitude of the route's midpoint"));
  root.append(svg("text", { class: "fl-chart-axis", x: 14, y: (m.t + H - m.b) / 2, "text-anchor": "middle", transform: `rotate(-90 14 ${(m.t + H - m.b) / 2})` }, "Speed needed (km/h)"));
  for (const p of pts) {
    const g = svg("g", { class: `fl-chart-pt${p.id === selectedId ? " is-selected" : ""}`, tabindex: 0, role: "button", "aria-label": `${p.title}: globe model ${Math.round(p.globeKmh)} km/h, flat model ${Math.round(p.flatKmh)} km/h` });
    g.append(svg("title", {}, `${p.title}\nGlobe model: ${Math.round(p.globeKmh)} km/h\nFlat model: ${Math.round(p.flatKmh)} km/h`));
    g.append(svg("line", { class: "fl-chart-pair", x1: X(p.x), x2: X(p.x), y1: Y(p.globeKmh), y2: Y(p.flatKmh) }));
    g.append(svg("circle", { class: "fl-chart-globe", cx: X(p.x), cy: Y(p.globeKmh), r: 5 }));
    const d = 6;
    g.append(svg("path", { class: "fl-chart-flat", d: `M${X(p.x)} ${Y(p.flatKmh) - d} L${X(p.x) + d} ${Y(p.flatKmh)} L${X(p.x)} ${Y(p.flatKmh) + d} L${X(p.x) - d} ${Y(p.flatKmh)} Z` }));
    g.addEventListener("click", () => onPick(p.id));
    g.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onPick(p.id);
      }
    });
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
  const modeHint = el("p", { class: "fl-cmp-hint" });
  const tableWrap = el("div", { class: "fl-cmp-scroll", tabindex: 0, role: "region", "aria-label": "Every route, both models" });
  const chartWrap = el("div", { class: "fl-cmp-chart" });
  const legend = el("p", { class: "fl-cmp-legend" });
  const notes = el("div", { class: "fl-cmp-notes" });
  const root = el(
    "section",
    { class: "fl-compare glass", role: "dialog", "aria-labelledby": titleId, hidden: true },
    el("div", { class: "fl-cmp-head" }, el("h2", { class: "fl-cmp-title", id: titleId, text: "Compare every route" }), close),
    modeGroup,
    modeHint,
    tableWrap,
    el("h3", { class: "fl-cmp-sub", text: "Speed needed, by where the route lies" }),
    chartWrap,
    legend,
    notes,
  );
  let opener: HTMLElement | null = null;
  let open = false;
  let last: CompareState | null = null;
  let sortKey: SortKey = "route";
  let sortDir: SortDir = "asc";

  const doClose = (focus = true): void => {
    if (!open) return;
    open = false;
    root.hidden = true;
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

  const render = (): void => {
    const s = last;
    if (!s || !open) return;
    const mode = s.mode;
    modeBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(COMPARE_MODES[i]!.id === mode)));
    modeHint.textContent = COMPARE_MODES.find((m) => m.id === mode)!.hint + ` Distances are at the matching circle set in the panel (${latText(s.matchLatDeg)}).`;
    const comp = compareRows(s.rows, s.basis, s.cruiseFor);
    const groups = groupRows(comp, sortKey, sortDir, mode);
    const keep = tableWrap.scrollTop;
    clear(tableWrap);
    const table = el("table", { class: "fl-cmp-table" });
    table.append(el("caption", { class: "fl-sr", text: "Every listed route, with each model's distance and the numbers worked out from the airline's time or a typical cruise speed" }));
    // two header rows: what the columns are about, then the columns
    const span = (t: string, n: number, cls = ""): HTMLElement => el("th", { scope: "colgroup", colspan: String(n), class: cls, text: t });
    table.append(
      el("thead", {}, el("tr", { class: "fl-cmp-groups" }, span("", 2), span("Distance", 2), span("", 1), span("Globe model predicts", 2, "fl-tone-globe"), span("Flat model predicts", 2, "fl-tone-flat")), el("tr", {}, ...COLS.map((c) => headCell(c, mode)))),
    );
    for (const g of groups) {
      const body = el("tbody", { class: "fl-cmp-group" });
      body.append(el("tr", { class: "fl-cmp-grouprow" }, el("th", { scope: "colgroup", colspan: String(COLS.length), text: `${g.label} · ${g.rows.length} route${g.rows.length === 1 ? "" : "s"}` })));
      for (const c of g.rows) {
        const id = c.row.record.id;
        const pick = el("button", { class: "fl-table-pick", type: "button", "aria-pressed": String(id === s.selectedId) }, `${c.row.record.from} to ${c.row.record.to}`, el("small", { text: `${c.row.record.flightNumber} · ${c.row.record.airline}` }));
        pick.addEventListener("click", () => deps.onPick(c.row));
        const tr = el("tr", { class: id === s.selectedId ? "is-selected" : "" }, el("th", { scope: "row" }, pick));
        for (const col of COLS.slice(1)) {
          const td = el("td", { class: col.num ? "num" : "", text: col.cell(c, mode) });
          if (col.key === "airline" && c.airline) td.title = `${c.airline.basis === "typical" ? "Typical" : "Scheduled"} time`;
          tr.append(td);
        }
        body.append(tr);
      }
      table.append(body);
    }
    tableWrap.append(table);
    tableWrap.scrollTop = keep;
    // the chart and what it assumes
    clear(chartWrap);
    const cruise = comp[0]?.cruise ?? GENERAL_CRUISE;
    chartWrap.append(speedChart(comp, cruise, (id) => {
      const c = comp.find((x) => x.row.record.id === id);
      if (c) deps.onPick(c.row);
    }, s.selectedId));
    legend.replaceChildren(el("span", { class: "fl-chip fl-tone-globe" }, el("i", { class: "tone-dot" }), "Globe model"), el("span", { class: "fl-chip fl-tone-flat" }, el("i", { class: "tone-dot fl-dot-flat" }), "Flat model"), el("span", { class: "fl-chip" }, el("i", { class: "tone-dot fl-dot-band" }), `Typical cruise band, ${Math.round(cruise.minKmh)} to ${Math.round(cruise.maxKmh)} km/h`));
    clear(notes);
    notes.append(
      el("p", { text: "Both models are calculated the same way; only the distance differs. Airline times are the scheduled or typical times in the table (each with its source in the route card)." }),
      el("p", { text: `Typical cruise: ${cruise.basis}` }),
      el("p", { text: "Not modelled: winds, the route actually flown, and taxi, climb and descent time. A deviation is the difference between two numbers, shown as it is." }),
    );
    const src = el("p", { class: "fl-cmp-src" }, "Cruise sources: ");
    cruise.sources.forEach((r, i) => {
      if (i) src.append(" · ");
      src.append(safeLink(r.url, new URL(r.url).hostname.replace(/^www\./, ""), "fl-src-link"));
    });
    notes.append(src);
  };

  function headCell(c: Col, mode: CompareMode): HTMLElement {
    const active = sortKey === c.key;
    const b = el("button", { class: "fl-sort", type: "button", "aria-label": `Sort by ${c.full(mode).toLowerCase()}` }, el("span", { text: c.label(mode) }), el("i", { class: "fl-sort-mark", "aria-hidden": "true", text: active ? (sortDir === "asc" ? "▲" : "▼") : "" }));
    b.addEventListener("click", () => {
      if (sortKey === c.key) sortDir = sortDir === "asc" ? "desc" : "asc";
      else {
        sortKey = c.key;
        sortDir = "asc";
      }
      render();
    });
    const th = el("th", { scope: "col", class: c.num ? "num" : "", "aria-sort": active ? (sortDir === "asc" ? "ascending" : "descending") : "none", title: c.full(mode) }, b);
    return th;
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

void hm;
