// Demo 10, "Relative to..." (ARCHITECTURE 6.14; plan docs/NEXT-DEMO-10.md): one instant, five points of view. Pick what holds still and the same moment is redrawn from there; each angle is an arc you can switch on, with its name and
// its value. The Sun, the Earth, the Moon and the stars are the module's own three.js scene drawn through one full-stage inset (the main pass is off); every position and angle comes from src/core/relative.ts, this file draws it.
// Neutral as everywhere: on the globe model the figures are calculations from cited values; on the flat model the screen shows what its sources state, a labelled what-if, or "This model doesn't say". None of the frames is "the real one".
import * as THREE from "three";
import type { Control, DemoContext, DemoInstance, DemoModule, FrameInfo, PanelSection } from "../../contracts/app";
import type { Vec3 } from "../../contracts/core";
import { discSection, flatMapSelectorSection } from "../../app/shared";
import { SAYS_NOTHING, flatStateBlock, gateOf, stageNotice } from "../../app/flatGate";
import { fmtKm } from "../../app/units";
import { flatSunView } from "../../core/flat";
import { bodiesOf } from "../../app/flatGate";
import { parseFlatModel } from "../../core/flat-models";
import { sunAltAz } from "../../core/astro";
import { loadStars } from "../../core/stars";
import { precessFromJ2000 } from "../../core/astro";
import { loadLand } from "../../engine/earthTexture";
import { drawEarth } from "../../engine/earthTexture";
import { OBSERVER_REFERENCE_EASE_SECONDS } from "../../engine/observer-reference";
import { findQuickPlace } from "../../core/places";
import { toPlace } from "../../app/places";
import { el } from "../../ui/dom";
import { icon } from "../../ui/icons";
import {
  ECCENTRICITY, NODE_PERIOD_YEARS, RELATIVE_FRAMES, TIME_SPANS, TRUE_SCALE, angles, bodiesAt, orbitEllipse, relativeReadouts, sceneAt, sceneInEcl, seasonInstants,
  type AngleArc, type RelativeFrame, type TimeSpanId,
} from "../../core/relative";
import { applyPose, applyPoseDir, blendPose, framePose, poseMatrix, scaleMap, scenePositions, type Pose, type ScaleId } from "./frames";
import { RelScene } from "./scene";
import { ArcSet, ChipLayer, arcDegrees, type ArcSpec } from "./arcs";
import { FlatView, flatPose, type FlatGeometry } from "./flat";
import { ARC_ROWS, type ArcId } from "./arcs-list";
import { PRESETS, type Preset, type PresetCtx } from "./presets";
import { meta } from "./meta";
import "./relative.css";

const GLOBE_FRAMES: readonly RelativeFrame[] = ["sun", "stars", "earth", "you", "moon"];
const SHORT: Record<RelativeFrame, string> = { sun: "Sun", stars: "Stars", earth: "Earth", you: "You", moon: "Moon" };
const MS_DAY = 86_400_000;

