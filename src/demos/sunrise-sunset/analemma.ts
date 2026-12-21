import * as THREE from "three";
import type { DemoContext, FrameInfo, PanelSection } from "../../contracts/app";
import type { FlatParams, LatLon } from "../../contracts/core";
import { analemmaEpochs, analemmaKeyDates, clockHours, eotSentence, standardOffsetHours, type AnalemmaKeyDate } from "../../core/analemma";
import { sunAltAz, sunFull, subsolarPoint } from "../../core/astro";
import { flatSunView } from "../../core/flat";
import { isBelowHorizon } from "../../core/analemma-sky";
import { currentSettings } from "../../app/settings";
import { SAYS_NOTHING, gateNow, whyNot } from "../../app/flatGate";
import { morphFrame } from "../../engine/morph";

// ARCHITECTURE 6.14 (Analemma). The Sun at the same clock time on days about four apart through one year. Observer view: the figure in the
// sky where the person stands (the globe's Sun, or the flat model's own Sun through the same alt/az path Sunrise already uses). Outside
// view: the ground figure of the point under the Sun at that clock time. Off by default; nothing here is drawn unless the toggle is on.

const DEG = Math.PI / 180;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const R_SKY = 48; // inside the observer sky shell (50) and the camera's far plane
const STEP_DAYS = 4;
const MAX_PTS = 128;
const AMBER = new THREE.Color(0xf2c56e);

type Kind = 0 | 1 | 2 | 3; // 0 sample, 1 solstice or equinox, 2 today's ring, 3 today's dot

const VERT = /* glsl */ `
  attribute float aAlpha;
  attribute float aKind;
  uniform float uPx;
  varying float vAlpha;
  varying float vKind;
  void main() {
    vAlpha = aAlpha;
    vKind = aKind;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    float s = aKind > 2.5 ? 6.0 : aKind > 1.5 ? 20.0 : aKind > 0.5 ? 10.0 : 7.0;
    gl_PointSize = s * uPx;
  }
`;
const FRAG = /* glsl */ `
  precision mediump float;
  uniform vec3 uColor;
  varying float vAlpha;
  varying float vKind;
  void main() {
    float r = length(gl_PointCoord - vec2(0.5)) * 2.0;
    if (vKind > 1.5 && vKind < 2.5) {
      float a = smoothstep(1.0, 0.9, r) * smoothstep(0.66, 0.76, r);
      gl_FragColor = vec4(1.0, 0.94, 0.74, a * vAlpha);
      return;
    }
    if (vKind > 2.5) {
      gl_FragColor = vec4(1.0, 0.96, 0.82, smoothstep(1.0, 0.8, r) * vAlpha);
      return;
    }
    float core = smoothstep(0.62, 0.5, r);
    float halo = smoothstep(1.0, 0.86, r) * (1.0 - core);
    vec3 c = mix(vec3(0.03, 0.04, 0.07), uColor, core);
    gl_FragColor = vec4(c, (core + halo * 0.55) * vAlpha);
  }
`;

class Figure {
  readonly group = new THREE.Group();
  readonly pos = new Float32Array(MAX_PTS * 3);
  readonly alpha = new Float32Array(MAX_PTS);
  readonly kind = new Float32Array(MAX_PTS);
  readonly solid = new Float32Array(MAX_PTS * 6);
  readonly dashed = new Float32Array(MAX_PTS * 6);
  readonly points: THREE.Points;
  readonly solidLines: THREE.LineSegments;
  readonly dashedLines: THREE.LineSegments;
  private readonly mat: THREE.ShaderMaterial;
  private readonly lmat: THREE.LineBasicMaterial;
  private readonly dmat: THREE.LineBasicMaterial;
  count = 0;

