// Demo 4: Flight paths (ARCHITECTURE 6.4). A flight between two airports on both models, drawn on one surface that morphs between them, with the matching
// circle that makes the disc's size a stated choice. Outside view only, no place on Earth. The numbers come from core; this file wires them to the picture,
// the panel and the clock.
import type { DemoContext, DemoInstance, DemoModule, FrameInfo, PanelSection } from "../../contracts/app";
import type { FlatModelId, LatLon, Place } from "../../contracts/core";
import { flatModelOf, parseFlatModel } from "../../core/flat-models";
import { loadAirports } from "../../core/airports";
import { CRUISE_KMH_MAX, CRUISE_KMH_MIN, DEFAULT_CRUISE_KMH, flightRoute, matchScale } from "../../core/flights";
import { MATCH_LAT_DEFAULT_DEG, clampMatchLat, describeDiscScale, mapRouteToDisc, type MappedRoute } from "../../core/flights-ui";
import { loadRoutes, type RouteFileRecord } from "../../core/flight-routes";
import type { Airport, FlightRoute } from "../../core/flights-types";
import { greatCircle } from "../../core/geo";
import { SPEED_LABEL, displaySpeedSlider, formatNumber, kmToUnits, sliderValueToKm } from "../../core/units";
import { currentUnits, fmtKm, fmtKmh } from "../../app/units";
import { activeDiscScale } from "../../app/discScale";
import { discSection, flatMapSelectorSection } from "../../app/shared";
import { el } from "../../ui/dom";
import { isTyping } from "../../ui/muteButton";
import { loadPrefs, savePrefs } from "./prefs";
import * as THREE from "three";
import { segmentHidesBehindSphere } from "../../engine/stage";
import { COMPARE_MODES, DEFAULT_COMPARE_MODE, compareRow, type CompareMode } from "./compare";
import { hoverCard } from "./hoverCard";
import { viewedModel, type MeasureModel } from "./measure";
import { compareView } from "./compareView";
import { meta } from "./meta";
import { mapLines, usesDiscGeometry } from "./maps";
import { flatMapName } from "../../ui/flatMapControl";
import { FlightScene, type BackgroundRoute } from "./scene";
import {
  CLOCK_SECONDS_AT_1X, clockRate, compare, defaultBasis, placeOf, planePlace, progressAt, tableRows, timing, timeOf, type TableRow,
  type Comparison, type PlaneKind, type RouteSel, type SpeedStep, type TimeBasis, type Timing,
} from "./model";
import { cityOf, clockBar, renderCard, renderMeasure, renderTable, routePicker, routeTitle } from "./ui";
import "./flights.css";

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const DEFAULT_ROUTE_ID = "qf27-syd-scl";

/** A link can name the route and the settings: ?from=SYD&to=SCL&match=34S&speed=900&basis=scheduled&clock=7 (hours). Anything else is ignored. */
function linkParams(): URLSearchParams {
  const q = location.hash.includes("?") ? location.hash.slice(location.hash.indexOf("?") + 1) : "";
  const p = new URLSearchParams(location.search);
  for (const [k, v] of new URLSearchParams(q)) p.set(k, v);
  return p;
}
/** "34S", "-34", "26N", "0". */
function parseLat(s: string | null): number | null {
  if (!s) return null;
  const m = /^(-?\d{1,2}(?:\.\d+)?)\s*([NSns]?)$/.exec(s.trim());
  if (!m) return null;
  const v = Number(m[1]);
  return m[2]!.toUpperCase() === "S" ? -Math.abs(v) : v;
}