const cssPx = (name: string, fallback: number): number => { const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)); return Number.isFinite(v) ? v : fallback; };
const dirOfAltAz = (altDeg: number, azDeg: number, o: { up: Vec3; east: Vec3; north: Vec3 }): Vec3 => {
  const a = (altDeg * Math.PI) / 180, z = (azDeg * Math.PI) / 180, ca = Math.cos(a), se = Math.sin(z) * ca, nn = Math.cos(z) * ca, uu = Math.sin(a);
  return [o.east[0] * se + o.north[0] * nn + o.up[0] * uu, o.east[1] * se + o.north[1] * nn + o.up[1] * uu, o.east[2] * se + o.north[2] * nn + o.up[2] * uu];
};
const unitV = (a: Vec3): Vec3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const subV = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dotV = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const fmtDate = (ms: number, withTime = false): string => new Date(ms).toLocaleString("en-AU", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric", ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}) }) + (withTime ? " UTC" : "");
const fmtDay = (ms: number): string => new Date(ms).toLocaleString("en-AU", { timeZone: "UTC", day: "numeric", month: "short" });
const deg2 = (x: number): string => `${(Math.round(x * 100 + 1e-6 * Math.sign(x)) / 100).toFixed(2)}\u00b0`;
const deg3 = (x: number): string => `${x.toFixed(3)}\u00b0`;
const signed = (x: number): string => `${x < 0 ? "\u2212" : "+"}${Math.abs(x).toFixed(2)}\u00b0`;
const eqnum = (n: number): string => n.toLocaleString("en-US", { maximumFractionDigits: 0 });

function create(ctx: DemoContext): DemoInstance {
  const { state, stage, panel, scope } = ctx;
  const root = ctx.overlayRoot;
  const reduced = (): boolean => state.get().reducedMotion === true;
  const isFlat = (): boolean => state.get().model === "flat";
  const flatId = () => parseFlatModel(state.get().flat.model);

  // ---------------------------------------------------------------- the demo's own state
  const S = {
    frame: "sun" as RelativeFrame,
    frameFrom: "sun" as RelativeFrame,
    ease: 1,
    scale: "schematic" as ScaleId,
    exaggerate: false,
    span: "year" as TimeSpanId,
    spanStartMs: 0,
    epochMs: state.get().time.epochMs,
    playing: false,
    speed: 1,
    arcsOn: new Set<ArcId>(["earth-axial-tilt"]),
    place: state.get().place,
    guided: null as { preset: Preset; step: number } | null,
    focusEarth: false,
    zoomed: new Set<string>(),
    flatFrom: "disc" as "disc" | "sun" | "you",
    flatSightOn: true,
    fcam: { disc: { yaw: 0.4, pitch: 0.75, dist: 6 }, sun: { yaw: 0.7, pitch: 0.35, dist: 4 }, you: { yaw: 0, pitch: 0.25, dist: 1 } } as Record<"disc" | "sun" | "you", { yaw: number; pitch: number; dist: number }>,
    cam: {
      sun: { yaw: 0.45, pitch: 0.42, dist: 210 }, stars: { yaw: 0.5, pitch: 0.45, dist: 30 }, earth: { yaw: 0.3, pitch: 0.35, dist: 30 }, you: { yaw: 0, pitch: 0.3, dist: 1 }, moon: { yaw: 0.2, pitch: 0.18, dist: 16 },
    } as Record<RelativeFrame, { yaw: number; pitch: number; dist: number }>,
  };
  const TRUE_DIST: Record<RelativeFrame, number> = { sun: 70000, stars: 30, earth: 30, you: 1, moon: 140 };
  let trueCamSeen = false;

  // ---------------------------------------------------------------- the DOM over the stage
  const drag = el("div", { class: "rl-drag", tabindex: "0", role: "application", "aria-label": "The picture. Drag to turn it, scroll or pinch to zoom, arrow keys to turn." });
  const chipHost = el("div", { class: "rl-chips", "aria-hidden": "true" });
  const framesBar = el("div", { class: "rl-frames", role: "radiogroup", "aria-label": "Relative to" });
  const scaleChip = el("span", { class: "fm-stage-chip rl-scale" });
  const take = el("p", { class: "rl-take", "aria-live": "polite" });
  const guide = el("div", { class: "rl-guide", hidden: true });
  const notice = el("p", { class: "fm-st-note rl-notice", role: "note", hidden: true });
  const playBtn = el("button", { class: "rl-play", type: "button", "aria-label": "Play" }, icon("play", 20));
  const scrub = el("input", { class: "slider", type: "range", min: "0", max: "1000", step: "1", value: "0", "aria-label": "Time" }) as HTMLInputElement;
  const ticks = el("div", { class: "rl-ticks", "aria-hidden": "true" });
  const when = el("output", { class: "rl-when" });
  const dock = el("div", { class: "rl-dock" }, playBtn, el("div", { class: "rl-scrub" }, scrub, ticks), when);
  root.classList.add("rl-root");
  root.append(drag, chipHost, framesBar, scaleChip, take, guide, notice, dock);
  scope.onDispose(() => { root.classList.remove("rl-root", "rl-phone"); root.replaceChildren(); });

  // ---------------------------------------------------------------- the scene, the arcs, the inset
  const rs = new RelScene();
  const chips = new ChipLayer(chipHost);
  const arcSet = new ArcSet(rs.world, chips);
  let box = { x: 0, y: 0, w: 800, h: 600 };
  let phone = false;
  const fv = new FlatView();
  const fArcs = new ArcSet(fv.world, chips);
  const handle = stage.addInset({ scene: rs.scene, camera: rs.camera, rect: () => (box.w > 4 && !isFlat() ? box : null) });
  const handleF = stage.addInset({ scene: fv.scene, camera: fv.camera, rect: () => (box.w > 4 && isFlat() ? box : null) });
  scope.onDispose(() => { handle.dispose(); handleF.dispose(); rs.dispose(); fv.dispose(); arcSet.dispose(); fArcs.dispose(); chips.dispose(); });
  let dirty = true;
  let frameTick = 0;
  const markDirty = (): void => { dirty = true; handle.invalidate(); handleF.invalidate(); };

  const measure = (): void => {
    const w = window.innerWidth, h = window.innerHeight;
    const margin = cssPx("--panel-margin", 16), panelW = cssPx("--panel-w-expanded", 340);
    phone = w <= 640;
    const x1 = phone ? w : w - panelW - 2 * margin;
    let reserve = 0;
    if (phone) { const p = document.querySelector(".panel"); reserve = p ? Math.max(120, h - p.getBoundingClientRect().top + 4) : 300; }
    // phone: the free rectangle is below the frame strip and the scale chip and above the caption, the dock and the sheet
    const top = phone ? 128 : 0, bottom = phone ? 96 : 0;
    const nb = { x: 0, y: top, w: Math.max(160, x1), h: Math.max(150, h - reserve - top - bottom) };
    const changed = nb.w !== box.w || nb.h !== box.h || nb.y !== box.y;
    box = nb;
    root.style.setProperty("--rl-reserve", `${phone ? reserve : 0}px`);
    root.classList.toggle("rl-phone", phone);
    if (changed) markDirty();
  };

  // ---------------------------------------------------------------- stars and the Earth's texture (loaded once)
  const starDirsFor = (epochMs: number, cat: { count: number; ra: Float32Array; dec: Float32Array; mag: Float32Array }, limit: number): { dirs: Float32Array; mags: Float32Array } => {
    const keep: number[] = [];
    for (let i = 0; i < cat.count; i++) if (cat.mag[i]! <= limit) keep.push(i);
    const dirs = new Float32Array(keep.length * 3), mags = new Float32Array(keep.length);
    const eps = (bodiesAt(epochMs).obliquityDeg * Math.PI) / 180, ce = Math.cos(eps), se = Math.sin(eps);
    keep.forEach((i, k) => {
      const p = precessFromJ2000(cat.ra[i]!, cat.dec[i]!, epochMs), ra = (p.raDeg * Math.PI) / 180, de = (p.decDeg * Math.PI) / 180;
      const x = Math.cos(de) * Math.cos(ra), y = Math.cos(de) * Math.sin(ra), z = Math.sin(de);
      dirs[k * 3] = x; dirs[k * 3 + 1] = y * ce + z * se; dirs[k * 3 + 2] = -y * se + z * ce; mags[k] = cat.mag[i]!;
    });
    return { dirs, mags };
  };
  void loadStars(ctx.signal).then((cat) => { const s = starDirsFor(S.epochMs, cat, 5.2); rs.setStars(s.dirs, s.mags); markDirty(); }).catch(() => undefined);
  void loadLand(false).then((land) => { const c = document.createElement("canvas"); c.width = 1024; c.height = 512; drawEarth(c, land); rs.setEarthTexture(c); markDirty(); }).catch(() => undefined);

  // ---------------------------------------------------------------- the clock
  const spanStartFor = (span: TimeSpanId, ms: number): number => {
    if (span === "day") return Math.floor((ms + (S.place.lon / 15) * 3_600_000) / MS_DAY) * MS_DAY - (S.place.lon / 15) * 3_600_000;
    return Date.UTC(new Date(ms).getUTCFullYear(), 0, 1);
  };
  const spanFraction = (): number => Math.max(0, Math.min(1, (S.epochMs - S.spanStartMs) / TIME_SPANS[S.span].ms));
  const setEpoch = (ms: number, fromScrub = false): void => {
    if (!fromScrub && (ms < S.spanStartMs || ms > S.spanStartMs + TIME_SPANS[S.span].ms)) S.spanStartMs = spanStartFor(S.span, ms);
    S.epochMs = ms;
    state.set({ time: { ...state.get().time, epochMs: ms, playing: false, rateSecPerSec: 0 } });
    refreshTime(); refreshAll();
  };
  const setSpan = (sp: TimeSpanId): void => { S.span = sp; S.spanStartMs = spanStartFor(sp, S.epochMs); panel.update("rl-span", { value: sp }); refreshTime(); refreshAll(); };
  const PLAY_SECONDS: Record<TimeSpanId, number> = { day: 72, year: 73, nodal: 75 };
  const setPlaying = (on: boolean): void => {
    S.playing = on && !reduced();
    playBtn.setAttribute("aria-label", S.playing ? "Pause" : "Play");
    playBtn.replaceChildren(icon(S.playing ? "pause" : "play", 20));
    markDirty();
  };
  const tickLabels = (): string[] => {
    if (S.span === "day") return ["00", "06", "12", "18", "24"];
    if (S.span === "year") return ["Jan", "Apr", "Jul", "Oct", "Dec"];
    const y0 = new Date(S.spanStartMs).getUTCFullYear();
    return [0, 0.25, 0.5, 0.75, 1].map((f) => String(Math.round(y0 + f * NODE_PERIOD_YEARS)));
  };
  const refreshTime = (): void => {
    scrub.value = String(Math.round(spanFraction() * 1000));
    when.textContent = S.span === "day" ? `${new Date(S.epochMs).toLocaleString("en-AU", { timeZone: "UTC", hour: "2-digit", minute: "2-digit" })} UTC \u00b7 ${fmtDate(S.epochMs)}` : fmtDate(S.epochMs);
    scrub.setAttribute("aria-valuetext", `${fmtDate(S.epochMs, true)}${S.span === "nodal" ? `, the Moon's node at ${bodiesAt(S.epochMs).nodeDeg.toFixed(1)} degrees` : ""}`);
    ticks.replaceChildren(...tickLabels().map((t) => el("span", { text: t })));
  };
  scrub.addEventListener("input", () => { setPlaying(false); setEpoch(S.spanStartMs + (Number(scrub.value) / 1000) * TIME_SPANS[S.span].ms, true); });
  scrub.addEventListener("keydown", (ev) => {
    const step = S.span === "day" ? 3_600_000 : S.span === "year" ? MS_DAY : 7 * MS_DAY, big = S.span === "day" ? 6 * 3_600_000 : S.span === "year" ? 7 * MS_DAY : 365.25 * MS_DAY;
    const d = ev.key === "ArrowRight" || ev.key === "ArrowUp" ? 1 : ev.key === "ArrowLeft" || ev.key === "ArrowDown" ? -1 : ev.key === "PageUp" ? big / step : ev.key === "PageDown" ? -big / step : 0;
    if (!d) return;
    ev.preventDefault(); setPlaying(false);
    setEpoch(Math.max(S.spanStartMs, Math.min(S.spanStartMs + TIME_SPANS[S.span].ms, S.epochMs + d * step)), true);
  });
  playBtn.addEventListener("click", () => setPlaying(!S.playing));

  // ---------------------------------------------------------------- the frame selector (stage bar and panel: one state)
  const frameNames = (): { id: string; label: string }[] =>
    isFlat() ? [{ id: "disc", label: "The disc" }, { id: "sun", label: "The Sun" }, { id: "you", label: "You" }] : RELATIVE_FRAMES.map((f) => ({ id: f.id, label: f.label }));
  const paintFrames = (): void => {
    framesBar.replaceChildren(el("span", { class: "rl-frames-l", text: "Relative to" }));
    const names = frameNames();
    const cur = isFlat() ? flatFrame : S.frame;
    names.forEach((f) => {
      const b = el("button", { class: "rl-fr", type: "button", role: "radio", "aria-checked": String(f.id === cur), tabindex: f.id === cur ? "0" : "-1", "data-frame": f.id, text: phone ? SHORT[f.id as RelativeFrame] ?? f.label.replace("The ", "") : f.label });
      b.addEventListener("click", () => chooseFrame(f.id));
      b.addEventListener("keydown", (ev) => {
        const i = names.findIndex((n) => n.id === cur), d = ev.key === "ArrowRight" || ev.key === "ArrowDown" ? 1 : ev.key === "ArrowLeft" || ev.key === "ArrowUp" ? -1 : 0;
        if (!d) return;
        ev.preventDefault();
        const n = names[(i + d + names.length) % names.length]!;
        chooseFrame(n.id);
        (framesBar.querySelector(`[data-frame="${n.id}"]`) as HTMLElement | null)?.focus();
      });
      framesBar.append(b);
    });
    framesBar.classList.toggle("is-flat", isFlat());
  };
  /** The arcs that are on when you arrive in a frame (the design's defaults); a preset step sets its own. */
  const FRAME_ARCS: Record<RelativeFrame, ArcId[]> = {
    sun: ["earth-axial-tilt"], stars: ["earth-axial-tilt", "ecliptic-equator"], earth: ["sun-declination", "earth-axial-tilt"], you: ["sun-declination", "noon-sun-height"], moon: ["moon-axis", "moon-orbit-ecliptic"],
  };
  const setArcs = (ids: readonly ArcId[]): void => { S.arcsOn = new Set(ids); S.exaggerate = S.arcsOn.has("orbit-shape"); for (const [id, r] of rowEls) r.btn.setAttribute("aria-pressed", String(S.arcsOn.has(id))); };
  /** You: turn to the noon Sun's side and tilt up so the horizon and the noon Sun are both in view. */
  const aimYou = (): void => {
    if (!snap) return;
    const n = snap.read.noon, c = S.cam.you;
    void n;
    c.yaw = 1.2; // from the east side: the meridian, where the noon Sun stands, is face on
    c.pitch = 0.2;
  };
  let flatFrame: "disc" | "sun" | "you" = "disc";
  const chooseFrame = (id: string): void => {
    if (isFlat()) { if (id === flatFrame) return; S.flatFrom = flatFrame; flatFrame = id as typeof flatFrame; S.ease = reduced() ? 1 : 0; if (flatFrame === "you" && fgeo) S.fcam.you.yaw = flatSunViewAz(); panel.update("rl-frame-flat", { value: id }); paintFrames(); paintTake(); refreshAll(); return; }
    const f = id as RelativeFrame;
    if (f === S.frame) return;
    S.frameFrom = S.frame; S.frame = f; S.ease = reduced() ? 1 : 0; S.focusEarth = false;
    if (!S.guided) setArcs(FRAME_ARCS[f]);
    if (f === "you") { snap = compute(); aimYou(); panel.setSectionOpen?.("rl-you", true); }
    panel.update("rl-frame", { value: f });
    paintFrames(); paintTake(); refreshAll();
  };

  // ---------------------------------------------------------------- one instant, everything computed
  interface Snap {
    g: ReturnType<typeof sceneInEcl>;
    map: ReturnType<typeof scaleMap>;
    pos: ReturnType<typeof scenePositions>;
    arcs: AngleArc[];
    read: ReturnType<typeof relativeReadouts>;
  }
  let snap: Snap | null = null;
  const compute = (): Snap => {
    const place = { lat: S.place.lat, lon: S.place.lon };
    const g = sceneInEcl(S.epochMs, place), map = scaleMap(S.scale), pos = scenePositions(g, map);
    return { g, map, pos, arcs: angles(S.epochMs, place), read: relativeReadouts(S.epochMs, place) };
  };
  const orbitKm = (): readonly Vec3[] => orbitEllipse(Date.UTC(new Date(S.epochMs).getUTCFullYear(), 0, 1), 180);
  let orbitCache: { year: number; pts: readonly Vec3[] } | null = null;
  const orbitFor = (): readonly Vec3[] => { const y = new Date(S.epochMs).getUTCFullYear(); if (!orbitCache || orbitCache.year !== y) orbitCache = { year: y, pts: orbitKm() }; return orbitCache.pts; };
  const seasonsFor = (map: ReturnType<typeof scaleMap>): { name: string; pos: Vec3 }[] => seasonInstants(new Date(S.epochMs).getUTCFullYear()).map((s) => {
    const b = bodiesAt(s.epochMs); return { name: s.name, pos: map.sunToEarth([b.earth[0] - b.sun[0], b.earth[1] - b.sun[1], b.earth[2] - b.sun[2]]) };
  });

  const skyPaths = (g: Snap["g"]): { today: Vec3[]; summer: Vec3[]; winter: Vec3[] } => {
    const place = { lat: S.place.lat, lon: S.place.lon }, o = g.observer;
    const dayStart = (ms: number): number => Math.floor((ms + (place.lon / 15) * 3_600_000) / MS_DAY) * MS_DAY - (place.lon / 15) * 3_600_000;
    const path = (day0: number): Vec3[] => {
      const out: Vec3[] = [];
      for (let k = 0; k <= 48; k++) { const p = sunAltAz(place, day0 + (k / 48) * MS_DAY); if (p.altDeg > -1) out.push(dirOfAltAz(p.altDeg, p.azDeg, o)); }
      return out;
    };
    const yr = new Date(S.epochMs).getUTCFullYear(), seasons = seasonInstants(yr);
    const jun = seasons.find((s) => s.month === "June")!.epochMs, dec = seasons.find((s) => s.month === "December")!.epochMs;
    return { today: path(dayStart(S.epochMs)), summer: path(dayStart(place.lat >= 0 ? jun : dec)), winter: path(dayStart(place.lat >= 0 ? dec : jun)) };
  };

  const arcSpecs = (sn: Snap): ArcSpec[] => {
    const out: ArcSpec[] = [];
    const k = sn.g.bodies, pos = sn.pos, map = sn.map;
    const frame = S.frame;
    ARC_ROWS.forEach((row, i) => {
      if (!S.arcsOn.has(row.id) || !row.core) return;
      const a = sn.arcs.find((x) => x.id === row.core);
      if (!a || !row.frames.includes(frame)) return;
      const origin: Vec3 = a.at === "earth" ? pos.earth : a.at === "moon" ? pos.moon : a.at === "observer" ? pos.observer : [pos.earth[0] + k.nodeLine.ascending[0] * map.moonDistance, pos.earth[1] + k.nodeLine.ascending[1] * map.moonDistance, pos.earth[2] + k.nodeLine.ascending[2] * map.moonDistance];
      const text = row.id === "noon-sun-height" ? (sn.read.noon.belowHorizon ? "Below the horizon at noon" : `Noon Sun ${deg2(a.degrees)}`) : row.id === "moon-orbit-equator" ? `${row.name.replace("Moon\u2019s orbit to equator", "Moon\u2019s orbit to equator (mean)")} ${deg2(a.degrees)}` : row.id === "sun-declination" ? `${row.name} ${signed(sn.read.declinationDeg)}` : `${row.name} ${deg2(a.degrees)}`;
      const you = frame === "you";
      out.push({ id: row.id, text, degrees: a.degrees, a: a.a, b: a.b, origin: you ? pos.observer : origin, colour: row.colour, dashed: row.dashed, magnify: a.degrees < 3 ? 10 : undefined, priority: i, fixedRadius: you ? (row.id === "noon-sun-height" ? 28 : 19) : undefined });
    });
    return out;
  };

  // ---------------------------------------------------------------- camera
  const camState = (): { yaw: number; pitch: number; dist: number } => (isFlat() ? S.fcam[flatFrame] : S.cam[S.frame]);
  /** The flat model's You frame stands at the pin and looks around; the globe's You frame is the dome seen from outside, with you at its centre. */
  const youNow = (): boolean => isFlat() && flatFrame === "you";
  const TAN_HALF = Math.tan((17.5 * Math.PI) / 180);
  /** The camera distance that fits the subject in the free rectangle: the whole orbit (Sun), Earth and the Moon's ring (Earth focus), the Earth and the Moon (Moon frame). Used until you zoom yourself. */
  const fitDist = (): number | null => {
    if (isFlat() || !snap) return null;
    const m = snap.map, asp = Math.min(1, box.w / box.h);
    if (S.frame === "you") return Math.max(30 / TAN_HALF, 47 / (TAN_HALF * Math.min(1.3, box.w / box.h)));
    if (S.frame === "sun") return S.focusEarth ? (m.moonDistance * 1.6) / (TAN_HALF * asp) : S.scale === "schematic" ? (m.orbitRadius * 1.14) / (TAN_HALF * asp) : null;
    if (S.frame === "moon") return (m.moonDistance * 1.5 + 1.2) / (TAN_HALF * asp);
    return null;
  };
  const zoomKey = (): string => `${S.scale}:${S.frame}:${S.focusEarth}`;
  const camDist = (): number => { const c = camState(), f = fitDist(); if (f !== null && !S.zoomed.has(zoomKey())) c.dist = f; return c.dist; };
  /** Where the camera looks, in the frame's own axes: the Sun frame's origin, the Earth in an Earth focus, halfway between the Moon and the Earth in the Moon frame. */
  const camTarget = (): [number, number, number] => {
    if (isFlat() || !snap) return [0, 0, 0];
    if (S.frame === "you") return [0, 17, 0];
    if (S.frame === "sun" && S.focusEarth) { const p = applyPose(currentPose(), snap.pos.earth); return [p[0], p[1], p[2]]; }
    if (S.frame === "moon") { const p = applyPose(currentPose(), snap.pos.earth); return [p[0] / 2, p[1] / 2, p[2] / 2]; }
    return [0, 0, 0];
  };
  const applyCamera = (): void => {
    const c = camState(), cam = isFlat() ? fv.camera : rs.camera, you = youNow();
    cam.aspect = box.w / box.h;
    cam.fov = you ? 80 : 35;
    if (you) {
      cam.position.set(0, 0, 0);
      cam.up.set(0, 1, 0);
      cam.lookAt(Math.sin(c.yaw) * Math.cos(c.pitch), Math.sin(c.pitch), -Math.cos(c.yaw) * Math.cos(c.pitch));
      cam.near = isFlat() ? 0.0004 : 0.05;
    } else {
      const d = isFlat() ? c.dist : camDist(), t = camTarget();
      cam.position.set(t[0] + d * Math.sin(c.yaw) * Math.cos(c.pitch), t[1] + d * Math.sin(c.pitch), t[2] + d * Math.cos(c.yaw) * Math.cos(c.pitch));
      cam.up.set(0, 1, 0);
      cam.lookAt(t[0], t[1], t[2]);
      cam.near = Math.max(isFlat() ? 0.0005 : 0.01, d / 1000);
    }
    cam.far = isFlat() ? 1000 : 1_000_000;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  };
  const distRange = (): [number, number] => {
    if (isFlat()) return flatFrame === "disc" ? [2, 20] : flatFrame === "sun" ? [1, 14] : [1, 1];
    const t = S.scale === "true";
    if (S.frame === "sun" && S.focusEarth) return [3, 400000];
    switch (S.frame) { case "sun": return t ? [4000, 200000] : [20, 500]; case "moon": return t ? [90, 1200] : [3, 60]; case "you": return [60, 300]; default: return [4, 60]; }
  };
  const clampPitch = (p: number): number => Math.max(-1.5, Math.min(S.frame === "you" ? 1.5 : 1.5, p));
  let drags = new Map<number, { x: number; y: number }>();
  let pinch = 0;
  drag.addEventListener("pointerdown", (ev) => { drag.setPointerCapture(ev.pointerId); drags.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); if (drags.size === 2) { const [a, b] = [...drags.values()]; pinch = Math.hypot(a!.x - b!.x, a!.y - b!.y); } });
  drag.addEventListener("pointermove", (ev) => {
    const p = drags.get(ev.pointerId);
    if (!p) return;
    const dx = ev.clientX - p.x, dy = ev.clientY - p.y;
    p.x = ev.clientX; p.y = ev.clientY;
    const c = camState();
    if (drags.size === 2) {
      const [a, b] = [...drags.values()], d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      if (pinch > 0 && !youNow()) { const [lo, hi] = distRange(); c.dist = Math.max(lo, Math.min(hi, camDist() * (pinch / d))); S.zoomed.add(zoomKey()); }
      pinch = d;
    } else {
      const k = youNow() ? -0.004 : 0.006;
      c.yaw -= dx * k; c.pitch = clampPitch(c.pitch + (youNow() ? dy * 0.004 : dy * 0.006));
    }
    markDirty();
  });
  const endDrag = (ev: PointerEvent): void => { drags.delete(ev.pointerId); pinch = 0; };
  drag.addEventListener("pointerup", endDrag); drag.addEventListener("pointercancel", endDrag);
  drag.addEventListener("wheel", (ev) => { ev.preventDefault(); if (youNow()) return; const [lo, hi] = distRange(), c = camState(); c.dist = Math.max(lo, Math.min(hi, camDist() * Math.exp(ev.deltaY * 0.0012))); S.zoomed.add(zoomKey()); markDirty(); }, { passive: false });
  drag.addEventListener("keydown", (ev) => {
    const c = camState(), d = ev.shiftKey ? 0.2 : 0.06;
    const m: Record<string, () => void> = { ArrowLeft: () => (c.yaw -= d), ArrowRight: () => (c.yaw += d), ArrowUp: () => (c.pitch = clampPitch(c.pitch + d)), ArrowDown: () => (c.pitch = clampPitch(c.pitch - d)) };
    const f = m[ev.key];
    if (f) { ev.preventDefault(); f(); markDirty(); }
  });

  // ---------------------------------------------------------------- text: the frame's sentence, the standing scale chip
  const frameInfo = (): { label: string; holdsStill: string; youSee: string } => RELATIVE_FRAMES.find((f) => f.id === S.frame)!;
  const paintTake = (): void => {
    if (isFlat()) { take.textContent = flatTake(); scaleChip.textContent = flatChipText(); panel.update("rl-holds", { value: "" }); return; }
    const f = frameInfo();
    const you = S.frame === "you" ? "The sky dome with you at its centre. At noon the Sun\u2019s height is 90 degrees minus how far you are from the latitude where it is overhead." : null;
    take.textContent = you ?? phone ? f.youSee.split(". ")[0]!.replace(/\.$/, "") + "." : f.youSee;
    scaleChip.textContent = (S.scale === "schematic" ? "Schematic: angles true, sizes and distances not" : "True scale: markers are enlarged") + (S.exaggerate && S.scale === "schematic" ? " \u00b7 orbit off-centre drawn 20\u00d7" : "");
    panel.update("rl-holds", { value: `Holds still: ${f.holdsStill.charAt(0).toLowerCase()}${f.holdsStill.slice(1)}. The picture eases across in half a second.` });
  };
  const flatTake = (): string => {
    const id = flatId(), sunG = gateOf(id, "sun"), moonG = gateOf(id, "moon"), seasonG = gateOf(id, "sun-season");
    const wi = (g: { whatIf: boolean }): string => (g.whatIf ? " (what if)" : "");
    if (flatFrame === "disc") {
      const sun = sunG.shows ? `The Sun circles above it${wi(sunG)}.` : "This model doesn\u2019t say where the Sun is, so it is not drawn.";
      const moon = moonG.shows ? `The Moon circles above it${wi(moonG)}.` : "This model doesn\u2019t say where the Moon is, so it is not drawn.";
      const season = sunG.shows && seasonG.shows ? ` The Sun\u2019s circuit moves between the tropics over the year${wi(seasonG)}.` : "";
      return `The disc stays still. ${sun} ${moon}${season}`;
    }
    if (flatFrame === "sun") return sunG.shows ? `The Sun stays still, so the disc turns beneath it once a day${wi(sunG)}. It is the same circuit seen from the Sun, so no new claim.` : "There is no Sun to hold still: this model doesn\u2019t say where it is, so it is not drawn.";
    return sunG.shows ? `Your horizon stays still. The angle to the Sun follows from its height${sunG.whatIf ? " (what if)" : ", as the sources state it,"} and its distance along the ground.` : "Your horizon stays still. This model doesn\u2019t say where the Sun is, so there is no angle to it.";
  };

  // ---------------------------------------------------------------- the panel: angles, readouts
  const rowEls = new Map<ArcId, { btn: HTMLButtonElement; val: HTMLElement; wrap: HTMLElement }>();
  const anglesHost = el("div", { class: "rl-angles" });
  const notDrawn = el("p", { class: "rl-ah hint", hidden: true });
  const buildAngles = (): void => {
    anglesHost.replaceChildren();
    rowEls.clear();
    for (const row of ARC_ROWS) {
      const btn = el("button", { class: "chip-toggle", type: "button", "aria-pressed": String(S.arcsOn.has(row.id)) }, el("i", { class: `rl-key is-${row.colour}` }), el("span", { text: row.name }));
      btn.addEventListener("click", () => { if (S.arcsOn.has(row.id)) S.arcsOn.delete(row.id); else S.arcsOn.add(row.id); btn.setAttribute("aria-pressed", String(S.arcsOn.has(row.id))); if (row.id === "orbit-shape") { S.exaggerate = S.arcsOn.has("orbit-shape"); paintTake(); } refreshAll(); });
      const val = el("span", { class: "rl-angle-v" });
      const wrap = el("div", { class: "rl-angle" }, btn, val);
      anglesHost.append(wrap);
      rowEls.set(row.id, { btn, val, wrap });
    }
    anglesHost.append(notDrawn);
  };
  buildAngles();
  let notInFrame: string[] = [], notShown: string[] = [];
  const paintNotDrawn = (): void => {
    const t = [notInFrame.length ? `Not drawn in this view: ${notInFrame.join(", ")}.` : "", notShown.length ? `On, but not visible right now (off screen, edge-on or under another label): ${notShown.join(", ")}.` : ""].filter(Boolean).join(" ");
    if (notDrawn.textContent !== t) notDrawn.textContent = t;
    notDrawn.hidden = !t;
  };
  const paintAngles = (sn: Snap): void => {
    const hidden: string[] = [];
    for (const row of ARC_ROWS) {
      const r = rowEls.get(row.id)!;
      const a = row.core ? sn.arcs.find((x) => x.id === row.core) : undefined;
      const seen = row.frames.includes(S.frame);
      r.wrap.classList.toggle("is-none", !seen);
      r.btn.toggleAttribute("aria-disabled", false);
      if (row.id === "orbit-shape") r.val.textContent = ECCENTRICITY.toString();
      else if (row.id === "noon-sun-height") r.val.textContent = !a ? "" : sn.read.noon.belowHorizon ? `${deg2(sn.read.noon.altDeg)} (below the horizon)` : deg2(a.degrees);
      else if (row.id === "earth-axial-tilt") r.val.textContent = a ? `${deg3(a.degrees)} true` : "";
      else if (row.id === "sun-declination") r.val.textContent = signed(sn.read.declinationDeg);
      else r.val.textContent = a ? deg2(a.degrees) : "";
      if (!seen && S.arcsOn.has(row.id)) hidden.push(row.name);
    }
    notInFrame = hidden;
    paintNotDrawn();
  };
  const set = (id: string, value: string): void => panel.update(id, { value });
  /** A long value goes on its own line under its label (the label is never squeezed to a few letters). */
  const tidyReadouts = (): void => {
    for (const r of document.querySelectorAll<HTMLElement>(".panel .readout")) r.classList.toggle("is-long", (r.querySelector(".readout-val")?.textContent?.length ?? 0) > 13);
  };
  const paintReadouts = (sn: Snap): void => {
    const r = sn.read;
    set("rl-r-obl", `${deg3(r.obliquityDeg)} true now (with nutation); ${deg3(r.obliquityMeanDeg)} mean (IAU 2006); NASA rounds to 23.44\u00b0`);
    set("rl-r-dec", `${signed(r.declinationDeg)} now`);
    set("rl-r-decnoon", `${signed(r.noon.declinationAtNoonDeg)} at local solar noon`);
    set("rl-r-moon-true", deg2(r.moonOrbitToEquator.trueDeg));
    set("rl-r-moon-mean", `${deg2(r.moonOrbitToEquator.closedFormDeg)} (mean orbit; ranges 18.3 to 28.6)`);
    set("rl-r-node", `${r.node.nodeDeg.toFixed(1)}\u00b0, turning back ${Math.abs(r.node.degPerYear).toFixed(2)}\u00b0 a year; a turn takes ${NODE_PERIOD_YEARS.toFixed(2)} years`);
    set("rl-r-node-next", `${fmtDate(r.node.nextMaxMs)} (steepest), ${fmtDate(r.node.nextMinMs)} (flattest)`);
    set("rl-r-sunnode", `${r.sunNodeDistanceDeg.toFixed(1)}\u00b0 (an eclipse needs about 17\u00b0 or less at a new or full Moon)`);
    set("rl-r-ecc", `${ECCENTRICITY}; closest about ${fmtDay(r.perihelionMs)}, farthest about ${fmtDay(r.aphelionMs)}`);
    set("rl-r-dist", `${r.sunDistanceAu.toFixed(4)} au now; the distance does not cause the seasons`);
    set("rl-r-lib", `${r.librationLonDeg.toFixed(1)}\u00b0 east\u2013west, ${r.librationLatDeg.toFixed(1)}\u00b0 north\u2013south`.replace(/-/g, "\u2212"));
    set("rl-r-noon", r.noon.belowHorizon ? `${deg2(r.noon.altDeg)}: the Sun is below the horizon at noon` : `${deg2(r.noon.altDeg)} (${r.noon.bearing === "overhead" ? "overhead" : `${r.noon.bearing} of the zenith`})`);
    set("rl-r-noon-range", `${deg2(r.noonAltitudeRangeDeg.winter)} at the winter solstice, ${deg2(r.noonAltitudeRangeDeg.summer)} at the summer solstice`);
  };

  // ---------------------------------------------------------------- the panel definition
  const row = (id: string, label: string, tone: "default" | "model-globe" | "model-flat" | "observed" = "model-globe"): Control => ({ type: "readout", id, label, value: "\u2026", tone });
  const custom = (id: string, label: string, node: HTMLElement): Control => ({ type: "custom", id, label, mount(host) { host.append(node); return { dispose() { node.remove(); } }; } });
  const holds = el("p", { class: "hint" });
  const scaleNote = el("p", { class: "hint" });
  const paintScaleNote = (): void => {
    scaleNote.textContent = S.scale === "schematic" ? "Distances and the Sun's size are shrunk. The Earth and the Moon are in true size ratio. Every angle is exact." : `In this picture the Sun is ${Math.round(TRUE_SCALE.sunWidthInEarths)} Earths wide and ${eqnum(TRUE_SCALE.sunDistanceInEarthRadii)} Earth radii away: the Earth and the Moon are specks. The markers are enlarged so you can find them; angles are true in both.`;
  };
  paintScaleNote();
  const presetHost = el("div", { class: "rl-presets" });
  const flatNoteHost = el("div", { class: "rl-flatstate" });
  const youLinks = el("div", { class: "rl-links" });
  for (const [label, hash] of [["Sunrise and sunset", "#/demo/sunrise-sunset"], ["Lunar eclipse", "#/demo/lunar-eclipse"]] as const) {
    const b = el("button", { class: "btn btn-secondary", type: "button", text: label });
    b.addEventListener("click", () => { location.hash = hash; });
    youLinks.append(b);
  }
  const presetPlaces = ["hervey-bay", "london", "quito", "north-pole", "south-pole"].map((id) => toPlace(findQuickPlace(id)!));

  const sections = (): PanelSection[] => [
    {
      id: "rl-frame", title: "Relative to", icon: "orbit", collapsible: true, defaultOpen: true,
      controls: [
        { type: "segmented", id: "rl-frame", label: "Relative to", value: S.frame, options: GLOBE_FRAMES.map((f) => ({ value: f, label: RELATIVE_FRAMES.find((x) => x.id === f)!.label })), onChange: chooseFrame },
        { type: "segmented", id: "rl-frame-flat", label: "Relative to", value: flatFrame, hidden: true, options: [{ value: "disc", label: "The disc" }, { value: "sun", label: "The Sun" }, { value: "you", label: "You" }], onChange: chooseFrame } as Control,
        custom("rl-holds", "What holds still", holds),
      ],
    },
    {
      id: "rl-time", title: "Time", icon: "clock", collapsible: true, defaultOpen: false,
      controls: [
        { type: "segmented", id: "rl-span", label: "The scrubber covers", value: S.span, options: (Object.keys(TIME_SPANS) as TimeSpanId[]).map((k) => ({ value: k, label: TIME_SPANS[k].label })), onChange: (v) => setSpan(v as TimeSpanId), hint: "Playing moves the scrubber; the shell's clock follows it." },
        { type: "slider", id: "rl-speed", label: "Play speed", min: 0, max: 100, step: 1, value: 33, format: (v) => `${(10 ** ((v - 50) / 50)).toFixed(2)}\u00d7`, shortFormat: (v) => `${(10 ** ((v - 50) / 50)).toFixed(2)}\u00d7`, marks: [{ value: 0, label: "0.1\u00d7" }, { value: 50, label: "1\u00d7", emphasis: true }, { value: 100, label: "10\u00d7" }], snapWithin: 3, onChange: (v) => { S.speed = 10 ** ((v - 50) / 50); } },
        { type: "button", id: "rl-now", label: "Now", variant: "secondary", onClick: () => { setPlaying(false); setEpoch(Date.now()); } },
      ],
    },
    {
      id: "rl-angles", title: "Angles", icon: "sparkle", collapsible: true, defaultOpen: true,
      controls: [
        custom("rl-angles-list", "Angles", el("div", {}, anglesHost, flatAnglesHost)),
        row("rl-f-height", "The Sun\u2019s height above the disc", "model-flat"),
        row("rl-f-circuit", "The Sun\u2019s circuit", "model-flat"),
        row("rl-f-ground", "The Sun from your place", "model-flat"),
        row("rl-f-alt", "The Sun\u2019s angle at your place", "model-flat"),
        row("rl-r-obl", "The Earth's tilt"),
        row("rl-r-dec", "The Sun's declination", "model-globe"),
        row("rl-r-decnoon", "The declination used for the noon height"),
        row("rl-r-moon-mean", "The Moon's orbit to the equator (mean)"),
        row("rl-r-moon-true", "From the Moon's position now"),
        row("rl-r-node", "The Moon's nodes"),
        row("rl-r-node-next", "The nodal cycle"),
        row("rl-r-sunnode", "The Sun to the nearest node"),
        row("rl-r-ecc", "The Earth's orbit"),
        row("rl-r-dist", "Distance to the Sun"),
        row("rl-r-lib", "The Earth in the Moon's sky (libration)"),
      ],
    },
    {
      id: "rl-scale", title: "Scale", icon: "sliders", collapsible: true, defaultOpen: false,
      controls: [
        { type: "segmented", id: "rl-scale-sel", label: "Scale", value: S.scale, options: [{ value: "schematic", label: "Schematic" }, { value: "true", label: "True scale" }], onChange: (v) => { S.scale = v === "true" ? "true" : "schematic"; if (S.scale === "true" && !trueCamSeen) { trueCamSeen = true; } for (const f of GLOBE_FRAMES) S.cam[f].dist = S.scale === "true" ? TRUE_DIST[f] : DEFAULT_DIST[f]; paintScaleNote(); paintTake(); refreshAll(); } },
        custom("rl-scale-note", "What is shrunk", scaleNote),
        row("rl-r-sunw", "The Sun's width"),
        row("rl-r-sund", "The Sun's distance"),
        row("rl-r-moond", "The Moon's distance"),
      ],
    },
    {
      id: "rl-guided", title: "Guided", icon: "star", collapsible: true, defaultOpen: false,
      controls: [custom("rl-presets", "Four questions", presetHost)],
    },
    {
      id: "rl-you", title: "You", icon: "pin", collapsible: true, defaultOpen: false,
      controls: [
        { type: "place", id: "rl-place", label: "Your place", value: S.place, presets: presetPlaces, onChange: (p) => { S.place = p; if (S.span === "day") S.spanStartMs = spanStartFor("day", S.epochMs); refreshTime(); refreshAll(); } },
        row("rl-r-noon", "The noon Sun's height here"),
        row("rl-r-noon-range", "Its range over the year"),
        custom("rl-links", "Related screens", youLinks),
      ],
    },
    {
      id: "rl-flat", title: "Flat model", icon: "flat", collapsible: true, defaultOpen: true, hidden: true,
      controls: [custom("rl-flat-state", "What the flat sources state", flatNoteHost)],
    } as PanelSection,
    discSection(state, panel, {}),
    flatMapSelectorSection(state),
  ];
  const DEFAULT_DIST: Record<RelativeFrame, number> = { sun: 210, stars: 30, earth: 30, you: 1, moon: 16 };

  // ---------------------------------------------------------------- guided presets
  const presetBtns = new Map<string, HTMLButtonElement>();
  for (const p of PRESETS) {
    const b = el("button", { class: "rl-preset", type: "button", "aria-pressed": "false" }, el("span", { class: "rl-preset-t", text: p.title }), el("span", { class: "rl-preset-s", text: `${p.line} \u00b7 ${p.steps.length} steps` }));
    b.addEventListener("click", () => startGuided(p));
    presetHost.append(b);
    presetBtns.set(p.id, b);
  }
  const presetCtx = (): PresetCtx => ({ epochMs: S.epochMs, lat: S.place.lat, lon: S.place.lon });
  const applyStep = (): void => {
    const g = S.guided;
    if (!g) return;
    const st = g.preset.steps[g.step]!;
    if (st.frame && st.frame !== S.frame) chooseFrame(st.frame);
    if (st.span && st.span !== S.span) setSpan(st.span);
    if (st.arcs) setArcs(st.arcs);
    if (st.orbitShape !== undefined) { S.exaggerate = st.orbitShape; if (st.orbitShape) S.arcsOn.add("orbit-shape"); else S.arcsOn.delete("orbit-shape"); rowEls.get("orbit-shape")?.btn.setAttribute("aria-pressed", String(st.orbitShape)); }
    S.focusEarth = !!st.camera?.focus;
    if (st.camera || st.frame) S.zoomed.delete(zoomKey());
    if (st.camera) { const c = S.cam[S.frame]; if (st.camera.yaw !== undefined) c.yaw = st.camera.yaw; if (st.camera.pitch !== undefined) c.pitch = st.camera.pitch; if (st.camera.dist !== undefined && S.scale === "schematic") c.dist = st.camera.dist; }
    if (st.time) { setPlaying(false); setEpoch(st.time(presetCtx())); }
    setPlaying(!!st.play);
    paintTake(); paintGuide(); refreshAll();
  };
  const paintGuide = (): void => {
    const g = S.guided;
    guide.hidden = !g;
    take.hidden = !!g;
    for (const [id, b] of presetBtns) b.setAttribute("aria-pressed", String(g?.preset.id === id));
    if (!g) { guide.replaceChildren(); return; }
    const st = g.preset.steps[g.step]!, n = g.preset.steps.length;
    const text = typeof st.caption === "function" ? st.caption(presetCtx()) : st.caption;
    const back = el("button", { class: "btn btn-secondary", type: "button", text: "Back", ...(g.step === 0 ? { disabled: true } : {}) });
    const next = el("button", { class: "btn btn-primary", type: "button", text: g.step === n - 1 ? "Done" : "Next" });
    const exit = el("button", { class: "link-quiet", type: "button", text: "Exit" });
    back.addEventListener("click", () => { if (S.guided && S.guided.step > 0) { S.guided.step--; applyStep(); } });
    next.addEventListener("click", () => { if (!S.guided) return; if (S.guided.step >= n - 1) endGuided(); else { S.guided.step++; applyStep(); } });
    exit.addEventListener("click", endGuided);
    const links = (g.preset.links ?? []).map((l) => { const a = el("button", { class: "link-quiet", type: "button", text: l.label }); a.addEventListener("click", () => { location.hash = `#/demo/${l.demo}`; }); return a; });
    guide.replaceChildren(el("div", { class: "rl-guide-h" }, el("b", { text: g.preset.title }), el("span", { text: `Step ${g.step + 1} of ${n}` })), el("p", { text }), el("div", { class: "rl-guide-b" }, back, next, ...links, exit));
  };
  const startGuided = (p: Preset): void => {
    if (isFlat()) return;
    S.guided = { preset: p, step: 0 };
    applyStep();
  };
  const endGuided = (): void => { S.guided = null; setPlaying(false); paintGuide(); };

  // ---------------------------------------------------------------- the flat model (stage 2): state block, notice, panel visibility
  const flatChipText = (): string => {
    const g = gateOf(flatId(), "sun"), name = { monopole: "Monopole disc", bipolar: "Bi-polar", periodic: "Pac-Man", plane: "Infinite plane" }[flatId()];
    return `Flat model \u00b7 ${name} \u00b7 ${g.support.status === "stated" ? "stated" : g.support.status === "what-if" ? "What if" : "This model doesn\u2019t say"}`;
  };
  const paintFlat = (): void => {
    const flat = isFlat();
    for (const id of ["rl-frame"]) panel.update(id, { hidden: flat });
    anglesHost.hidden = flat; flatAnglesHost.hidden = !flat;
    for (const id of ["rl-r-obl", "rl-r-dec", "rl-r-decnoon", "rl-r-moon-mean", "rl-r-moon-true", "rl-r-node", "rl-r-node-next", "rl-r-sunnode", "rl-r-ecc", "rl-r-dist", "rl-r-lib", "rl-r-noon", "rl-r-noon-range"]) panel.update(id, { hidden: flat });
    for (const id of ["rl-f-height", "rl-f-circuit", "rl-f-ground", "rl-f-alt"]) panel.update(id, { hidden: !flat });
    if (flat) paintFlatAngles();
    scaleChip.textContent = flat ? flatChipText() : S.scale === "schematic" ? "Schematic: angles true, sizes and distances not" : "True scale: markers are enlarged";
    panel.update("rl-frame-flat", { hidden: !flat });
    panel.update("rl-flat", { hidden: !flat });
    for (const id of ["rl-scale", "rl-guided"]) { const sec = document.querySelector<HTMLElement>(`.panel [data-section="${id}"]`); if (sec) sec.hidden = flat; }
    if (flat && S.guided) { S.guided = null; paintGuide(); }
    flatNoteHost.replaceChildren();
    if (flat) {
      const blk = flatStateBlock(flatId(), bodiesOf("relative"));
      if (blk) flatNoteHost.append(blk);
      const msg = stageNotice(flatId(), bodiesOf("relative"));
      notice.textContent = msg ?? "";
      notice.hidden = !msg;
    } else notice.hidden = true;
    paintFrames(); paintTake();
  };
  void gateOf; void SAYS_NOTHING;

  // ---------------------------------------------------------------- flat: the numbers beside the picture
  let fgeo: FlatGeometry | null = null;
  const flatSunViewNow = () => flatSunView({ lat: S.place.lat, lon: S.place.lon }, S.epochMs, state.get().flat);
  const flatSunViewAz = (): number => (flatSunViewNow().azDeg * Math.PI) / 180;
  const flatDoesntSay: { body: "sun-season" | "moon-tilt" | "moon-axis" | "eclipse-rarity"; label: string }[] = [
    { body: "moon-tilt", label: "The Moon\u2019s orbit tilt" }, { body: "moon-axis", label: "The Moon\u2019s axis" }, { body: "eclipse-rarity", label: "Why eclipses are rare" },
  ];
  const flatAnglesHost = el("div", { class: "rl-angles", hidden: true });
  const flatSightBtn = el("button", { class: "chip-toggle", type: "button", "aria-pressed": "true" }, el("i", { class: "rl-key is-gold" }), el("span", { text: "Sun\u2019s angle at your place" }));
  const flatSightVal = el("span", { class: "rl-angle-v" });
  flatSightBtn.addEventListener("click", () => { S.flatSightOn = !S.flatSightOn; flatSightBtn.setAttribute("aria-pressed", String(S.flatSightOn)); refreshAll(); });
  const flatRowAt = (label: string, val: string, status: "stated" | "what-if" | "none"): HTMLElement => el("div", { class: "rl-angle is-none" }, el("span", { class: "rl-flat-l", text: label }), el("span", { class: "rl-angle-v" }, status === "none" ? el("span", { class: "fm-chip is-none", text: "Doesn\u2019t say" }) : el("span", { text: val })));
  const paintFlatAngles = (): void => {
    flatAnglesHost.replaceChildren(el("div", { class: "rl-angle" }, flatSightBtn, flatSightVal));
    const id = flatId();
    for (const r of flatDoesntSay) { const g = gateOf(id, r.body); flatAnglesHost.append(flatRowAt(r.label, "", g.support.status === "not-stated" ? "none" : "stated")); }
    const ax = gateOf(id, "moon-tilt");
    void ax;
    flatAnglesHost.append(flatRowAt("The Earth\u2019s axial tilt", "", "none"));
  };
  const paintFlatReadouts = (): void => {
    const gs = fv.geometry;
    if (!gs) return;
    const sv = flatSunViewNow(), id = flatId(), sunG = gateOf(id, "sun"), seasonG = gateOf(id, "sun-season");
    flatSightVal.textContent = sunG.shows ? deg2(sv.altDeg) : "";
    set("rl-f-height", sunG.shows ? `${fmtKm(state.get().flat.sunHeightKm, 0)}${sunG.whatIf ? " (what if)" : " (stated)"}` : SAYS_NOTHING);
    set("rl-f-circuit", seasonG.shows ? `${fmtKm(gs.sunCircuitKm, 0)} from the centre now${Math.abs(gs.tropicsKm.south - gs.tropicsKm.north) < 1 ? "" : `; ${fmtKm(Math.min(gs.tropicsKm.south, gs.tropicsKm.north), 0)} to ${fmtKm(Math.max(gs.tropicsKm.south, gs.tropicsKm.north), 0)} over the year`}${seasonG.whatIf ? " (what if)" : " (the size of each circuit is ours)"}` : SAYS_NOTHING);
    set("rl-f-ground", sunG.shows ? `${fmtKm(gs.groundDistanceKm, 0)} along the ground to the point under the Sun` : SAYS_NOTHING);
    set("rl-f-alt", sunG.shows ? `${deg2(sv.altDeg)} above the horizon, bearing ${sv.azDeg.toFixed(0)}\u00b0` : SAYS_NOTHING);
  };

  // ---------------------------------------------------------------- one refresh: compute, paint the panel, lay the scene out
  const refreshAll = (): void => {
    snap = compute();
    if (isFlat()) { layoutFlat(); paintFlatReadouts(); } else { paintAngles(snap); paintReadouts(snap); }
    if (S.guided) paintGuide();
    tidyReadouts();
    markDirty();
  };

  const layoutFlat = (): void => {
    if (!snap) return;
    const id = flatId(), p = state.get().flat;
    const sunG = gateOf(id, "sun");
    fgeo = fv.layout({ params: p, epochMs: S.epochMs, place: { lat: S.place.lat, lon: S.place.lon }, sunDecDeg: snap.read.declinationDeg, obliquityDeg: snap.read.obliquityDeg, frame: flatFrame });
    const specs: ArcSpec[] = [];
    if (sunG.shows && S.flatSightOn) {
      const pin = fgeo.pin, sun = fgeo.sun, o: Vec3 = [pin[0], 0, pin[2]];
      const hor = unitV([sun[0] - pin[0], 0, sun[2] - pin[2]]), tosun = unitV([sun[0] - o[0], sun[1] - o[1], sun[2] - o[2]]);
      const d = arcDegrees(hor, tosun);
      specs.push({ id: "flat-sun-angle", text: `Sun ${deg2(d)}`, degrees: d, a: hor, b: tosun, origin: o, colour: "gold", priority: 0, fixedRadius: flatFrame === "you" ? 0.06 : 0.35 });
    }
    fArcs.set(specs);
  };
  const layoutScene = (): void => {
    if (isFlat()) { layoutFlat(); return; }
    if (!snap) return;
    const sn = snap, k = sn.g.bodies;
    const sunDir = unitV(subV(k.sun, k.earth)), moonDir = unitV(subV(k.moon, k.earth));
    const moonDec = (Math.asin(Math.max(-1, Math.min(1, dotV(moonDir, k.earthAxis))) ) * 180) / Math.PI;
    rs.layout({
      frame: S.frame === ("disc" as never) ? "sun" : S.frame, map: sn.map, bodies: k, pos: sn.pos, observer: sn.g.observer, placeLatLon: { lat: S.place.lat, lon: S.place.lon },
      orbitKm: orbitFor(), seasons: seasonsFor(sn.map), exaggerate: S.exaggerate, showMoonOrbit: S.arcsOn.has("moon-orbit-ecliptic") || S.arcsOn.has("moon-orbit-equator") || S.arcsOn.has("sun-node"), showNodes: S.arcsOn.has("sun-node") || S.arcsOn.has("moon-orbit-ecliptic"),
      sunDecDeg: sn.read.declinationDeg, moonDecDeg: moonDec, obliquityDeg: sn.read.obliquityDeg, sunDir, moonDir, skyPaths: S.frame === "you" ? skyPaths(sn.g) : null,
      unitPerPx: (2 * camDist() * TAN_HALF) / Math.max(1, box.h), focusEarth: S.focusEarth,
    });
    arcSet.set(arcSpecs(sn));
  };

  const currentPose = (): Pose => {
    if (isFlat()) {
      const g = fgeo!, to = flatPose(flatFrame, g);
      return S.ease >= 1 ? to : blendPose(flatPose(S.flatFrom, g), to, S.ease);
    }
    const sn = snap!;
    const to = framePose(S.frame, sn.g, sn.pos);
    if (S.ease >= 1) return to;
    return blendPose(framePose(S.frameFrom, sn.g, sn.pos), to, S.ease);
  };

  const drawChips = (): void => {
    chips.begin(box);
    // body and sky labels first (they are few), then the arcs in priority order
    const flat = isFlat(), world = (flat ? fv.world : rs.world).matrix, cam = flat ? fv.camera : rs.camera;
    (flat ? fArcs : arcSet).update(cam, box, phone ? 42 : 70);
    const v = new THREE.Vector3();
    for (const l of flat ? fv.labels : rs.labels) {
      v.set(l.pos[0], l.pos[1], l.pos[2]).applyMatrix4(world).project(cam);
      if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) continue;
      chips.place(`l-${l.id}`, l.text, `is-label is-${l.cls ?? "ivory"}`, box.x + (v.x * 0.5 + 0.5) * box.w, box.y + (-v.y * 0.5 + 0.5) * box.h - 14);
    }
    chips.end();
    if (!flat) {
      const miss = ARC_ROWS.filter((r) => r.core && S.arcsOn.has(r.id) && r.frames.includes(S.frame) && !arcSet.shown.has(r.id)).map((r) => r.name);
      if (miss.join("|") !== notShown.join("|")) { notShown = miss; paintNotDrawn(); }
    }
  };

  // ---------------------------------------------------------------- state changes from outside (the shell's clock, the Place, the Model)
  scope.onDispose(state.subscribe((n, p) => {
    if (n.model !== p.model || n.flat.model !== p.flat.model) { paintFlat(); refreshAll(); }
    if (n.reducedMotion !== p.reducedMotion && n.reducedMotion) { S.ease = 1; setPlaying(false); }
    if (n.time.epochMs !== p.time.epochMs && n.time.epochMs !== S.epochMs) { S.epochMs = n.time.epochMs; if (S.epochMs < S.spanStartMs || S.epochMs > S.spanStartMs + TIME_SPANS[S.span].ms) S.spanStartMs = spanStartFor(S.span, S.epochMs); refreshTime(); refreshAll(); }
  }));
  const onResize = (): void => { measure(); paintFrames(); paintTake(); };
  window.addEventListener("resize", onResize);
  scope.onDispose(() => window.removeEventListener("resize", onResize));

  // ---------------------------------------------------------------- lifecycle
  return {
    sections,
    async enter() {
      stage.setPinVisible?.(false);
      stage.setMainPassEnabled?.(false);
      scope.onDispose(() => { stage.setPinVisible?.(true); stage.setMainPassEnabled?.(true); });
      state.set({ compare: false, view: "outside", pickMode: false });
      scope.onDispose(state.subscribe((nx) => { if (nx.view !== "outside") state.set({ view: "outside" }); }));
      // the read-only test hook (6.14.8, D112): in dev, in a build opened with ?relative-test=1, or when a test sets globalThis.__RELATIVE_TEST__; removed on dispose
      if (import.meta.env?.DEV || (globalThis as { __RELATIVE_TEST__?: boolean }).__RELATIVE_TEST__ || /[?&]relative-test=1\b/.test(location.search)) {
        const A = (v: readonly number[]): { x: number; y: number; z: number } => ({ x: v[0]!, y: v[1]!, z: v[2]! });
        /** A vector in the frame's own coordinates (x, y, z) as it is drawn after the frame matrix: X right, Y up (the frame's z), Z toward the viewer (minus the frame's y). */
        const drawn = (v: readonly number[]): { x: number; y: number; z: number } => A([v[0]!, v[2]!, -v[1]!]);
        const hook = {
          setFrame: (f: RelativeFrame) => { chooseFrame(f); S.ease = 1; refreshAll(); },
          setScale: (s: ScaleId) => { S.scale = s; panel.update("rl-scale-sel", { value: s }); refreshAll(); },
          setEpoch: (ms: number) => setEpoch(ms),
          setPlace: (lat: number, lon: number) => { S.place = { ...S.place, lat, lon }; refreshAll(); },
          /** frame, scale, instant, the ease (0 to 1), and every vector in the CURRENT frame's axes after the frame matrix. bodiesKm is the same rigid transform of the true kilometre positions, so it does not depend on the scale;
           *  bodiesScene is as drawn (scene units): only directions measured at one body are scale-independent there. Directions are unit vectors and identical in all five frames up to the frame's rotation. */
          frameState: () => {
            const sn = snap ?? compute(), pose = currentPose(), place = { lat: S.place.lat, lon: S.place.lon };
            const ap = (p: Vec3): Vec3 => applyPose(pose, p), ad = (d: Vec3): Vec3 => applyPoseDir(pose, d);
            const k = sn.g.bodies, o = sn.g.observer, sc = sceneAt(S.epochMs, place, S.frame === ("disc" as never) ? "sun" : S.frame);
            return {
              frame: isFlat() ? flatFrame : S.frame, model: state.get().model, scale: S.scale, epochMs: S.epochMs, ease: S.ease,
              bodiesScene: { sun: A(ap(sn.pos.sun)), earth: A(ap(sn.pos.earth)), moon: A(ap(sn.pos.moon)), observer: A(ap(sn.pos.observer)) },
              bodiesKm: { sun: drawn(sc.sun), earth: drawn(sc.earth), moon: drawn(sc.moon), observer: drawn(sc.observer) },
              spinAxis: A(ad(k.earthAxis)), moonOrbitNormal: A(ad(k.moonOrbitNormal)), moonPole: A(ad(k.moonPole)), eclipticNorth: A(ad([0, 0, 1])),
              observer: { position: A(ap(sn.pos.observer)), up: A(ad(o.up)), east: A(ad(o.east)), north: A(ad(o.north)) },
              arcs: [...arcSet.shown.entries()].map(([id, d]) => ({ id, degrees: d })),
              chips: chipHost.querySelectorAll(".rl-chip:not([hidden])").length,
              flat: isFlat() ? { sunDrawn: gateOf(flatId(), "sun").shows, moonDrawn: gateOf(flatId(), "moon").shows } : null,
            };
          },
        };
        (window as unknown as Record<string, unknown>)["__relative"] = hook;
        scope.onDispose(() => { delete (window as unknown as Record<string, unknown>)["__relative"]; });
      }
      S.spanStartMs = spanStartFor(S.span, S.epochMs);
      set("rl-r-sunw", `${Math.round(TRUE_SCALE.sunWidthInEarths)} Earths`);
      set("rl-r-sund", `${eqnum(TRUE_SCALE.sunDistanceInEarthRadii)} Earth radii`);
      set("rl-r-moond", `${TRUE_SCALE.moonDistanceInEarthRadii.toFixed(1)} Earth radii`);
      measure();
      paintFlat();
      refreshTime();
      refreshAll();
      panel.setSectionOpen?.("model", false);
      if (phone) panel.setSectionOpen?.("rl-frame", false);
      requestAnimationFrame(() => { panel.setSectionOpen?.("model", false); if (phone) panel.setSectionOpen?.("rl-frame", false); });
      markDirty();
    },
    update(f: FrameInfo) {
      const dt = Math.min(0.05, f.dt);
      let moving = false;
      if (phone && (frameTick = (frameTick + 1) % 15) === 0) measure(); // the bottom sheet moves (open, collapsed, dragged)
      if (S.ease < 1) { S.ease = Math.min(1, S.ease + dt / OBSERVER_REFERENCE_EASE_SECONDS); moving = true; }
      if (S.playing) {
        const span = TIME_SPANS[S.span].ms;
        const next = S.epochMs + ((dt * span) / PLAY_SECONDS[S.span]) * S.speed;
        S.epochMs = next > S.spanStartMs + span ? S.spanStartMs + (next - (S.spanStartMs + span)) : next;
        state.set({ time: { ...state.get().time, epochMs: S.epochMs, playing: false, rateSecPerSec: 0 } });
        refreshTime(); snap = compute(); paintAngles(snap); paintReadouts(snap);
        moving = true;
      }
      if (!(moving || dirty)) return;
      dirty = false;
      if (!snap) snap = compute();
      layoutScene();
      applyCamera();
      if (isFlat()) fv.setPose(poseMatrix(currentPose())); else { rs.setPose(poseMatrix(currentPose())); rs.world.updateMatrixWorld(true); }
      drawChips();
      if (moving) handle.invalidate();
    },
    exit() {},
    dispose() {
      stage.setPinVisible?.(true);
      stage.setMainPassEnabled?.(true);
    },
  };
}

const demo: DemoModule = { meta, create };
export default demo;