  constructor(depthTest: boolean) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aAlpha", new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aKind", new THREE.BufferAttribute(this.kind, 1).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 0);
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uPx: { value: 1 }, uColor: { value: AMBER } }, transparent: true, depthTest, depthWrite: false });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 42;
    this.points.onBeforeRender = (r): void => {
      this.mat.uniforms["uPx"]!.value = r.getRenderTarget() ? 1 : r.getPixelRatio();
    };
    const lineGeo = (arr: Float32Array): THREE.BufferGeometry => {
      const l = new THREE.BufferGeometry();
      l.setAttribute("position", new THREE.BufferAttribute(arr, 3).setUsage(THREE.DynamicDrawUsage));
      l.setDrawRange(0, 0);
      return l;
    };
    this.lmat = new THREE.LineBasicMaterial({ color: AMBER, transparent: true, opacity: 0.55, depthTest, depthWrite: false });
    this.dmat = new THREE.LineBasicMaterial({ color: AMBER, transparent: true, opacity: 0.28, depthTest, depthWrite: false });
    this.solidLines = new THREE.LineSegments(lineGeo(this.solid), this.lmat);
    this.dashedLines = new THREE.LineSegments(lineGeo(this.dashed), this.dmat);
    for (const o of [this.solidLines, this.dashedLines]) {
      o.frustumCulled = false;
      o.renderOrder = 41;
    }
    this.group.add(this.solidLines, this.dashedLines, this.points);
    this.group.visible = false;
  }

  /** Fill from `n` points in `pos`, then build the joining segments (a dash for each segment that has an end below the horizon). */
  commit(nSamples: number, up: ArrayLike<boolean>): void {
    this.count = Math.min(MAX_PTS, this.count);
    let s = 0;
    let d = 0;
    for (let i = 0; i < nSamples; i++) {
      const j = (i + 1) % nSamples;
      const ax = this.pos[i * 3]!;
      const ay = this.pos[i * 3 + 1]!;
      const az = this.pos[i * 3 + 2]!;
      const bx = this.pos[j * 3]!;
      const by = this.pos[j * 3 + 1]!;
      const bz = this.pos[j * 3 + 2]!;
      if (up[i] && up[j]) {
        this.solid.set([ax, ay, az, bx, by, bz], s);
        s += 6;
      } else {
        // the first half only, so the pieces read as dashes
        this.dashed.set([ax, ay, az, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2], d);
        d += 6;
      }
    }
    this.solidLines.geometry.setDrawRange(0, s / 3);
    this.dashedLines.geometry.setDrawRange(0, d / 3);
    this.points.geometry.setDrawRange(0, this.count);
    for (const k of ["position"] as const) {
      (this.solidLines.geometry.getAttribute(k) as THREE.BufferAttribute).needsUpdate = true;
      (this.dashedLines.geometry.getAttribute(k) as THREE.BufferAttribute).needsUpdate = true;
      (this.points.geometry.getAttribute(k) as THREE.BufferAttribute).needsUpdate = true;
    }
    (this.points.geometry.getAttribute("aAlpha") as THREE.BufferAttribute).needsUpdate = true;
    (this.points.geometry.getAttribute("aKind") as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.points.geometry.dispose();
    this.solidLines.geometry.dispose();
    this.dashedLines.geometry.dispose();
    this.mat.dispose();
    this.lmat.dispose();
    this.dmat.dispose();
  }
}

export interface AnalemmaLayer {
  section(): PanelSection;
  /** Every frame, after the stage has laid out the sky. Cheap when off. */
  update(f: FrameInfo): void;
  /** At most a few times a second: the readouts. */
  updateText(f: FrameInfo): void;
  isOn(): boolean;
  dispose(): void;
}