function create(ctx: DemoContext): DemoInstance {
  const { state, stage, panel, labels, scope, audio } = ctx;

  let airports: readonly Airport[] = [];
  let routes: readonly RouteFileRecord[] = [];
  let byIata = new Map<string, Airport>();
  let sel!: RouteSel;
  // the disc scale is the one shared setting (ARCHITECTURE 6.10): this mirrors state.flat.matchLatDeg, which only the shared control and the link write
  let matchLat = clampMatchLat(state.get().flat.matchLatDeg ?? MATCH_LAT_DEFAULT_DEG);
  let cruise = DEFAULT_CRUISE_KMH;
  let basis: TimeBasis = "typical";
  let showRing = true;
  let showAirports = true;
  let showDistances = true;
  let showThird = false;
  let clockH = 0;
  let playing = false;
  let step: SpeedStep = 1;
  let fr!: FlightRoute;
  let mapped!: MappedRoute;
  let cmp!: Comparison;
  let tm!: Timing;
  let loadNote = "";
  let compareMode: CompareMode = DEFAULT_COMPARE_MODE;
  let rowsNow: TableRow[] = [];
  let bgLat = "";
  const card = hoverCard((id) => {
    const row = rowsNow.find((r) => r.record.id === id);
    if (row) {
      audio.sfx("select");
      setRoute({ from: row.from, to: row.to, record: row.record });
      card.hide();
      scene.setHover(null);
    }
  });

  const scene = new FlightScene();
  // round 3: the distance card follows the model being looked at; the 2 x 2 under it shows all four numbers
  const measureHost = el("div", { class: "fl-measure", "aria-label": "Each path measured on each model" });
  let measureShown: MeasureModel | null = null;
  let tracedCols = false;
  const paintMeasure = (): void => {
    const m = viewedModel(stage.morph);
    renderMeasure(measureHost, cmp.measures, m, mapName());
    measureShown = m;
  };
  const cardHost = el("div", { class: "fl-card", "aria-label": "What each model predicts" });
  const tableHost = el("div", { class: "fl-table-host" });
  let pickerImpl: ReturnType<typeof routePicker> | null = null;
  const clock = clockBar({
    onPlay: () => togglePlay(),
    onRestart: () => {
      clockH = 0;
      playing = !state.get().reducedMotion;
      audio.sfx("tick");
    },
    onScrub: (h) => {
      clockH = clamp(h, 0, tm.spanHours);
      playing = false;
    },
    onSpeed: (s) => {
      step = s;
      audio.sfx("tick");
    },
    onCollapse: (c) => {
      savePrefs({ playerCollapsed: c });
      audio.sfx("tick");
    },
  });

  let chartHover = false;
  const ptr = { x: 0, y: 0, over: false, type: "mouse", down: false, dx: 0, dy: 0, moved: false };
  const sheet = compareView({
    onPick: (row) => {
      audio.sfx("select");
      setRoute({ from: row.from, to: row.to, record: row.record });
    },
    onMode: (m) => {
      compareMode = m;
      audio.sfx("toggle");
      paintPanel();
    },
    onClose: () => audio.sfx("back"),
    onMarker: (id, x, y) => {
      // a marker on the chart shows the same card as a route on the picture (and lights that route there)
      chartHover = id !== null;
      if (id === null) {
        if (!scene.hovered || ptr.type === "touch") return;
        card.hide();
        scene.setHover(null);
        return;
      }
      const row = rowsNow.find((r) => r.record.id === id);
      if (!row) return;
      ptr.x = x;
      ptr.y = y;
      scene.setHover(id);
      if (card.id !== id) card.show(compareRow(row, basis), compareMode, x, y, false);
      else card.move(x, y);
    },
  });
  // ARCHITECTURE 6.11: the flat map and its scale (k on the disc maps, cos of the match latitude on the rectangle). The monopole and the infinite plane share one geometry.
  const model = (): FlatModelId => parseFlatModel(state.get().flat.model);
  const k = (): number => flatModelOf(state.get().flat).scaleOf(clampMatchLat(matchLat));
  const mapName = (): string | undefined => (usesDiscGeometry(model()) && model() === "monopole" ? undefined : flatMapName(model()));
  const midPlace = (): Place => {
    const m = greatCircle(placeOf(sel.from), placeOf(sel.to), 0.5);
    return { name: "Route midpoint", lat: m.lat, lon: m.lon, timezone: "Etc/GMT", region: "Flight paths" };
  };

  function togglePlay(): void {
    if (state.get().reducedMotion) return;
    if (!playing && clockH >= tm.spanHours - 1e-9) clockH = 0;
    playing = !playing;
    audio.sfx(playing ? "flyStart" : "tick");
  }

  // ---- the numbers and the picture follow one function, so they cannot disagree
  function recompute(): void {
    const a = placeOf(sel.from);
    const b = placeOf(sel.to);
    const lat = clampMatchLat(matchLat);
    matchLat = lat;
    const mdl = model();
    const sc = k();
    fr = flightRoute(a, b, lat, 128);
    mapped = mapRouteToDisc(a, b, matchScale(lat), 128);
    if (!timeOf(sel.record, basis)) basis = defaultBasis(sel.record);
    cmp = compare(sel, lat, cruise, basis, mdl, sc);
    const mf = cmp.mapFlight;
    tm = timing(cmp.globeKm, Number.isFinite(cmp.flatKm) ? cmp.flatKm : 0, mf ? (mf.mappedKm ?? 0) : mapped.lengthKm, cruise, showThird);
    clockH = clamp(clockH, 0, tm.spanHours);
    // on another map the lines are the map's own (cut at a seam, or where it gives none); on the monopole and the plane they are the disc's, as before
    scene.setRoute(a, b, { globePath: mf?.globe?.points ?? fr.globePath, flatPath: mf ? (mf.flat?.points ?? [a, b]) : fr.flatPath, ...(mf?.globe ? { globeBreaks: mf.globe.breaks } : {}), ...(mf?.flat ? { flatBreaks: mf.flat.breaks } : {}) }, lat, sel.record?.id ?? "active");
    scene.setFlatSaid(!mf || mf.said);
    rowsNow = tableRows(routes, byIata, lat, mdl, sc);
    const bgKey = `${lat}|${sel.record?.id ?? ""}|${mdl}|${sc.toFixed(5)}`;
    if (bgKey !== bgLat) {
      // every listed route, faint, so any of them can be hovered; the flat lines depend on the matching circle, so they follow it.
      // A flight and its return are the same line, so each pair is drawn once (the direction on screen if it is one of the pair, else the first listed).
      bgLat = bgKey;
      const seen = new Map<string, TableRow>();
      for (const r of rowsNow) {
        const pair = [r.record.from, r.record.to].sort().join("-");
        const have = seen.get(pair);
        if (!have || r.record.id === sel.record?.id) seen.set(pair, r);
      }
      const bg: BackgroundRoute[] = [...seen.values()].map((r) => {
        const ml = mapLines(mdl, placeOf(r.from), placeOf(r.to), sc, 64);
        if (ml) return { id: r.record.id, globePath: ml.globe.points, flatPath: ml.flat?.points ?? [placeOf(r.from), placeOf(r.to)], globeBreaks: ml.globe.breaks, ...(ml.flat ? { flatBreaks: ml.flat.breaks } : {}) };
        const f = flightRoute(placeOf(r.from), placeOf(r.to), lat, 64);
        return { id: r.record.id, globePath: f.globePath, flatPath: f.flatPath };
      });
      scene.setBackground(bg);
    }
    setLabels();
    paintPanel();
  }

  function reframe(): void {
    const flat = state.get().model === "flat";
    const box = stage.flatBox();
    stage.frameBounds(flat ? [box.cx, 0, box.cz] : [0, 0, 0], flat ? Math.max(1, box.radius) * 1.04 : 1.04);
  }

  function setRoute(s: RouteSel): void {
    sel = s;
    basis = defaultBasis(s.record);
    clockH = 0;
    playing = false;
    recompute();
    state.set({ place: midPlace(), placeMotion: "fly" });
    reframe();
  }

  // ---- labels: airports and the two distances; the stage hides any that sit on the far side of the globe
  function setLabels(): void {
    const t = (): number => stage.morph;
    const kk = (): number => stage.discScale ?? 1;
    const at = (ll: LatLon, lift: number) => (out: import("three").Vector3): boolean => {
      scene.anchor(ll.lat, ll.lon, t(), kk(), out, lift);
      return true;
    };
    for (const [id, ap] of [["fl-from", sel.from], ["fl-to", sel.to]] as const) {
      const ll = placeOf(ap);
      const a = at(ll, 0.03);
      labels.set({ id, text: ap.iata, detail: cityOf(ap), kind: "place", anchor: (out) => showAirports && a(out) });
    }
    const gPath = cmp.mapFlight?.globe?.points ?? fr.globePath;
    const fPath = cmp.mapFlight?.flat?.points ?? fr.flatPath;
    const said = !cmp.mapFlight || cmp.mapFlight.said;
    const gMid = gPath[Math.floor(gPath.length / 2)]!;
    const fMid = fPath[Math.floor(fPath.length / 2)]!;
    const gA = at(gMid, 0.05);
    const fA = at(fMid, 0.05);
    // On the bi-polar and rectangle maps the two lines run close together (a disc's own straight line is not far from the great circle drawn on it), so the two
    // distance tags can land on top of each other. Each frame they are kept TAG_H apart on screen (and a little clear of the airport names), the globe's one way and
    // the flat line's the other (globe above, flat below), whatever the zoom. (On the monopole disc the lines part by themselves and nothing moves.)
    const TAG_W = 160;
    const TAG_H = 62;
    const spread = (): number => {
      if (!cmp.mapFlight || !said || !gA(tagG) || !fA(tagF)) return 0;
      const cam = stage.camera;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const px = (v: import("three").Vector3): [number, number] => {
        tmpV.copy(v).project(cam);
        return [((tmpV.x + 1) / 2) * w, ((1 - tmpV.y) / 2) * h];
      };
      const [gx, gy] = px(tagG);
      const [fx, fy] = px(tagF);
      if (Math.abs(gx - fx) > TAG_W) return 0;
      // the globe's tag goes above and the flat line's below, TAG_H apart, plus a little more so neither sits on the airport names at the line's ends
      return Math.max(0, (TAG_H - (fy - gy)) / 2) + 22;
    };
    // On a phone the panel is a sheet across the lower part of the screen, and a tag that falls behind it cannot be read (and the rectangle's ends can fall off the side).
    // So the two tags are also kept inside the free strip: above the sheet's top edge, below the corner buttons, clear of the screen's sides; the globe's tag in the upper
    // half of that strip and the flat line's in the lower half, so keeping clear never puts one on the other.
    const free = (): { top: number; bottom: number; left: number; right: number } => {
      const w = window.innerWidth;
      const sheet = document.querySelector<HTMLElement>(".panel")?.getBoundingClientRect();
      const phone = !!sheet && sheet.width >= w * 0.8 && sheet.top > 120;
      const edge = sheet && !phone && sheet.left > w / 2 ? sheet.left : w; // a side panel on a wide screen
      return { top: 60, bottom: phone ? sheet!.top - 24 : window.innerHeight, left: TAG_W / 2 + 6, right: edge - TAG_W / 2 - 6 };
    };
    const nudged = (a: (out: import("three").Vector3) => boolean, sign: 1 | -1) => (out: import("three").Vector3): boolean => {
      if (!a(out)) return false;
      const cam = stage.camera;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const unit = (2 * Math.tan((cam.fov * Math.PI) / 360) * cam.position.distanceTo(out)) / Math.max(1, h);
      const px = spread() * sign;
      if (px !== 0) out.addScaledVector(tmpUp.set(0, 1, 0).applyQuaternion(cam.quaternion), px * unit);
      // where it is now, and where the free strip allows it
      tmpV.copy(out).project(cam);
      const x = ((tmpV.x + 1) / 2) * w;
      const y = ((1 - tmpV.y) / 2) * h;
      const f = free();
      const band = f.bottom - f.top;
      const two = band >= TAG_H * 2 + 8;
      const lo = sign === 1 || !two ? f.top : f.top + TAG_H;
      const hi = sign === 1 && two ? f.bottom - TAG_H : f.bottom;
      const cy = Math.min(Math.max(y, lo), Math.max(lo, hi));
      const cx = Math.min(Math.max(x, f.left), f.right);
      if (cx !== x || cy !== y) {
        out.addScaledVector(tmpUp.set(0, 1, 0).applyQuaternion(cam.quaternion), (y - cy) * unit);
        out.addScaledVector(tmpRight.set(1, 0, 0).applyQuaternion(cam.quaternion), (cx - x) * unit);
      }
      return true;
    };
    const gN = nudged(gA, 1);
    const fN = nudged(fA, -1);
    labels.set({ id: "fl-dist-g", text: fmtKm(cmp.globeKm), detail: "Great circle", kind: "place", anchor: (out) => showDistances && gN(out) });
    labels.set({ id: "fl-dist-f", text: fmtKm(cmp.flatKm), detail: cmp.mapFlight ? "Straight line on the map" : "Straight line", kind: "place", anchor: (out) => showDistances && said && fN(out) });
  }

  // ---- panel
  function paintPanel(): void {
    pickerImpl?.refresh();
    renderCard(cardHost, sel, cmp, basis);
    paintMeasure();
    panel.update("fl-ring-len", { value: fmtKm(describeDiscScale(matchLat).ringCircumferenceKm) });
    panel.update("fl-basis", { value: basis });
    panel.update("fl-mode", { value: compareMode });
    sheet.update({ rows: rowsNow, basis, mode: compareMode, matchLatDeg: matchLat, discScale: k(), ...(sel.record ? { selectedId: sel.record.id } : {}) });
    renderTable(tableHost, rowsNow, sel.record?.id, matchLat, (r) => {
      audio.sfx("select");
      setRoute({ from: r.from, to: r.to, record: r.record });
    }, tracedCols, (on) => {
      tracedCols = on;
      audio.sfx("toggle");
      paintPanel();
    }, usesDiscGeometry(model()));
  }

  const sections = (): PanelSection[] => {
    const speedLimits = { min: CRUISE_KMH_MIN, max: CRUISE_KMH_MAX, step: 10, default: DEFAULT_CRUISE_KMH };
    const u = currentUnits();
    const ds = displaySpeedSlider(speedLimits, u);
    return [
      {
        id: "fl-route",
        title: "Route",
        icon: "plane",
        defaultOpen: true,
        controls: [
          {
            type: "custom",
            id: "fl-route-picker",
            label: "Route",
            mount(host) {
              pickerImpl = routePicker({ routes, byIata, airports, current: () => sel, onPick: (s) => setRoute(s), sfx: () => audio.sfx("select") });
              pickerImpl.mount(host);
              if (loadNote) host.append(el("p", { class: "hint", text: loadNote }));
              return { dispose() {} };
            },
          },
        ],
      },
      {
        id: "fl-card",
        title: "What each model predicts",
        icon: "globe",
        defaultOpen: true,
        controls: [
          { type: "custom", id: "fl-measure-host", label: "Distances", mount(host) { host.append(measureHost); return { dispose() {} }; } },
          { type: "custom", id: "fl-card-host", label: "Comparison", mount(host) { host.append(cardHost); return { dispose() {} }; } },
          {
            type: "segmented",
            id: "fl-basis",
            label: "Airline time to compare",
            hint: "Typical is the median of recent flights; scheduled is the timetable's figure. The card shows both, with their sources.",
            value: basis,
            options: [
              { value: "typical", label: "Typical" },
              { value: "scheduled", label: "Scheduled" },
            ],
            onChange: (v) => {
              audio.sfx("toggle");
              basis = v === "scheduled" ? "scheduled" : "typical";
              recompute();
            },
          },
        ],
      },
      // the same section as every other demo and the Settings sheet: one shared value (Flights keeps it open)
      flatMapSelectorSection(state),
      discSection(state, panel, { defaultOpen: true }),
      {
        id: "fl-scale",
        title: "Matching circle",
        icon: "orbit",
        defaultOpen: true,
        controls: [
          { type: "readout", id: "fl-ring-len", label: "Length of the ring", value: "", hint: "R = 6,371.0088 km, so the equator is 40,030 km here (40,075 km belongs to the ellipsoid)." },
        ],
      },
      {
        id: "fl-flight",
        title: "Flight",
        icon: "clock",
        defaultOpen: true,
        controls: [
          {
            type: "slider",
            id: "fl-speed",
            label: "Cruise speed",
            hint: `Typical airliner cruise is about ${fmtKmh(DEFAULT_CRUISE_KMH)}. Both planes fly at this speed; only the distance differs.`,
            min: ds.min,
            max: ds.max,
            step: ds.step,
            value: kmToUnits(cruise, u),
            format: (v) => `${formatNumber(Math.abs(v - ds.default) < ds.step / 2 ? ds.default : v)} ${SPEED_LABEL[u]}`,
            onChange: (v) => {
              cruise = sliderValueToKm(v, u, speedLimits);
              recompute();
            },
          },
          { type: "toggle", id: "fl-third", label: "Third plane", hint: "Flies the globe's great-circle route as drawn on the disc, tinted for the Globe model.", value: showThird, onChange: (v) => { showThird = v; scene.setThirdVisible(v); recompute(); } },
        ],
      },
      {
        id: "fl-show",
        title: "Labels",
        icon: "pin",
        collapsible: true,
        defaultOpen: false,
        controls: [
          { type: "toggle", id: "fl-show-ring", label: "Matching circle", value: showRing, onChange: (v) => { showRing = v; scene.setRingVisible(v); } },
          { type: "toggle", id: "fl-show-airports", label: "Airports", value: showAirports, onChange: (v) => { showAirports = v; } },
          { type: "toggle", id: "fl-show-dist", label: "Distances", value: showDistances, onChange: (v) => { showDistances = v; } },
        ],
      },
      {
        id: "fl-all",
        title: "All routes at this scale",
        icon: "sliders",
        collapsible: true,
        defaultOpen: false,
        controls: [
          {
            type: "segmented",
            id: "fl-mode",
            label: "How to compare",
            hint: "Both models are always calculated the same way. Pick what to hold fixed: the airline's time (and work out the speed) or a typical cruise speed (and work out the time).",
            value: compareMode,
            options: COMPARE_MODES.map((m) => ({ value: m.id, label: m.id === "airline-time" ? "Airline time" : "Cruise speed" })),
            onChange: (v) => {
              compareMode = v === "cruise-speed" ? "cruise-speed" : "airline-time";
              audio.sfx("toggle");
              paintPanel();
            },
          },
          { type: "button", id: "fl-open-compare", label: "Compare every route", variant: "secondary", onClick: () => { audio.sfx("select"); sheet.open(document.getElementById("fl-open-compare")); } },
          { type: "custom", id: "fl-table-host", label: "All routes", mount(host) { host.append(tableHost); return { dispose() {} }; } },
        ],
      },
    ];
  };

  // ---- hovering and tapping a flight path
  const tmpV = new THREE.Vector3();
  const tmpUp = new THREE.Vector3();
  const tmpRight = new THREE.Vector3();
  const tagG = new THREE.Vector3();
  const tagF = new THREE.Vector3();
  const project = (p: THREE.Vector3, out: { x: number; y: number }): boolean => {
    tmpV.copy(p).project(stage.camera);
    if (tmpV.z > 1 || tmpV.z < -1) return false;
    out.x = (tmpV.x * 0.5 + 0.5) * window.innerWidth;
    out.y = (-tmpV.y * 0.5 + 0.5) * window.innerHeight;
    return true;
  };
  const hiddenByGlobe = (p: THREE.Vector3): boolean => {
    if (stage.morph > 0.35) return false; // as the labels do: a disc, or a shape part way there, hides nothing
    const c = stage.camera.position;
    return segmentHidesBehindSphere(c.x, c.y, c.z, p.x, p.y, p.z, 1);
  };
  const pickRoute = (): string | null => {
    const hit = scene.pick(ptr.x, ptr.y, ptr.type === "touch" ? 10 : 6, stage.morph, stage.discScale ?? 1, project, hiddenByGlobe);
    return hit ? hit.id : null;
  };
  const cardFor = (_id: string, touch: boolean): void => {
    // round 3: the picture's hover is the chosen route only; its card carries the two numbers for the model being looked at
    void touch;
    card.showMeasure(sel.record ? `${sel.record.from} → ${sel.record.to}` : `${sel.from.iata} → ${sel.to.iata}`, sel.record ? `${sel.record.flightNumber} · ${sel.record.airline}` : "", cmp.measures, viewedModel(stage.morph), ptr.x, ptr.y, mapName());
  };
  let canvasEl: HTMLElement | null = null;
  const setCursor = (on: boolean): void => {
    if (canvasEl) canvasEl.style.cursor = on ? "pointer" : "";
  };
  const hoverMouse = (): void => {
    if (chartHover) return; // the pointer is on a marker in the compare sheet: that already lit the route and showed the card
    if (!ptr.over || ptr.type === "touch" || ptr.down) {
      if (scene.hovered && !(ptr.type === "touch")) scene.setHover(null);
      if (ptr.type !== "touch") card.hide();
      setCursor(false);
      return;
    }
    const id = pickRoute();
    scene.setHover(id);
    setCursor(id !== null);
    if (id === null) card.hide();
    else {
      if (card.id !== id) cardFor(id, false);
      card.move(ptr.x, ptr.y);
    }
  };
  const onMove = (e: PointerEvent): void => {
    const onCanvas = e.target instanceof HTMLCanvasElement;
    canvasEl = onCanvas ? (e.target as HTMLElement) : canvasEl;
    ptr.over = onCanvas;
    ptr.x = e.clientX;
    ptr.y = e.clientY;
    ptr.type = e.pointerType || "mouse";
    if (ptr.down && Math.hypot(e.clientX - ptr.dx, e.clientY - ptr.dy) > 5) ptr.moved = true;
  };
  const onDown = (e: PointerEvent): void => {
    if (!(e.target instanceof HTMLCanvasElement)) {
      // a press anywhere else (the panel, the player, the card) is not a tap on the picture; a touch card only goes away on a tap on the picture itself
      if (!card.root.contains(e.target as Node)) {
        card.hide();
        scene.setHover(null);
      }
      return;
    }
    canvasEl = e.target;
    ptr.down = true;
    ptr.moved = false;
    ptr.dx = ptr.x = e.clientX;
    ptr.dy = ptr.y = e.clientY;
    ptr.type = e.pointerType || "mouse";
    ptr.over = true;
    if (ptr.type !== "touch") {
      card.hide();
      scene.setHover(null);
    }
  };
  const onUp = (e: PointerEvent): void => {
    const wasDown = ptr.down;
    ptr.down = false;
    if (!wasDown || ptr.moved || !(e.target instanceof HTMLCanvasElement)) return;
    ptr.x = e.clientX;
    ptr.y = e.clientY;
    const id = pickRoute();
    if (ptr.type === "touch") {
      // a tap on the chosen route shows its card; a tap on empty picture hides it
      if (id === null) {
        card.hide();
        scene.setHover(null);
      } else {
        scene.setHover(id);
        cardFor(id, true);
      }
      return;
    }
    // a click on the picture no longer chooses a route: only the chosen route can be hovered, and the picker, the table and the chart choose
  };
  const onLeave = (): void => {
    ptr.over = false;
    if (ptr.type !== "touch") {
      card.hide();
      scene.setHover(null);
    }
    setCursor(false);
  };

  // ---- the frame
  function frameUpdate(f: FrameInfo): void {
    const reduced = state.get().reducedMotion;
    if (playing && !reduced) {
      clockH += f.dt * clockRate(tm.spanHours, step);
      if (clockH >= tm.spanHours) {
        clockH = tm.spanHours;
        playing = false;
        audio.sfx("flyEnd");
      }
    }
    hoverMouse();
    // the distance card (and an open hover card) follow the model the picture is closer to
    if (viewedModel(stage.morph) !== measureShown) {
      paintMeasure();
      if (card.visible && card.id === "active") cardFor("active", ptr.type === "touch");
    }
    const t = stage.morph;
    const kk = stage.discScale ?? 1;
    scene.setMap(stage.flatMap);
    scene.refresh(t, kk);
    scene.setResolution(window.innerWidth, window.innerHeight);
    const a = placeOf(sel.from);
    const b = placeOf(sel.to);
    const prog = progressAt(clockH, tm);
    const planes: Partial<Record<PlaneKind, { here: LatLon; ahead: LatLon; reverse?: boolean }>> = {};
    for (const kind of ["globe", "flat", "third"] as const) {
      const p = prog[kind];
      const dp = 0.004;
      const end = p + dp > 1;
      planes[kind] = {
        here: planePlace(kind, p, a, b, k(), mapped, cmp.mapFlight),
        ahead: planePlace(kind, end ? p - dp : p + dp, a, b, k(), mapped, cmp.mapFlight),
        ...(end ? { reverse: true } : {}),
      };
    }
    scene.place(t, kk, stage.camera.position.length(), planes);
    const air = timeOf(sel.record, basis);
    clock.update({ clockH, playing, step, timing: tm, reduced, ...(air ? { airline: { label: basis === "typical" ? "Typical airline time" : "Scheduled airline time", minutes: air.minutes } } : {}), third: showThird, flatSaid: !cmp.mapFlight || cmp.mapFlight.said });
  }

  const debug = {
    get route() { return sel; },
    get matchLat() { return matchLat; },
    get k() { return k(); },
    get clockH() { return clockH; },
    get timing() { return tm; },
    get comparison() { return cmp; },
    get scene() { return scene; },
    get playing() { return playing; },
    get playerCollapsed() { return clock.collapsed; },
    get compareMode() { return compareMode; },
    get hovered() { return scene.hovered; },
    pickAt: (x: number, y: number) => { ptr.x = x; ptr.y = y; return pickRoute(); },
    openCompare: () => sheet.open(null),
    closeCompare: () => sheet.close(false),
    togglePlayer: () => clock.toggle(false),
    setRoute: (from: string, to: string): boolean => {
      const a = byIata.get(from);
      const b = byIata.get(to);
      if (!a || !b) return false;
      setRoute({ from: a, to: b, ...(routes.find((r) => r.from === from && r.to === to) ? { record: routes.find((r) => r.from === from && r.to === to)! } : {}) });
      return true;
    },
    setMatchLat: (v: number) => { const b = activeDiscScale(); if (b) b.choose(v); else { matchLat = v; recompute(); reframe(); } },
    setClock: (h: number) => { clockH = clamp(h, 0, tm.spanHours); playing = false; },
    play: () => togglePlay(),
    CLOCK_SECONDS_AT_1X,
    routeTitle: () => routeTitle(sel),
  };

  return {
    sections,
    async enter() {
      const w = window as unknown as { __parallax?: Record<string, unknown> };
      w.__parallax ??= {};
      w.__parallax["flights"] = debug;
      scope.onDispose(() => {
        if (w.__parallax) delete w.__parallax["flights"];
      });
      const [apRes, rtRes] = await Promise.allSettled([loadAirports(ctx.signal), loadRoutes(ctx.signal)]);
      if (ctx.signal.aborted) return;
      if (apRes.status === "rejected") throw apRes.reason;
      airports = apRes.value;
      byIata = new Map(airports.map((a) => [a.iata, a]));
      if (rtRes.status === "fulfilled") routes = rtRes.value;
      else loadNote = "The list of airline times could not be loaded, so only distances and times at the cruise speed are shown.";

      const q = linkParams();
      const fromQ = byIata.get((q.get("from") ?? "").toUpperCase());
      const toQ = byIata.get((q.get("to") ?? "").toUpperCase());
      const rec = (fromQ && toQ ? routes.find((r) => r.from === fromQ.iata && r.to === toQ.iata) : undefined) ?? (fromQ && toQ ? undefined : routes.find((r) => r.id === DEFAULT_ROUTE_ID && byIata.has(r.from) && byIata.has(r.to)) ?? routes.find((r) => byIata.has(r.from) && byIata.has(r.to)));
      if (fromQ && toQ && fromQ.iata !== toQ.iata) sel = { from: fromQ, to: toQ, ...(rec ? { record: rec } : {}) };
      else if (rec) sel = { from: byIata.get(rec.from)!, to: byIata.get(rec.to)!, record: rec };
      else {
        const [a, b] = [byIata.get("SYD") ?? airports[0]!, byIata.get("SCL") ?? airports[1]!];
        sel = { from: a, to: b };
      }
      const lat = parseLat(q.get("match"));
      // a link's ?match= moves the shared value for this visit only (like ?fov=): it is not saved
      if (lat !== null) {
        matchLat = clampMatchLat(lat);
        activeDiscScale()?.setVisit(matchLat);
      }
      const sp = Number(q.get("speed"));
      if (Number.isFinite(sp) && sp > 0) cruise = clamp(sp, CRUISE_KMH_MIN, CRUISE_KMH_MAX);
      basis = q.get("basis") === "scheduled" ? "scheduled" : defaultBasis(sel.record);
      if (q.get("basis") === "typical" && sel.record?.typicalMin !== undefined) basis = "typical";
      showThird = q.get("third") === "1";

      scope.add(stage.layers.overlay, scene.group);
      scope.onDispose(() => scene.dispose());
      scene.setThirdVisible(showThird);
      recompute();
      const c = Number(q.get("clock"));
      if (q.has("clock") && Number.isFinite(c)) clockH = clamp(c, 0, tm.spanHours);

      stage.setPinVisible?.(false);
      // the route's midpoint stands in for a place while this demo is open (the camera turns to it); the person's own place and view come back on the way out
      const before = state.get();
      scope.onDispose(() => state.set({ place: before.place, view: before.view, placeMotion: before.placeMotion ?? "fly" }));
      state.set({ view: "outside", place: midPlace(), placeMotion: "fly", pickMode: false });
      reframe();
      ctx.overlayRoot.append(clock.root, clock.bead, sheet.root, card.root);
      scope.onDispose(() => {
        clock.root.remove();
        clock.bead.remove();
        sheet.root.remove();
        card.root.remove();
      });
      addEventListener("pointermove", onMove, { passive: true });
      addEventListener("pointerdown", onDown, { passive: true });
      addEventListener("pointerup", onUp, { passive: true });
      document.documentElement.addEventListener("pointerleave", onLeave);
      scope.onDispose(() => {
        removeEventListener("pointermove", onMove);
        removeEventListener("pointerdown", onDown);
        removeEventListener("pointerup", onUp);
        document.documentElement.removeEventListener("pointerleave", onLeave);
        setCursor(false);
      });
      // F folds the player into its bead and back (not while typing, and not with a modifier); the choice is remembered
      const onKey = (e: KeyboardEvent): void => {
        if ((e.key !== "f" && e.key !== "F") || e.ctrlKey || e.metaKey || e.altKey || e.repeat || isTyping(e.target)) return;
        e.preventDefault();
        clock.toggle(true);
      };
      addEventListener("keydown", onKey);
      scope.onDispose(() => removeEventListener("keydown", onKey));
      if (loadPrefs().playerCollapsed) clock.setCollapsed(true);
      scope.onDispose(
        state.subscribe((n, p) => {
          if (n.model !== p.model) reframe();
          if (n.flat.model !== p.flat.model) {
            // another flat map: the numbers, the lines and the framing all follow it
            recompute();
            reframe();
          }
          if (n.flat.matchLatDeg !== p.flat.matchLatDeg) {
            matchLat = clampMatchLat(n.flat.matchLatDeg ?? MATCH_LAT_DEFAULT_DEG);
            recompute();
            reframe();
          }
          if (n.view !== "outside") state.set({ view: "outside" });
        }),
      );
      scope.onDispose(() => {
        stage.setPinVisible?.(true);
        labels.remove("fl-from");
        labels.remove("fl-to");
        labels.remove("fl-dist-g");
        labels.remove("fl-dist-f");
      });
    },
    update: frameUpdate,
    exit() {
      playing = false;
    },
    dispose() {
      stage.setPinVisible?.(true);
    },
  };
}

const demo: DemoModule = { meta, create };
export default demo;