export function createAnalemma(ctx: DemoContext): AnalemmaLayer {
  const { stage, scope } = ctx;
  let on = false;
  const obsFig = new Figure(false);
  const outFig = new Figure(true);
  const obsKeyLabels: { id: string; name: string; alt: number; az: number }[] = [];
  const outKeyLabels: { id: string; name: string; x: number; y: number; z: number }[] = [];
  const todayObs = { alt: 0, az: 0, up: false };
  const todayOut = { x: 0, y: 0, z: 0 };
  let obsKey = "";
  let outKey = "";
  let outMorph = -1;
  let summaryText = "—";
  let rangeKey = "";
  let keyDays: { year: number; off: number; days: AnalemmaKeyDate[] } | null = null;
  const offCache = new Map<string, number>();

  const stdOffset = (tz: string, year: number): number => {
    const k = `${tz}|${year}`;
    let v = offCache.get(k);
    if (v === undefined) {
      v = standardOffsetHours(tz, year);
      offCache.set(k, v);
    }
    return v;
  };

  const flatKey = (p: FlatParams): string => `${p.model ?? "monopole"}|${p.sunHeightKm}|${p.sunDiameterKm}|${p.matchLatDeg ?? "d"}|${p.discK ?? "k"}|${p.lightRadiusKm}`;
  const dirOf = (out: number[], o: number, altDeg: number, azDeg: number): void => {
    const a = altDeg * DEG;
    const z = azDeg * DEG;
    out[o] = Math.sin(z) * Math.cos(a) * R_SKY;
    out[o + 1] = Math.sin(a) * R_SKY;
    out[o + 2] = -Math.cos(z) * Math.cos(a) * R_SKY;
  };
  const tmp = [0, 0, 0];

  // ---- panel
  const section = (): PanelSection => ({
    id: "analemma",
    title: "Analemma",
    icon: "sun",
    defaultOpen: false,
    collapsible: true,
    controls: [
      {
        type: "toggle",
        id: "analemma-on",
        label: "Show the analemma",
        hint: "The Sun's place in the sky at this time of day, on days about four apart through one year: a figure of eight. Uses standard time, with no daylight saving.",
        value: on,
        onChange: (v) => {
          on = v;
          obsKey = "";
          outKey = "";
          ctx.audio.sfx("toggle");
        },
      },
      { type: "readout", id: "an-clock", label: "Clock time", value: "—", hint: "The time of day every dot is for, in the place's standard time (no daylight-saving jumps)." },
      { type: "readout", id: "an-eot", label: "Equation of time today", value: "—", hint: "Apparent minus mean solar time (Meeus, chapter 28). It is the same on both models: it comes from the Sun's computed position." },
      { type: "readout", id: "an-dec", label: "Declination today", value: "—", hint: "How far north or south of the celestial equator the Sun is today." },
      { type: "readout", id: "an-range", label: "Height of the figure", value: "—", hint: "Lowest to highest dot, degrees above the horizon, in the model on screen." },
    ],
  });

  // ---- key dates (the dates only change with the year and the offset)
  const keysFor = (year: number, off: number): AnalemmaKeyDate[] => {
    if (!keyDays || keyDays.year !== year || keyDays.off !== off) keyDays = { year, off, days: analemmaKeyDates(year, off, 12) };
    return keyDays.days;
  };

  function altAzFn(p: LatLon, flatModel: boolean, flat: FlatParams): (epochMs: number) => { altDeg: number; azDeg: number } {
    return flatModel ? (e) => flatSunView(p, e, flat) : (e) => sunAltAz(p, e);
  }

  // The figure's height range for the place and model on screen. Worked out from the state alone (cached), so the readout follows a place or
  // model change immediately, also while the camera is still flying and the observer's figure is not being drawn.
  // a number to one decimal with a real minus sign (U+2212) or a plus, and never a signed zero ("−0.0")
  const signed = (n: number): string => {
    const s = Math.abs(n).toFixed(1);
    return Number(s) === 0 ? "0.0" : `${n < 0 ? "\u2212" : "+"}${s}`;
  };
  const minus = (n: number): string => (Math.round(n) < 0 ? `\u2212${Math.abs(Math.round(n))}` : String(Math.abs(Math.round(n))));
  function rangeFor(f: FrameInfo, flatModel: boolean): string {
    const s = f.state;
    const p = s.place;
    const tz = p.timezone ?? "UTC";
    const off = stdOffset(tz, new Date(f.epochMs).getUTCFullYear());
    const clockH = clockHours(f.epochMs, off);
    const year = new Date(f.epochMs + off * HOUR).getUTCFullYear();
    const key = `${p.lat.toFixed(3)},${p.lon.toFixed(3)},${tz},${flatModel ? flatKey(s.flat) : "g"},${year},${Math.floor(clockH * 60)}`;
    if (key === rangeKey) return summaryText;
    rangeKey = key;
    const aa = altAzFn(p, flatModel, s.flat);
    let lo = Infinity;
    let hi = -Infinity;
    for (const e of analemmaEpochs(year, off, clockH, STEP_DAYS)) {
      const a = aa(e.epochMs);
      lo = Math.min(lo, a.altDeg);
      hi = Math.max(hi, a.altDeg);
    }
    summaryText = `${minus(lo)}\u00b0 to ${minus(hi)}\u00b0 (${Math.round(hi - lo)}\u00b0 tall)`;
    return summaryText;
  }

  // ---- the observer's sky
  function rebuildObserver(f: FrameInfo, flatModel: boolean): void {
    const s = f.state;
    const p = s.place;
    const tz = p.timezone ?? "UTC";
    const year0 = new Date(f.epochMs).getUTCFullYear();
    const off = stdOffset(tz, year0);
    const clockH = clockHours(f.epochMs, off);
    const year = new Date(f.epochMs + off * HOUR).getUTCFullYear();
    const key = `${p.lat.toFixed(3)},${p.lon.toFixed(3)},${tz},${flatModel ? flatKey(s.flat) : "g"},${year},${Math.floor(clockH * 60)}`;
    if (key === obsKey) return;
    obsKey = key;
    const aa = altAzFn(p, flatModel, s.flat);
    const eps = analemmaEpochs(year, off, clockH, STEP_DAYS);
    const n = eps.length;
    const ups: boolean[] = [];
    let i = 0;
    for (const e of eps) {
      const a = aa(e.epochMs);
      dirOf(tmp, 0, a.altDeg, a.azDeg);
      obsFig.pos.set(tmp, i * 3);
      obsFig.kind[i] = 0;
      obsFig.alpha[i] = !isBelowHorizon(a.altDeg) ? 0.95 : 0.3;
      ups.push(!isBelowHorizon(a.altDeg));
      i++;
    }
    obsKeyLabels.length = 0;
    const start = Date.UTC(year, 0, 1);
    for (const k of keysFor(year, off)) {
      const a = aa(start + k.doy * DAY + (clockH - off) * HOUR);
      dirOf(tmp, 0, a.altDeg, a.azDeg);
      obsFig.pos.set(tmp, i * 3);
      obsFig.kind[i] = 1;
      obsFig.alpha[i] = !isBelowHorizon(a.altDeg) ? 1 : 0.35;
      obsKeyLabels.push({ id: `an-key-${obsKeyLabels.length}`, name: k.name, alt: a.altDeg, az: a.azDeg });
      i++;
    }
    const t = aa(f.epochMs);
    todayObs.alt = t.altDeg;
    todayObs.az = t.azDeg;
    todayObs.up = !isBelowHorizon(t.altDeg);
    for (const kd of [2, 3] as Kind[]) {
      dirOf(tmp, 0, t.altDeg, t.azDeg);
      obsFig.pos.set(tmp, i * 3);
      obsFig.kind[i] = kd;
      obsFig.alpha[i] = todayObs.up ? 1 : 0.45;
      i++;
    }
    obsFig.count = i;
    obsFig.commit(n, ups);
  }

  // ---- the ground figure, seen from outside
  function rebuildOutside(f: FrameInfo): void {
    const s = f.state;
    const p = s.place;
    const tz = p.timezone ?? "UTC";
    const year0 = new Date(f.epochMs).getUTCFullYear();
    const off = stdOffset(tz, year0);
    const clockH = clockHours(f.epochMs, off);
    const year = new Date(f.epochMs + off * HOUR).getUTCFullYear();
    const key = `${p.timezone},${year},${Math.floor(clockH * 60)},${flatKey(s.flat)}`;
    if (key === outKey && Math.abs(f.morph - outMorph) < 1e-4) return;
    outKey = key;
    outMorph = f.morph;
    const eps = analemmaEpochs(year, off, clockH, STEP_DAYS);
    const n = eps.length;
    const ups: boolean[] = [];
    const place = (ll: LatLon, o: number): void => {
      const fr = stage.surfaceFrame?.(ll.lat, ll.lon, f.morph) ?? morphFrame(ll.lat, ll.lon, f.morph, undefined, stage.discScale ?? 1);
      outFig.pos[o] = fr.position.x + fr.up.x * 0.006;
      outFig.pos[o + 1] = fr.position.y + fr.up.y * 0.006;
      outFig.pos[o + 2] = fr.position.z + fr.up.z * 0.006;
    };
    let i = 0;
    for (const e of eps) {
      place(subsolarPoint(e.epochMs), i * 3);
      outFig.kind[i] = 0;
      outFig.alpha[i] = 0.95;
      ups.push(true);
      i++;
    }
    outKeyLabels.length = 0;
    const start = Date.UTC(year, 0, 1);
    for (const k of keysFor(year, off)) {
      place(subsolarPoint(start + k.doy * DAY + (clockH - off) * HOUR), i * 3);
      outFig.kind[i] = 1;
      outFig.alpha[i] = 1;
      outKeyLabels.push({ id: `an-key-${outKeyLabels.length}`, name: k.name, x: outFig.pos[i * 3]!, y: outFig.pos[i * 3 + 1]!, z: outFig.pos[i * 3 + 2]! });
      i++;
    }
    const now = subsolarPoint(f.epochMs);
    for (const kd of [2, 3] as Kind[]) {
      place(now, i * 3);
      outFig.kind[i] = kd;
      outFig.alpha[i] = 1;
      todayOut.x = outFig.pos[i * 3]!;
      todayOut.y = outFig.pos[i * 3 + 1]!;
      todayOut.z = outFig.pos[i * 3 + 2]!;
      i++;
    }
    outFig.count = i;
    outFig.commit(n, ups);
  }

  // ---- labels: the four key dates and "Today", anchored on the figure the person is looking at. Names come from the dates, so they are set
  // once they are known and again if the year changes.
  const labelIds: string[] = [];
  const keyAnchor = (k: number) => (out: THREE.Vector3, f: FrameInfo): boolean => {
    if (!on || !currentSettings().labels.sun) return false;
    if (f.mode === "observer") {
      const l = obsKeyLabels[k];
      if (!obsFig.group.visible || !l || isBelowHorizon(l.alt)) return false;
      dirOf(tmp, 0, l.alt, l.az);
      out.set(tmp[0]!, tmp[1]!, tmp[2]!);
      return true;
    }
    if (f.mode === "title" || !outFig.group.visible) return false;
    const l = outKeyLabels[k];
    if (!l) return false;
    out.set(l.x, l.y, l.z);
    return true;
  };
  let labelled = "";
  const relabel = (list: readonly { name: string }[]): void => {
    const names = list.map((l) => l.name);
    if (names.join() === labelled) return;
    labelled = names.join();
    names.forEach((text, k) => {
      const id = `an-key-${k}`;
      if (!labelIds.includes(id)) labelIds.push(id);
      ctx.labels.set({ id, text, kind: "sun", anchor: keyAnchor(k) });
    });
  };

  ctx.labels.set({
    id: "an-today",
    text: "Today",
    kind: "sun",
    anchor(out, f) {
      if (!on || !currentSettings().labels.sun) return false;
      if (f.mode === "observer") {
        if (!obsFig.group.visible || !todayObs.up) return false;
        dirOf(tmp, 0, todayObs.alt + 2.2, todayObs.az);
        out.set(tmp[0]!, tmp[1]!, tmp[2]!);
        return true;
      }
      if (f.mode === "title" || !outFig.group.visible) return false;
      out.set(todayOut.x, todayOut.y + 0.02, todayOut.z);
      return true;
    },
  });

  scope.add(stage.layers.overlay, outFig.group);
  let obsParent: THREE.Object3D | null = null;
  scope.onDispose(() => {
    for (const id of [...labelIds, "an-today"]) ctx.labels.remove(id);
    obsFig.dispose();
    outFig.dispose();
  });

  return {
    section,
    isOn: () => on,
    update(f) {
      const s = f.state;
      const observer = f.mode === "observer";
      const outside = f.mode === "outside" || f.mode === "transition";
      const flatModel = f.morph >= 0.5;
      const sunShown = !flatModel || gateNow(s, "sun").shows; // a map that does not place the Sun has no figure to draw (D71)
      const showObs = on && observer && sunShown;
      const showOut = on && outside && sunShown;
      obsFig.group.visible = showObs;
      outFig.group.visible = showOut;
      if (showObs) {
        // The figure is written in the observer's own frame (x east, y up, -z north), so it sits in the sky layer of the model on screen under
        // the inverse of that layer's matrix: the layer then carries it to the observer frame unchanged.
        const layer = flatModel ? stage.layers.skyFlat : stage.layers.skyGlobe;
        if (obsParent !== layer) {
          obsFig.group.removeFromParent();
          layer.add(obsFig.group);
          obsParent = layer;
        }
        obsFig.group.matrixAutoUpdate = false;
        obsFig.group.matrix.copy(layer.matrix).invert();
        obsFig.group.matrixWorldNeedsUpdate = true;
        rebuildObserver(f, flatModel);
        outKey = "";
      } else if (showOut) {
        rebuildOutside(f);
        obsKey = "";
      }
      if (showObs || showOut) relabel(showObs ? obsKeyLabels : outKeyLabels);
    },
    updateText(f) {
      const s = f.state;
      const p = s.place;
      const tz = p.timezone ?? "UTC";
      const sf = sunFull(f.epochMs);
      const flatModel = f.morph >= 0.5;
      const gSun = gateNow(s, "sun");
      const year0 = new Date(f.epochMs).getUTCFullYear();
      const off = stdOffset(tz, year0);
      const h = clockHours(f.epochMs, off);
      const hh = Math.floor(h);
      const mm = Math.floor((h - hh) * 60);
      const sign = off < 0 ? "\u2212" : "+";
      const offA = Math.abs(off);
      const offText = `UTC${sign}${Math.floor(offA)}${offA % 1 ? `:${String(Math.round((offA % 1) * 60)).padStart(2, "0")}` : ""}`;
      ctx.panel.update("analemma-on", { value: on });
      ctx.panel.update("an-clock", { value: on ? `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")} standard time (${offText})` : "—" });
      ctx.panel.update("an-eot", { value: eotSentence(sf.equationOfTimeMin), hint: `Equation of time today: ${signed(sf.equationOfTimeMin)} min (apparent minus mean solar time; Meeus, chapter 28). The same on both models: it comes from the Sun's computed position.` });
      ctx.panel.update("an-dec", { value: `${signed(sf.decDeg)}°` });
      const none = flatModel && !gSun.shows;
      ctx.panel.update("an-range", { value: !on ? "—" : none ? SAYS_NOTHING : rangeFor(f, flatModel), hint: none ? whyNot(gSun) : "Lowest to highest dot, degrees above the horizon, in the model on screen." });
    },
    dispose() {},
  };
}

