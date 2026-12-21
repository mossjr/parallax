import * as THREE from "three";
import type { DemoContext, DemoInstance, DemoModule, FrameInfo, PanelSection } from "../../contracts/app";
import type { MoonFaceRule, MoonView, Place } from "../../contracts/core";
import { currentSettings, setLabelPref } from "../../app/settings";
import { discSection, flatMapSelectorSection, pickedPlace } from "../../app/shared";
import { SAYS_NOTHING, flatNoteControl, gateNow, moonLockRule, moonParamsRule, unusedLineControl, whatIfLabel, whyNot } from "../../app/flatGate";
import { parseFlatModel } from "../../core/flat-models";
import { distanceUnit, fmtKm, fmtKmValue, kmSlider, kmToControl } from "../../app/units";
import { MOON_PARAM_RANGES } from "../../core/ranges";
import { OBSERVED_MOON_DIAMETER_DEG, MOON_TRUE_SCALE, farSideShare, flatMoonLockAxesAt, moonTrueScale, type MoonTrueScale } from "../../core";
import { findQuickPlace } from "../../core/places";
import { toPlace } from "../../app/places";
import { smoothstep } from "../../engine/flight";
import { morphFrame, type MorphFrame } from "../../engine/morph";
import { SunSprite } from "../../engine/sun";
import { el } from "../../ui/dom";
import { icon } from "../../ui/icons";
import { bodyBasis, createMoonBall, flatMoonRadius, loadMapTexture, loadMoonTexture, type MoonBall } from "./body";
import { WILSON_TEXTURE_URL, loadWilson, saveWilson } from "./wilson";
import { Drift, MAX_DRIFT_SECONDS, MIN_DRIFT_SECONDS } from "./drift";
import { createInset, type InsetFrame } from "./inset";
import { meta } from "./meta";
import { TrueScale, logLerp, trueScaleCamera } from "./truescale";
import "./moon2.css";

const R_KM = 6371.0088;
const DEG = Math.PI / 180;
const OBS_R = 50;
/** The globe-model Moon is drawn this many Earth radii out (the real Moon, at 60, would not fit in frame; the design note says 5, which left the Earth too small to read). The label says so. */
const DISPLAY_DISTANCE = 3.5;

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const fmtSigned = (v: number): string => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1)}°`;
const fmtAlt = (v: number): string => `${Math.abs(v).toFixed(1)}° ${v >= 0 ? "above" : "below"} the horizon`;

/** Routes offered as one click: both ends are in the shared quick-places list (Karan's, sourced). */
const ROUTES: { label: string; a: string; b: string }[] = [
  { label: "London to Hervey Bay", a: "london", b: "hervey-bay" },
  { label: "Calgary to Paranal", a: "calgary", b: "paranal" },
  { label: "Mauna Kea to Siding Spring", a: "maunakea", b: "siding-spring" },
];
const placeOf = (id: string): Place => toPlace(findQuickPlace(id)!);

const dirFromAltAz = (out: THREE.Vector3, altDeg: number, azDeg: number): void => {
  const a = altDeg * DEG;
  const z = azDeg * DEG;
  out.set(Math.sin(z) * Math.cos(a), Math.sin(a), -Math.cos(z) * Math.cos(a));
};

/** "lat,lon" from the link, checked. Anything else is ignored. */
function parseLatLon(s: string | null, label: string): Place | null {
  if (!s) return null;
  const m = /^(-?\d{1,3}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/.exec(s.trim());
  if (!m) return null;
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return null;
  return { ...pickedPlace(lat, lon), name: label };
}

function linkParams(): URLSearchParams {
  const q = location.hash.includes("?") ? location.hash.slice(location.hash.indexOf("?") + 1) : "";
  const p = new URLSearchParams(location.search);
  for (const [k, v] of new URLSearchParams(q)) p.set(k, v);
  return p;
}

function create(ctx: DemoContext): DemoInstance {
  const { core, state, stage, scope, panel } = ctx;

  // ---- what the viewer has chosen
  let placeA: Place = placeOf("london");
  let placeB: Place = placeOf("hervey-bay");
  let lockLook = true;
  // "Reference": Earth (the camera is fixed to the model, the observer travels across it) or Observer (the camera rides with the observer, the model moves and turns underneath). Outside view only.
  let reference: "earth" | "observer" = "earth";
  scope.onDispose(() => stage.setReferenceFrame?.("earth"));
  let lastLookWritten: { az: number; alt: number } | null = null;
  let lastPlaceWritten: Place | null = null;
  let findNote = "";

  const drift = new Drift(30, {
    onStart: () => ctx.audio.sfx("flyStart"),
    onEnd: () => {
      ctx.audio.sfx("flyEnd");
      setMotion("fly");
    },
    onPhase: (ph) => {
      panel.update("drift-go", { label: drift.buttonLabel });
      if (ph === "playing") setMotion("follow");
      else setMotion("fly");
    },
  });

  function setMotion(m: "fly" | "follow"): void {
    if (state.get().placeMotion !== m) state.set({ placeMotion: m });
  }

  /** The observer's place at progress p: A, B, or the point on the great circle between them. */
  const pathPlace = (p: number): Place => {
    if (p <= 0) return placeA;
    if (p >= 1) return placeB;
    const g = core.greatCircle(placeA, placeB, p);
    return { name: "On the way", lat: g.lat, lon: g.lon, timezone: placeA.timezone };
  };
  function writePlace(): void {
    const next = pathPlace(drift.p);
    lastPlaceWritten = next;
    state.set({ place: next });
  }

  // ---- Show true scale (globe model): the clock is TrueScale; the rest is what the module does with e
  const ts = new TrueScale();
  /** The globe-model Moon's distance (Earth radii) this frame: DISPLAY_DISTANCE normally, eased to the real one while true scale runs. */
  let gDist = DISPLAY_DISTANCE;
  /** The globe-model Moon's drawn radius at the start of the animation, frozen (it follows the camera distance otherwise), and now. */
  let tsR0 = 0.12;
  let tsR = 0.12;
  let tsInfo: MoonTrueScale | null = null;
  let tsLabelOn = false;
  let tsShield: HTMLElement | null = null;
  let tsVeil: HTMLElement | null = null;
  let tsReadoutEl: HTMLElement | null = null;
  let tsReadoutText = "";
  let tsKeyHandler: ((e: KeyboardEvent) => void) | null = null;
  let ruler: THREE.Points | null = null;
  let rulerLine: THREE.Line | null = null;
  let rulerPos: Float32Array | null = null;
  let rulerLinePos: Float32Array | null = null;

  // ---- Lock the Moon's face to a place (flat model only; a what-if)
  let lockOn = false;
  let lockPlace: Place = placeOf("london");
  let lockMarker: THREE.Points | null = null;
  let lockLine: THREE.Line | null = null;
  let lockLinePos: Float32Array | null = null;
  let visKey = "";
  let visFrames = 0;
  let refreshMoonDetailRef: (m: "globe" | "flat") => void = () => {};

  // ---- views
  let gView: MoonView | null = null;
  let fView: MoonView | null = null;

  // ---- things drawn
  let texture: THREE.Texture | null = null;
  // Wilson mode: the Moon's colour map swapped for a painted ball. Loaded the first time it is on; remembered per device.
  let wilsonOn = loadWilson();
  let wilsonTex: THREE.Texture | null = null;
  let wilsonAsked = false;
  const applyTexture = (): void => {
    const t = wilsonOn && wilsonTex ? wilsonTex : texture;
    ball?.setTexture(t);
    inset?.setTexture(t);
  };
  const gFaceNow = (s: { flat: { model?: unknown } }): boolean => gateNow(s, "moon-face").shows;
  const setWilson = (on: boolean): void => {
    wilsonOn = on;
    saveWilson(on);
    if (on && !wilsonAsked) {
      wilsonAsked = true;
      void loadMapTexture(WILSON_TEXTURE_URL, ctx.signal).then((t) => {
        if (!t) return;
        wilsonTex = t;
        scope.onDispose(() => wilsonTex?.dispose());
        applyTexture();
      });
    }
    applyTexture();
  };
  let ball: MoonBall | null = null;
  let light: THREE.DirectionalLight | null = null;
  let sprG: SunSprite | null = null;
  let sprF: SunSprite | null = null;
  let inset: InsetFrame | null = null;
  /** Flat model only: a 14 px ring that marks where the true-size Moon is (the ring is the marker, not the Moon), and the line up to it from the disc. */
  let locator: THREE.Points | null = null;
  let heightLine: THREE.Line | null = null;
  let heightPos: Float32Array | null = null;
  /** "Magnify Moon": draws the flat-model sphere this many times larger. Only the picture; the inset, the readouts and the maths never see it. */
  let magnify = 1;
  let sight: THREE.Line | null = null;
  let sightPos: Float32Array | null = null;
  let upArrow: THREE.LineSegments | null = null;
  let upPos: Float32Array | null = null;
  let path: THREE.LineSegments | null = null;
  let pathPos: Float32Array | null = null;
  let pathMorph = -1;
  const pathPts = new Float32Array(200 * 3);
  let pathKey = "";

  const frame: MorphFrame = { position: { x: 0, y: 0, z: 0 }, east: { x: 0, y: 0, z: 0 }, north: { x: 0, y: 0, z: 0 }, up: { x: 0, y: 0, z: 0 } };
  const moonPos = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();
  const qG = new THREE.Quaternion();
  const qF = new THREE.Quaternion();
  let occNow = 0;

  /** Where the drawn Moon is for a model value 0 (globe) to 1 (disc), at this time. */
  function moonPositionFor(m: number, epochMs: number, out: THREE.Vector3): THREE.Vector3 {
    const d = core.moonSceneDirection(epochMs);
    const fp = core.flatMoonPosition(epochMs, stage.flatNow?.() ?? state.get().flat);
    return out.set(d[0] * gDist * (1 - m) + fp[0] * m, d[1] * gDist * (1 - m) + fp[1] * m, d[2] * gDist * (1 - m) + fp[2] * m);
  }

  /** Eases the camera so the model and the Moon are both in frame. Not per frame: on enter, on a change of cities, on a change of model. */
  function reframe(modelMorph: number): void {
    const b = core.morphBounds(modelMorph);
    const m = moonPositionFor(modelMorph, state.get().time.epochMs, tmp2);
    const c = new THREE.Vector3(b.center[0], b.center[1], b.center[2]);
    const reach = Math.max(b.radius, c.distanceTo(m) + 0.5);
    stage.frameBounds([c.x, c.y, c.z], reach);
  }

  function setupObjects(): void {
    ball = createMoonBall(texture);
    ball.group.visible = false;
    scope.add(stage.layers.overlay, ball.group);
    scope.onDispose(() => ball?.dispose());
    light = new THREE.DirectionalLight(0xffffff, 3.0);
    const amb = new THREE.AmbientLight(0xffffff, 0.35);
    scope.add(stage.layers.overlay, light);
    scope.add(stage.layers.overlay, light.target);
    scope.add(stage.layers.overlay, amb);

    // the locator ring: one point, a constant 14 px on screen whatever the zoom
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d");
    if (g) {
      g.strokeStyle = "rgba(243,238,226,0.95)";
      g.lineWidth = 4;
      g.beginPath();
      g.arc(32, 32, 26, 0, Math.PI * 2);
      g.stroke();
    }
    const ringTex = new THREE.CanvasTexture(c);
    ringTex.colorSpace = THREE.SRGBColorSpace;
    const pg = new THREE.BufferGeometry();
    pg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(3), 3));
    locator = new THREE.Points(pg, new THREE.PointsMaterial({ size: 18, sizeAttenuation: false, map: ringTex, transparent: true, depthTest: false, depthWrite: false }));
    locator.frustumCulled = false;
    locator.renderOrder = 6;
    locator.visible = false;
    scope.add(stage.layers.overlay, locator);
    scope.onDispose(() => {
      pg.dispose();
      ringTex.dispose();
      (locator?.material as THREE.Material | undefined)?.dispose();
    });
    // the height line: from the point on the disc under the Moon up to it
    heightPos = new Float32Array(6);
    const hg = new THREE.BufferGeometry();
    hg.setAttribute("position", new THREE.BufferAttribute(heightPos, 3));
    heightLine = new THREE.Line(hg, new THREE.LineBasicMaterial({ color: 0xd8d6cf, transparent: true, opacity: 0.6 }));
    heightLine.frustumCulled = false;
    heightLine.visible = false;
    scope.add(stage.layers.overlay, heightLine);
    scope.onDispose(() => {
      hg.dispose();
      (heightLine?.material as THREE.Material | undefined)?.dispose();
    });

    sprG = new SunSprite("far", stage.uniforms.uAlphaGlobe, true);
    sprF = new SunSprite("near", stage.uniforms.uAlphaFlat, true);
    for (const s of [sprG, sprF]) {
      s.setColor(0xd8d6cf);
      s.setMinPx(1); // the Moon is drawn at its true angular size in the ground view, whatever the lens
      s.object.visible = false;
    }
    scope.add(stage.layers.skyGlobe, sprG.object);
    scope.add(stage.layers.skyFlat, sprF.object);
    scope.onDispose(() => {
      sprG?.dispose();
      sprF?.dispose();
    });

    const line = (n: number, color: number, opacity: number, dashed: boolean): [THREE.Line, Float32Array] => {
      const pos = new Float32Array(n * 3);
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 100);
      const mat = dashed
        ? new THREE.LineDashedMaterial({ color, transparent: true, opacity, dashSize: 1e3, gapSize: 0 })
        : new THREE.LineBasicMaterial({ color, transparent: true, opacity });
      const l = new THREE.Line(g, mat);
      l.frustumCulled = false;
      l.renderOrder = 41;
      return [l, pos];
    };
    // the A to B path as segments, so a line that would run between the bi-polar map's two discs, or across the rectangle's seam, is cut there and not drawn across the gap
    {
      pathPos = new Float32Array(199 * 2 * 3);
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pathPos, 3));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 100);
      path = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xf3eee2, transparent: true, opacity: 0.55 }));
      path.frustumCulled = false;
      path.renderOrder = 41;
    }
    [sight, sightPos] = line(2, 0xf3eee2, 0.9, true);
    scope.add(stage.layers.overlay, path);
    scope.add(stage.layers.overlay, sight);

    // the observer's own "up": a short arrow along the local vertical, which swings round as they travel
    upPos = new Float32Array(6 * 3);
    const ug = new THREE.BufferGeometry();
    ug.setAttribute("position", new THREE.BufferAttribute(upPos, 3));
    ug.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 100);
    upArrow = new THREE.LineSegments(ug, new THREE.LineBasicMaterial({ color: 0xf3eee2, transparent: true, opacity: 0.95 }));
    upArrow.frustumCulled = false;
    upArrow.renderOrder = 42;
    scope.add(stage.layers.overlay, upArrow);

    // true scale: a dotted ruler from the Earth's centre to the Moon, one dot per Earth diameter (the Moon is about 28 to 31 of them away)
    const dotCanvas = document.createElement("canvas");
    dotCanvas.width = dotCanvas.height = 32;
    const dg = dotCanvas.getContext("2d");
    if (dg) {
      dg.fillStyle = "rgba(243,238,226,1)";
      dg.beginPath();
      dg.arc(16, 16, 9, 0, Math.PI * 2);
      dg.fill();
    }
    const dotTex = new THREE.CanvasTexture(dotCanvas);
    dotTex.colorSpace = THREE.SRGBColorSpace;
    rulerPos = new Float32Array(40 * 3);
    const rg = new THREE.BufferGeometry();
    rg.setAttribute("position", new THREE.BufferAttribute(rulerPos, 3));
    rg.setDrawRange(0, 0);
    ruler = new THREE.Points(rg, new THREE.PointsMaterial({ size: 5, sizeAttenuation: false, map: dotTex, transparent: true, opacity: 0, depthTest: false, depthWrite: false, color: 0xf3eee2 }));
    ruler.frustumCulled = false;
    ruler.renderOrder = 7;
    ruler.visible = false;
    scope.add(stage.layers.overlay, ruler);
    rulerLinePos = new Float32Array(6);
    const rlg = new THREE.BufferGeometry();
    rlg.setAttribute("position", new THREE.BufferAttribute(rulerLinePos, 3));
    rulerLine = new THREE.Line(rlg, new THREE.LineBasicMaterial({ color: 0xf3eee2, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
    rulerLine.frustumCulled = false;
    rulerLine.renderOrder = 6;
    rulerLine.visible = false;
    scope.add(stage.layers.overlay, rulerLine);
    scope.onDispose(() => {
      rg.dispose();
      rlg.dispose();
      dotTex.dispose();
      (ruler?.material as THREE.Material | undefined)?.dispose();
      (rulerLine?.material as THREE.Material | undefined)?.dispose();
    });

    // the face lock's marker on the disc (amber, so it cannot be mistaken for the observer's pin or the Moon's ring) and a line from the Moon to it
    const LOCK_COLOUR = 0xe3b04b;
    const lc = document.createElement("canvas");
    lc.width = lc.height = 64;
    const lg = lc.getContext("2d");
    if (lg) {
      lg.strokeStyle = "#e3b04b";
      lg.fillStyle = "rgba(227,176,75,0.35)";
      lg.lineWidth = 6;
      lg.beginPath();
      lg.moveTo(32, 6);
      lg.lineTo(58, 32);
      lg.lineTo(32, 58);
      lg.lineTo(6, 32);
      lg.closePath();
      lg.fill();
      lg.stroke();
    }
    const lockTex = new THREE.CanvasTexture(lc);
    lockTex.colorSpace = THREE.SRGBColorSpace;
    const lpg = new THREE.BufferGeometry();
    lpg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(3), 3));
    lockMarker = new THREE.Points(lpg, new THREE.PointsMaterial({ size: 20, sizeAttenuation: false, map: lockTex, transparent: true, depthTest: false, depthWrite: false }));
    lockMarker.frustumCulled = false;
    lockMarker.renderOrder = 8;
    lockMarker.visible = false;
    scope.add(stage.layers.overlay, lockMarker);
    lockLinePos = new Float32Array(6);
    const llg = new THREE.BufferGeometry();
    llg.setAttribute("position", new THREE.BufferAttribute(lockLinePos, 3));
    lockLine = new THREE.Line(llg, new THREE.LineBasicMaterial({ color: LOCK_COLOUR, transparent: true, opacity: 0.6 }));
    lockLine.frustumCulled = false;
    lockLine.renderOrder = 8;
    lockLine.visible = false;
    scope.add(stage.layers.overlay, lockLine);
    scope.onDispose(() => {
      lpg.dispose();
      llg.dispose();
      lockTex.dispose();
      (lockMarker?.material as THREE.Material | undefined)?.dispose();
      (lockLine?.material as THREE.Material | undefined)?.dispose();
    });

    if (ctx.overlayRoot) {
      inset = createInset(stage, ctx.overlayRoot, texture);
      scope.onDispose(() => inset?.dispose());
      // true scale: the cover that hides the swap in reduced motion, the shield that takes the clicks while it runs, and the readout card
      tsVeil = el("div", { class: "ts-veil", "aria-hidden": "true" });
      tsVeil.hidden = true;
      tsReadoutEl = el("p", { class: "ts-readout", role: "status", "aria-live": "polite" });
      tsReadoutEl.hidden = true;
      ctx.overlayRoot.append(tsVeil, tsReadoutEl);
      scope.onDispose(() => {
        tsVeil?.remove();
        tsReadoutEl?.remove();
        tsShield?.remove();
      });
    }
  }

  function setupLabels(): void {
    const labels = ctx.labels;
    labels.set({
      id: "moon-out",
      text: "Moon",
      kind: "moon",
      anchor(out, f) {
        if (!currentSettings().labels.moon || !(f.mode === "outside" || f.mode === "transition")) return false;
        if (f.morph >= 0.5 && !gateNow(f.state, "moon").shows) return false; // no Moon to name where none is stated (D71)
        out.copy(moonPos);
        out.y += Math.max(0.2, ball ? ball.group.scale.x * 1.6 : 0.2);
        return true;
      },
    });
    const flatMoonDetail = (): string => {
      const mp = core.resolveMoonParams(state.get().flat);
      const km = fmtKmValue;
      const u = distanceUnit();
      const up = `${km(mp.moonHeightKm)} ${u} up`;
      return magnify > 1 ? `${km(mp.moonDiameterKm)} ${u} across, drawn ×${magnify} larger, not to scale · ${up}` : `${km(mp.moonDiameterKm)} ${u} across, drawn to scale · ${up}`;
    };
    const refreshMoonDetail = (model: "globe" | "flat"): void => {
      const flat = model === "flat";
      labels.set({
        id: "moon-out",
        whatIf: whatIfLabel("moon"),
        text: "Moon",
        detail: flat ? flatMoonDetail() : tsLabelOn && tsInfo ? `True scale · ${fmtKm(tsInfo.diameterKm, 0)} across, ${fmtKm(tsInfo.distanceKm, 0)} away` : "Drawn nearer than it is · not to scale",
        kind: "moon",
        anchor(out, f) {
          if (!currentSettings().labels.moon || !(f.mode === "outside" || f.mode === "transition")) return false;
        if (f.morph >= 0.5 && !gateNow(f.state, "moon").shows) return false; // no Moon to name where none is stated (D71)
          out.copy(moonPos);
          out.y += Math.max(0.2, ball ? ball.group.scale.x * 1.6 : 0.2);
          return true;
        },
      });
    };
    refreshMoonDetailRef = refreshMoonDetail;
    refreshMoonDetail(state.get().model);
    scope.onDispose(
      state.subscribe((n, p) => {
        if (n.model !== p.model || n.flat !== p.flat) refreshMoonDetail(n.model);
      }),
    );
    labels.set({
      id: "face-lock",
      text: "",
      kind: "place",
      anchor: () => false,
    });
    const lockText = (): void => {
      labels.set({
        id: "face-lock",
        text: `Face locked to ${lockPlace.name}`,
        kind: "place",
        anchor(out, f) {
          if (!lockOn || f.state.model !== "flat" || f.morph < 0.9 || !(f.mode === "outside" || f.mode === "transition")) return false;
          const fr = stage.surfaceFrame?.(lockPlace.lat, lockPlace.lon, f.morph, frame) ?? morphFrame(lockPlace.lat, lockPlace.lon, f.morph, frame, stage.discScale ?? 1);
          out.set(fr.position.x + fr.up.x * 0.3, fr.position.y + fr.up.y * 0.3, fr.position.z + fr.up.z * 0.3);
          return true;
        },
      });
    };
    lockText();
    refreshLockLabel = lockText;
    labels.set({
      id: "moon-obs",
      text: "Moon",
      kind: "moon",
      whatIf: whatIfLabel("moon"),
      anchor(out, f) {
        if (!currentSettings().labels.moon || f.mode !== "observer") return false;
        const v = f.morph < 0.5 ? gView : fView;
        if (!v || v.altDeg < 1) return false;
        if (f.morph >= 0.5 && !gateNow(f.state, "moon").shows) return false;
        dirFromAltAz(out, v.altDeg, v.azDeg);
        out.multiplyScalar(OBS_R * 0.98);
        return true;
      },
    });
    for (const which of ["A", "B"] as const) {
      labels.set({
        id: `city-${which}`,
        text: "",
        kind: "place",
        anchor: () => false,
      });
    }
    const cityText = (): void => {
      for (const which of ["A", "B"] as const) {
        const p = which === "A" ? placeA : placeB;
        labels.set({
          id: `city-${which}`,
          text: `${which}: ${p.name}`,
          kind: "place",
          anchor(out, f) {
            if (!currentSettings().labels.cities || !(f.mode === "outside" || f.mode === "transition")) return false;
            const fr = stage.surfaceFrame?.(p.lat, p.lon, f.morph, frame) ?? morphFrame(p.lat, p.lon, f.morph, frame, stage.discScale ?? 1);
            // on the globe, a city on the far side is not named through the Earth
            if (f.morph < 0.5) {
              const c = stage.camera.position;
              if ((c.x - fr.position.x) * fr.up.x + (c.y - fr.position.y) * fr.up.y + (c.z - fr.position.z) * fr.up.z < 0) return false;
            }
            out.set(fr.position.x + fr.up.x * 0.03, fr.position.y + fr.up.y * 0.03, fr.position.z + fr.up.z * 0.03);
            return true;
          },
        });
      }
    };
    cityText();
    refreshCityLabels = cityText;
    scope.onDispose(() => {
      for (const id of ["moon-out", "moon-obs", "city-A", "city-B", "face-lock"]) labels.remove(id);
    });
  }
  let refreshCityLabels: () => void = () => {};
  let refreshLockLabel: () => void = () => {};

  // ---- panel
  const routeChips = (): PanelSection["controls"][number] => ({
    type: "custom",
    id: "routes",
    label: "Routes",
    mount(host) {
      host.append(el("p", { class: "chips-title", text: "Routes" }));
      const row = el("div", { class: "chips", role: "group", "aria-label": "Routes" });
      for (const r of ROUTES) {
        const b = el("button", { class: "chip-btn", type: "button", text: r.label });
        b.addEventListener("click", () => {
          ctx.audio.sfx("select");
          setCities(placeOf(r.a), placeOf(r.b));
        });
        row.append(b);
      }
      host.append(row);
      return { dispose() {} };
    },
  });

  const sections = (): PanelSection[] => {
    const s = state.get();
    const params = core.resolveMoonParams(s.flat);
    const presets = ["north-pole", "london", "calgary", "quito", "hervey-bay", "paranal", "siding-spring", "south-pole"].map(placeOf);
    const setFlat = (patch: Partial<{ moonHeightKm: number; moonDiameterKm: number; moonFace: MoonFaceRule }>): void => state.set({ flat: { ...state.get().flat, ...patch } });
    return [
      {
        id: "drift",
        title: "Keep your eye on the Moon",
        icon: "moon",
        defaultOpen: true,
        controls: [
          routeChips(),
          { type: "place", id: "place-a", label: "Place A", value: placeA, presets, onChange: (p) => setCities(p, placeB) },
          { type: "place", id: "place-b", label: "Place B", value: placeB, presets, onChange: (p) => setCities(placeA, p) },
          {
            type: "button",
            id: "drift-go",
            label: drift.buttonLabel,
            variant: "primary",
            icon: "moon",
            hint: "Moves the observer from A to B along the surface, at one frozen moment. Everything else stays still.",
            onClick: () => {
              if (drift.phase === "idle" || drift.phase === "done") state.set({ time: { ...state.get().time, playing: false } });
              drift.toggle();
              if (drift.phase === "playing") state.set({ view: state.get().view });
            },
          },
          {
            type: "slider",
            id: "drift-p",
            label: "Along the path",
            min: 0,
            max: 1,
            step: 0.001,
            value: 0,
            format: (v) => `${Math.round(v * 100)}% of the way`,
            onChange: (v) => {
              setMotion("follow");
              drift.scrub(v);
              writePlace();
            },
          },
          {
            type: "slider",
            id: "drift-t",
            label: "Time to travel",
            min: MIN_DRIFT_SECONDS,
            max: MAX_DRIFT_SECONDS,
            step: 1,
            value: drift.seconds,
            format: (v) => `${Math.round(v)} s`,
            onChange: (v) => drift.setSeconds(v),
          },
          {
            type: "segmented",
            id: "reference",
            label: "Reference",
            hint: "Outside view only. Observer keeps you in one spot on the screen while the model moves and turns underneath.",
            options: [
              { value: "earth", label: "Earth" },
              { value: "observer", label: "Observer" },
            ],
            value: reference,
            onChange: (v: string) => {
              reference = v === "observer" ? "observer" : "earth";
              ctx.audio.sfx("toggle");
              stage.setReferenceFrame?.(reference);
            },
          },
          { type: "toggle", id: "lock", label: "Keep the view on the Moon", hint: "From the ground, turns your view to follow the Moon.", value: lockLook, onChange: (v) => (lockLook = v) },
          {
            type: "datetime",
            id: "when",
            label: "Moon time",
            hint: `In ${(placeA.timezone ?? "UTC").replace(/_/g, " ")}. The clock is frozen while you travel.`,
            value: s.time.epochMs,
            timeZone: placeA.timezone,
            onChange: (ms) => state.set({ time: { ...state.get().time, epochMs: ms, playing: false } }),
          },
          {
            type: "button",
            id: "find-time",
            label: "Find a good time",
            variant: "secondary",
            hint: "Jumps the clock to the first hour the Moon is above 5° at every point of the path.",
            onClick: () => findGoodTime(),
          },
          { type: "readout", id: "find-note", label: "Clock", value: "…" },
        ],
      },
      {
        id: "scale",
        title: "Scale and face",
        icon: "pin",
        defaultOpen: true,
        controls: [
          {
            type: "button",
            id: "true-scale",
            label: "Show true scale",
            variant: "secondary",
            icon: "moon",
            hint: "Globe model. Eases the camera out while the Moon moves to its real distance and size, holds for two seconds, then returns to exactly where you were. Click or Esc cuts it short.",
            onClick: () => toggleTrueScale(),
          },
          unusedLineControl(state, panel, "lock-unused", moonLockRule, ["lock-note", "face-lock", "lock-place", "lock-angle", "lock-far"]),
          {
            type: "note",
            id: "lock-note",
            label: "About",
            text: "The Flat Earth Society wiki says observers everywhere see the face of the Moon that points straight down, because light bends upward. It gives no rule for turning the Moon toward one place. This option is a what-if, not something a source states: it turns the Moon's face toward one chosen place so you can see what other places would then observe.",
          },
          {
            type: "toggle",
            id: "face-lock",
            label: "Lock the Moon's face to a place",
            hint: "Flat model only. Off is the flat model's own face rule, as above.",
            value: lockOn,
            onChange: (v) => setLock(v),
          },
          { type: "place", id: "lock-place", label: "Lock place", value: lockPlace, presets, onChange: (p) => setLockPlace(p) },
          { type: "readout", id: "lock-angle", label: "Angle between your view and the locked face", value: "…", tone: "model-flat", hint: "0° is looking straight at the middle of the face. Over 90° the face is turned away from you." },
          { type: "readout", id: "lock-far", label: "Far side visible", value: "…", tone: "model-flat", hint: "The share of the Moon's disc, as you see it, that is far side. It rises with the angle at the Moon between the locked place and you, not with how far away you are on the ground: with the lock on London, Quito (10,083 km away) is 20.8° and Calgary (7,220 km away) is 30.5°, because the Moon is not over the lock place." },
          { type: "toggle", id: "wilson", label: "Wilson mode", value: wilsonOn, onChange: (v) => setWilson(v) },
        ],
      },
      {
        id: "predict",
        title: "What each model predicts",
        icon: "compass",
        defaultOpen: true,
        controls: [
          { type: "readout", id: "tilt-globe", label: "Globe: tilt of the face", value: "…", tone: "model-globe", hint: "Clockwise angle of the Moon's north from your up. 0° is north up, 180° is upside down." },
          { type: "readout", id: "tilt-flat", label: "Flat: tilt of the face", value: "…", tone: "model-flat" },
          { type: "readout", id: "alt-globe", label: "Globe: Moon is", value: "…", tone: "model-globe" },
          { type: "readout", id: "alt-flat", label: "Flat: Moon is", value: "…", tone: "model-flat" },
          { type: "readout", id: "size-globe", label: "Globe: size now", value: "…", tone: "model-globe" },
          { type: "readout", id: "size-flat", label: "Flat: size now", value: "…", tone: "model-flat" },
          { type: "readout", id: "size-obs", label: "Observed", value: `about ${OBSERVED_MOON_DIAMETER_DEG.toFixed(2)}°`, tone: "observed", hint: "Apparent diameter of the Moon, mean (NASA Moon Fact Sheet)." },
          { type: "readout", id: "turn-flat", label: "Flat: face turned away by", value: "…", tone: "model-flat", hint: "Angle between the middle of the face and the line of sight. Over 90° the face is turned away." },
          flatNoteControl(state, "moon-face"),
        ],
      },
      {
        id: "labels",
        title: "Labels",
        icon: "pin",
        collapsible: true,
        defaultOpen: false,
        controls: [
          {
            type: "custom",
            id: "label-chips",
            label: "Labels",
            mount(host) {
              const row = el("div", { class: "chips", role: "group", "aria-label": "Labels" });
              for (const [key, text] of [["moon", "Moon"], ["cities", "Cities"]] as const) {
                const b = el("button", { class: "chip-toggle", type: "button", "aria-pressed": String(currentSettings().labels[key]) }, el("span", { class: "chip-check", "aria-hidden": "true" }, icon("check", 14)), text);
                b.addEventListener("click", () => {
                  const on = !currentSettings().labels[key];
                  setLabelPref(key, on);
                  b.setAttribute("aria-pressed", String(on));
                  ctx.audio.sfx("toggle");
                });
                row.append(b);
              }
              host.append(row, el("p", { class: "hint", text: "Names on the scene. Remembered on this device." }));
              return { dispose() {} };
            },
          },
        ],
      },
      discSection(state, panel, { observer: true }),
      flatMapSelectorSection(state),
      {
        id: "params",
        title: "Flat model: the Moon",
        icon: "sliders",
        collapsible: true,
        defaultOpen: false,
        controls: [
          unusedLineControl(state, panel, "params-unused", moonParamsRule, ["params-note", "p-moon-h", "p-moon-d", "p-moon-magnify", "p-moon-face", "globe-dist", "p-moon-reset"]),
          { type: "note", id: "params-note", label: "About", text: "The flat model needs stated assumptions about the Moon. These are ours, they are adjustable, and none is hidden. Libration (the Moon's rocking, up to about 7°) is not modelled." },
          {
            type: "slider",
            id: "p-moon-h",
            label: "Moon height",
            hint: `How high above the disc the Moon circles. Default ${fmtKm(core.DEFAULT_MOON_PARAMS.moonHeightKm)}.`,
            ...kmSlider({ ...MOON_PARAM_RANGES.moonHeightKm, default: core.DEFAULT_MOON_PARAMS.moonHeightKm }, params.moonHeightKm, (km) => setFlat({ moonHeightKm: km })),
          },
          {
            type: "slider",
            id: "p-moon-d",
            label: "Moon diameter",
            hint: `Physical size of the Moon. Default ${fmtKm(core.DEFAULT_MOON_PARAMS.moonDiameterKm)}.`,
            ...kmSlider({ ...MOON_PARAM_RANGES.moonDiameterKm, default: core.DEFAULT_MOON_PARAMS.moonDiameterKm }, params.moonDiameterKm, (km) => setFlat({ moonDiameterKm: km })),
          },
          {
            type: "slider",
            id: "p-moon-magnify",
            label: "Magnify Moon",
            hint: "Draws the flat-model Moon this many times larger so it is easier to find. Only the picture changes: the numbers and the observer's view always use the true size.",
            min: 1,
            max: 100,
            step: 1,
            value: magnify,
            format: (v) => (v <= 1 ? "×1, true size" : `×${Math.round(v)}, enlarged, not to scale`),
            onChange: (v) => {
              magnify = Math.max(1, Math.round(v));
              state.set({ flat: { ...state.get().flat } }); // nudges the label text to refresh
            },
          },
          {
            type: "segmented",
            id: "p-moon-face",
            label: "Which way the face points",
            hint: "Faces down: toward the disc. Faces the centre: sideways, toward the middle of the disc.",
            value: params.moonFace,
            options: [
              { value: "down", label: "Faces down" },
              { value: "inward", label: "Faces the centre" },
            ],
            onChange: (v) => setFlat({ moonFace: v === "inward" ? "inward" : "down" }),
          },
          { type: "readout", id: "globe-dist", label: "Globe: distance", value: "…", tone: "model-globe", hint: "From the ephemeris, Earth's centre to the Moon's." },
          {
            type: "button",
            id: "p-moon-reset",
            label: "Reset to defaults",
            variant: "ghost",
            onClick: () => {
              const d = core.DEFAULT_MOON_PARAMS;
              setFlat({ moonHeightKm: d.moonHeightKm, moonDiameterKm: d.moonDiameterKm, moonFace: d.moonFace });
              panel.update("p-moon-h", { value: kmToControl(d.moonHeightKm) });
              panel.update("p-moon-d", { value: kmToControl(d.moonDiameterKm) });
              panel.update("p-moon-face", { value: d.moonFace });
            },
          },
        ],
      },
    ];
  };

  function setCities(a: Place, b: Place): void {
    placeA = a;
    placeB = b;
    drift.reset();
    setMotion("fly");
    panel.update("place-a", { value: a.name });
    panel.update("place-b", { value: b.name });
    panel.update("drift-p", { value: 0 });
    state.set({ place: a });
    lastPlaceWritten = a;
    pathKey = "";
    refreshCityLabels();
    reframe(stage.morph >= 0.5 ? 1 : 0);
  }

  // ---- Show true scale
  const reducedMotion = (): boolean => state.get().reducedMotion === true;

  function startTrueScale(): void {
    if (ts.running || state.get().model !== "globe" || stage.morph >= 0.5) return;
    if (!ctx.overlayRoot) return;
    ctx.audio.sfx("flyStart");
    tsR0 = clamp(0.035 * stage.camera.position.length(), 0.12, 0.6);
    tsR = tsR0;
    drift.pause();
    ts.start(reducedMotion());
    tsInfo = moonTrueScale(state.get().time.epochMs);
    // the shield takes the clicks and gestures meant for the picture while it runs: a click cancels, a drag or wheel does nothing
    tsShield = el("div", { class: "ts-shield", "aria-hidden": "true" });
    tsShield.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      cancelTrueScale();
    });
    tsShield.addEventListener("wheel", (e) => e.preventDefault(), { passive: false });
    ctx.overlayRoot.append(tsShield);
    tsKeyHandler = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation(); // Esc cuts the animation short and does nothing else (it would otherwise also leave the demo)
        cancelTrueScale();
      }
    };
    window.addEventListener("keydown", tsKeyHandler, true);
    panel.update("true-scale", { label: "Cancel" });
    panel.update("drift-go", { disabled: true });
  }

  function cancelTrueScale(): void {
    if (!ts.running) return;
    ts.cancel();
    ctx.audio.sfx("back");
  }

  function toggleTrueScale(): void {
    if (ts.running) cancelTrueScale();
    else startTrueScale();
  }

  /** The animation is over (finished, or the model or view changed under it): hand everything back exactly as it was. */
  function endTrueScale(): void {
    ts.abort();
    gDist = DISPLAY_DISTANCE;
    stage.setOutsideOverride?.(null);
    tsShield?.remove();
    tsShield = null;
    if (tsKeyHandler) window.removeEventListener("keydown", tsKeyHandler, true);
    tsKeyHandler = null;
    if (tsVeil) {
      tsVeil.hidden = true;
      tsVeil.style.opacity = "0";
    }
    if (tsReadoutEl) {
      tsReadoutEl.hidden = true;
      tsReadoutEl.style.opacity = "0";
    }
    tsReadoutText = "";
    if (tsLabelOn) {
      tsLabelOn = false;
      refreshMoonDetailRef(state.get().model);
    }
    panel.update("true-scale", { label: "Show true scale" });
    panel.update("drift-go", { disabled: false });
    ctx.audio.sfx("flyEnd");
  }

  /** Per frame while the animation runs: e to the Moon's distance and size, the camera, the veil, the readout. */
  function trueScaleFrame(f: FrameInfo): void {
    if (!ts.running) return;
    if (f.mode !== "outside" || f.state.model !== "globe") {
      endTrueScale();
      return;
    }
    ts.advance(f.dt);
    if (!ts.running) {
      endTrueScale();
      return;
    }
    const e = ts.e;
    const info = moonTrueScale(f.epochMs);
    tsInfo = info;
    gDist = logLerp(DISPLAY_DISTANCE, info.distanceScene, e);
    tsR = logLerp(tsR0, info.radiusScene, e);
    const u = core.moonSceneDirection(f.epochMs);
    const fit = trueScaleCamera(gDist, tsR, stage.camera.fov, stage.camera.aspect);
    stage.setOutsideOverride?.({ target: [u[0] * fit.centreAlong, u[1] * fit.centreAlong, u[2] * fit.centreAlong], distance: fit.distance, blend: e });
    if (tsVeil) {
      const v = ts.veil;
      tsVeil.hidden = v <= 0.001;
      tsVeil.style.opacity = String(v);
    }
    const on = e > 0.97;
    if (on !== tsLabelOn) {
      tsLabelOn = on;
      refreshMoonDetailRef("globe");
    }
    if (tsReadoutEl) {
      const r = ts.readout;
      const text = `True scale · Moon ${fmtKm(info.distanceKm, 0)} away, about ${Math.round(info.distanceInEarthDiameters)} Earth diameters · average ${fmtKm(MOON_TRUE_SCALE.meanDistanceKm, 0)}`;
      tsReadoutEl.hidden = r <= 0.001;
      tsReadoutEl.style.opacity = String(r);
      if (r > 0.5 && tsReadoutText !== text) {
        tsReadoutText = text;
        tsReadoutEl.textContent = text;
      }
    }
  }

  // ---- Lock the Moon's face to a place
  function setLock(on: boolean): void {
    lockOn = on;
    visKey = "";
    ctx.audio.sfx("toggle");
  }
  function setLockPlace(p: Place): void {
    lockPlace = p;
    panel.update("lock-place", { value: p.name });
    refreshLockLabel();
    ctx.audio.sfx("select");
  }
  /** Which controls show: the true-scale button on the globe model, the face lock on the flat model (its place and readouts only while it is on). */
  function syncVisibility(model: "globe" | "flat"): void {
    const face = gFaceNow(state.get());
    const key = `${model}|${lockOn}|${face}`;
    if (key === visKey && visFrames > 4) return;
    if (key !== visKey) visFrames = 0;
    visKey = key;
    visFrames++;
    const flat = model === "flat";
    panel.update("true-scale", { hidden: flat });
    // the face lock needs a stated face rule (the monopole's what-if): on another map there is no face to lock (D71)
    panel.update("lock-note", { hidden: !flat || !face });
    panel.update("face-lock", { hidden: !flat || !face });
    for (const id of ["lock-place", "lock-angle", "lock-far"]) panel.update(id, { hidden: !(flat && lockOn && face) });
  }

  function findGoodTime(): void {
    ctx.audio.sfx("select");
    const from = state.get().time.epochMs;
    const t = core.findMoonUpTime(placeA, placeB, from, 30, 5);
    if (t === null) {
      findNote = "No hour in the next 30 days has the Moon 5° up at every point of this path.";
      return;
    }
    state.set({ time: { ...state.get().time, epochMs: t, playing: false } });
    panel.update("when", { value: t });
    findNote = `Jumped to ${new Date(t).toISOString().slice(0, 16).replace("T", " ")} UT, the first hour the Moon is above 5° at every point.`;
  }

  // ---- per-frame
  const pinFrame: MorphFrame = { position: { x: 0, y: 0, z: 0 }, east: { x: 0, y: 0, z: 0 }, north: { x: 0, y: 0, z: 0 }, up: { x: 0, y: 0, z: 0 } };
  let lastText = 0;

  function updatePath(m: number): void {
    const key = `${placeA.lat},${placeA.lon},${placeB.lat},${placeB.lon},${state.get().flat.model ?? "monopole"},${stage.discScale ?? 1}`;
    if (!pathPos || !path) return;
    if (key === pathKey && Math.abs(m - pathMorph) < 1e-3) return;
    pathKey = key;
    pathMorph = m;
    const f: MorphFrame = frame;
    const pts = pathPts;
    for (let i = 0; i < 200; i++) {
      const g = core.greatCircle(placeA, placeB, i / 199);
      if (stage.surfaceFrame) stage.surfaceFrame(g.lat, g.lon, m, f);
      else morphFrame(g.lat, g.lon, m, f, stage.discScale ?? 1);
      pts[i * 3] = f.position.x + f.up.x * 0.006;
      pts[i * 3 + 1] = f.position.y + f.up.y * 0.006;
      pts[i * 3 + 2] = f.position.z + f.up.z * 0.006;
    }
    // one segment between neighbours; a step far longer than the sampling (the line leaving one disc for the other, or the rectangle's seam) is cut, not drawn across
    for (let i = 0; i < 199; i++) {
      const a = i * 3;
      const b = a + 3;
      const jump = Math.hypot(pts[b]! - pts[a]!, pts[b + 1]! - pts[a + 1]!, pts[b + 2]! - pts[a + 2]!) > 0.5;
      const o = i * 6;
      pathPos[o] = pts[a]!;
      pathPos[o + 1] = pts[a + 1]!;
      pathPos[o + 2] = pts[a + 2]!;
      pathPos[o + 3] = jump ? pts[a]! : pts[b]!;
      pathPos[o + 4] = jump ? pts[a + 1]! : pts[b + 1]!;
      pathPos[o + 5] = jump ? pts[a + 2]! : pts[b + 2]!;
    }
    (path.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
  }

  function frameUpdate(f: FrameInfo): void {
    const s = f.state;
    // the drift writes the observer's place; a place picked by hand while it plays stops it
    if (drift.playing && lastPlaceWritten && s.place !== lastPlaceWritten) drift.pause();
    if (drift.advance(f.dt)) {
      writePlace();
      panel.update("drift-p", { value: drift.p });
    }

    panel.update("reference", { disabled: f.mode === "observer" });
    trueScaleFrame(f);
    if (!ts.running) gDist = DISPLAY_DISTANCE;
    syncVisibility(s.model);

    const place = state.get().place;
    gView = core.moonView(place, f.epochMs);
    fView = core.flatMoonView(place, f.epochMs, s.flat, lockOn && gFaceNow(s) ? lockPlace : null);
    const m = f.morph;
    const view = m < 0.5 ? gView : fView;
    // D71: the flat Moon is drawn only where a source (or our labelled what-if) places it; its face and tilt only where the face rule is stated (the monopole)
    const gMoon = gateNow(s, "moon");
    const gFace = gateNow(s, "moon-face");
    const flatSide = m >= 0.5;
    inset?.setObserverDock(f.mode === "observer");
    inset?.setHidden(flatSide && !gFace.shows);
    if (!(flatSide && !gFace.shows)) inset?.show(view, OBSERVED_MOON_DIAMETER_DEG);
    ball?.setTexture(flatSide && !gFace.shows ? null : (wilsonOn && wilsonTex ? wilsonTex : texture));

    // ---- the drawn Moon, outside
    moonPositionFor(m, f.epochMs, moonPos);
    const camLen = stage.camera.position.length();
    // The globe-model Moon is drawn pulled in and enlarged (the label says so). The flat-model Moon is drawn at the size the model states:
    // diameter / 2 / Earth radius, times the Magnify slider (default x1). The two blend in log space through the morph.
    const mp = core.resolveMoonParams(s.flat);
    const rGlobe = ts.running ? tsR : clamp(0.035 * camLen, 0.12, 0.6);
    const rFlat = flatMoonRadius(mp.moonDiameterKm, magnify);
    const radius = Math.exp((1 - m) * Math.log(rGlobe) + m * Math.log(rFlat));
    const outside = f.mode === "outside" || f.mode === "transition";
    if (locator && heightLine && heightPos) {
      const show = outside && m > 0.9 && gMoon.shows;
      const ringOn = (show && magnify <= 1) || (ts.running && ts.e > 0.8);
      locator.visible = ringOn;
      heightLine.visible = show;
      if (ringOn) {
        (locator.geometry.getAttribute("position") as THREE.BufferAttribute).setXYZ(0, moonPos.x, moonPos.y, moonPos.z);
        (locator.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
      }
      if (show) {
        heightPos[0] = moonPos.x;
        heightPos[1] = 0;
        heightPos[2] = moonPos.z;
        heightPos[3] = moonPos.x;
        heightPos[4] = moonPos.y;
        heightPos[5] = moonPos.z;
        (heightLine.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
      }
    }
    if (ball) {
      ball.group.visible = (f.mode === "outside" || f.mode === "transition") && (!flatSide || gMoon.shows);
      ball.group.position.copy(moonPos);
      ball.setRadius(radius);
      const dG = core.moonSceneDirection(f.epochMs);
      const pole = core.moonScenePole(f.epochMs);
      bodyBasis(pole, [-dG[0], -dG[1], -dG[2]], qG);
      const fp = core.flatMoonPosition(f.epochMs, s.flat);
      const h = Math.hypot(fp[0], fp[2]);
      const inx = h > 1e-6 ? -fp[0] / h : 0;
      const inz = h > 1e-6 ? -fp[2] / h : -1;
      const rule = core.resolveMoonParams(s.flat).moonFace;
      if (lockOn) {
        const ax = flatMoonLockAxesAt(lockPlace, f.epochMs, s.flat);
        bodyBasis(ax.north, ax.face, qF);
      } else if (rule === "down") bodyBasis([inx, 0, inz], [0, -1, 0], qF);
      else bodyBasis([0, 1, 0], [inx, 0, inz], qF);
      ball.group.quaternion.copy(qG).slerp(qF, m);
    }
    if (light) {
      const S = stage.uniforms.uSunDir.value;
      const P = stage.uniforms.uSunPos.value;
      tmp.set(S.x, S.y, S.z);
      tmp2.set(P.x - moonPos.x, P.y - moonPos.y, P.z - moonPos.z).normalize();
      tmp.lerp(tmp2, m).normalize();
      light.position.copy(moonPos).addScaledVector(tmp, 10);
      light.target.position.copy(moonPos);
    }

    // ---- true scale's ruler: one dot per Earth diameter along the line from the Earth to the Moon
    if (ruler && rulerLine && rulerPos && rulerLinePos) {
      const on = ts.running && ts.e > 0.5;
      ruler.visible = on;
      rulerLine.visible = on;
      if (on) {
        const a = clamp((ts.e - 0.5) / 0.5, 0, 1);
        (ruler.material as THREE.PointsMaterial).opacity = 0.8 * a;
        (rulerLine.material as THREE.LineBasicMaterial).opacity = 0.35 * a;
        const dist = moonPos.length();
        const n = Math.min(40, Math.floor(dist / 2));
        for (let i = 0; i < n; i++) {
          const k = ((i + 1) * 2) / dist;
          rulerPos[i * 3] = moonPos.x * k;
          rulerPos[i * 3 + 1] = moonPos.y * k;
          rulerPos[i * 3 + 2] = moonPos.z * k;
        }
        ruler.geometry.setDrawRange(0, n);
        (ruler.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
        rulerLinePos[3] = moonPos.x;
        rulerLinePos[4] = moonPos.y;
        rulerLinePos[5] = moonPos.z;
        (rulerLine.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
      }
    }

    // ---- the face lock's marker on the disc, and the line from the Moon to it
    if (lockMarker && lockLine && lockLinePos) {
      const on = lockOn && s.model === "flat" && m > 0.9 && outside;
      lockMarker.visible = on;
      lockLine.visible = on;
      if (on) {
        const fr = stage.surfaceFrame?.(lockPlace.lat, lockPlace.lon, m, frame) ?? morphFrame(lockPlace.lat, lockPlace.lon, m, frame, stage.discScale ?? 1);
        const px = fr.position.x + fr.up.x * 0.012;
        const py = fr.position.y + fr.up.y * 0.012;
        const pz = fr.position.z + fr.up.z * 0.012;
        (lockMarker.geometry.getAttribute("position") as THREE.BufferAttribute).setXYZ(0, px, py, pz);
        (lockMarker.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
        lockLinePos[0] = moonPos.x;
        lockLinePos[1] = moonPos.y;
        lockLinePos[2] = moonPos.z;
        lockLinePos[3] = px;
        lockLinePos[4] = py;
        lockLinePos[5] = pz;
        (lockLine.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
      }
    }

    // ---- the Moon in the observer's sky
    if (sprG && sprF) {
      const obs = f.mode === "observer";
      sprG.object.visible = obs;
      sprF.object.visible = obs;
      if (obs) {
        const g = stage.uniforms.uGmst.value;
        const c = Math.cos(g);
        const sn = Math.sin(g);
        const d = core.moonSceneDirection(f.epochMs);
        sprG.object.position.set(c * d[0] + sn * d[2], d[1], -sn * d[0] + c * d[2]);
        sprG.setAngularDiameterRad(gView.angularDiameterDeg * DEG);
        // the flat layer is turned by stage.flatSkyTurn (none on the bi-polar map and the rectangle), so the Moon, fixed to the Earth's frame, is put in with the opposite of that
        const gf = stage.flatSkyTurn ?? g;
        const cf = Math.cos(gf);
        const sf = Math.sin(gf);
        sprF.object.position.set(cf * moonFlat(f)[0] + sf * moonFlat(f)[2], moonFlat(f)[1], -sf * moonFlat(f)[0] + cf * moonFlat(f)[2]);
        sprF.object.visible = gateNow(s, "moon").shows;
        sprF.setPhysicalDiameter(core.resolveMoonParams(s.flat).moonDiameterKm / R_KM);
      }
    }

    // ---- path, sightline, the observer's up
    updatePath(m);
    const pf = stage.surfaceFrame?.(place.lat, place.lon, m, pinFrame) ?? morphFrame(place.lat, place.lon, m, pinFrame, stage.discScale ?? 1);
    if (sight && sightPos) {
      sightPos[0] = pf.position.x;
      sightPos[1] = pf.position.y;
      sightPos[2] = pf.position.z;
      sightPos[3] = moonPos.x;
      sightPos[4] = moonPos.y;
      sightPos[5] = moonPos.z;
      (sight.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
      sight.visible = (f.mode === "outside" || f.mode === "transition") && (m < 0.5 || gMoon.shows);
    }
    if (upArrow && upPos) {
      const L = 0.42;
      const base = pf.position;
      const tipx = base.x + pf.up.x * L;
      const tipy = base.y + pf.up.y * L;
      const tipz = base.z + pf.up.z * L;
      // shaft and two barbs (barbs lean along the local north and east)
      const w = 0.06;
      const hx = pf.up.x * 0.1;
      const hy = pf.up.y * 0.1;
      const hz = pf.up.z * 0.1;
      const set = (i: number, x: number, y: number, z: number): void => {
        upPos![i * 3] = x;
        upPos![i * 3 + 1] = y;
        upPos![i * 3 + 2] = z;
      };
      set(0, base.x, base.y, base.z);
      set(1, tipx, tipy, tipz);
      set(2, tipx, tipy, tipz);
      set(3, tipx - hx + pf.east.x * w, tipy - hy + pf.east.y * w, tipz - hz + pf.east.z * w);
      set(4, tipx, tipy, tipz);
      set(5, tipx - hx - pf.east.x * w, tipy - hy - pf.east.y * w, tipz - hz - pf.east.z * w);
      (upArrow.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
      upArrow.visible = f.mode === "outside" || f.mode === "transition";
    }

    // ---- the Moon is never hidden: ghost the Earth when it would be in the way
    const alt = gView.altDeg;
    const occSightGlobe = 1 - smoothstep(-1.5, 0.5, alt);
    const occSight = occSightGlobe * (1 - m);
    let occ = occSight;
    if (f.mode === "outside" || f.mode === "transition") {
      const cp = stage.camera.position;
      occ = Math.max(occ, core.earthOcclusion([cp.x, cp.y, cp.z], [moonPos.x, moonPos.y, moonPos.z], m, stage.discScale ?? 1, parseFlatModel(s.flat.model)));
    }
    occNow = occ;
    stage.setEarthOpacity(1 - 0.78 * occ);
    if (sight) {
      const mat = sight.material as THREE.LineDashedMaterial;
      const dashed = occ > 0.5;
      mat.dashSize = dashed ? 0.07 : 1e3;
      mat.gapSize = dashed ? 0.05 : 0;
      mat.depthTest = !dashed;
      sight.computeLineDistances();
    }

    // ---- keep the view on the Moon (from the ground)
    if (lastLookWritten && lockLook) {
      const l = s.look;
      if (Math.abs(l.azDeg - lastLookWritten.az) > 1.5 && Math.abs(((l.azDeg - lastLookWritten.az + 540) % 360) - 180) > 1.5) {
        lockLook = false; // the viewer took the view themselves
        panel.update("lock", { value: false });
      } else if (Math.abs(l.altDeg - lastLookWritten.alt) > 1.5) {
        lockLook = false;
        panel.update("lock", { value: false });
      }
    }
    if (lockLook && f.mode === "observer") {
      const az = view.azDeg;
      const al = clamp(view.altDeg, -10, 90);
      const l = state.get().look;
      if (Math.abs(l.azDeg - az) > 0.05 || Math.abs(l.altDeg - al) > 0.05) {
        lastLookWritten = { az, alt: al };
        state.set({ look: { ...l, azDeg: az, altDeg: al } });
      }
    } else lastLookWritten = null;

    // ---- text, a few times a second
    const now = performance.now();
    if (now - lastText < 250) return;
    lastText = now;
    const p = core.resolveMoonParams(s.flat);
    panel.update("tilt-globe", { value: `${fmtSigned(gView.rollDeg)}` });
    // every flat number goes through the matrix (D71): the Moon's place and size where the Moon is stated or a what-if, its face and tilt only where the face is
    const gM = gateNow(s, "moon");
    const gF = gateNow(s, "moon-face");
    const NONE = SAYS_NOTHING;
    panel.update("tilt-flat", { value: gF.shows ? `${fmtSigned(fView.rollDeg)}` : NONE, hint: gF.shows ? undefined : whyNot(gF) });
    panel.update("alt-globe", { value: fmtAlt(gView.altDeg) });
    panel.update("alt-flat", { value: gM.shows ? fmtAlt(fView.altDeg) : NONE, hint: gM.shows ? undefined : whyNot(gM) });
    panel.update("size-globe", { value: `${gView.angularDiameterDeg.toFixed(2)}°` });
    panel.update("size-flat", { value: gM.shows ? `${fView.angularDiameterDeg.toFixed(2)}°` : NONE });
    panel.update("turn-flat", { value: gF.shows ? `${fView.faceOffsetDeg.toFixed(0)}°` : NONE });
    if (lockOn) {
      panel.update("lock-angle", { value: gF.shows ? `${fView.faceOffsetDeg.toFixed(0)}°` : NONE });
      panel.update("lock-far", { value: gF.shows ? `${Math.round(farSideShare(fView.faceOffsetDeg) * 100)}%` : NONE });
    }
    panel.update("globe-dist", { value: fmtKm(gView.distanceKm, 0) });
    panel.update("find-note", { value: findNote || `${new Date(f.epochMs).toISOString().slice(0, 16).replace("T", " ")} UT` });
    void p;
  }

  const flatPos: [number, number, number] = [0, 0, 0];
  function moonFlat(f: FrameInfo): readonly [number, number, number] {
    const v = core.flatMoonPosition(f.epochMs, f.state.flat);
    flatPos[0] = v[0];
    flatPos[1] = v[1];
    flatPos[2] = v[2];
    return flatPos;
  }

  // ---- debug and test read-back (like the rest of the app's __parallax handle)
  const debug = {
    get views() {
      return { globe: gView, flat: fView };
    },
    get tickDeg() {
      return inset?.tickDeg() ?? null;
    },
    get telescope() {
      return inset?.telescopeNow() ?? null;
    },
    get occlusion() {
      return occNow;
    },
    get drift() {
      return { phase: drift.phase, p: drift.p, seconds: drift.seconds };
    },
    get cities() {
      return { a: placeA, b: placeB };
    },
    setCities,
    drift_: drift,
    trueScale: {
      get running() {
        return ts.running;
      },
      get phase() {
        return ts.phase;
      },
      get e() {
        return ts.e;
      },
      get distanceScene() {
        return gDist;
      },
      start: startTrueScale,
      cancel: cancelTrueScale,
    },
    wilson: {
      get on() {
        return wilsonOn;
      },
      /** The address of the picture on the Moon ball now (the one in the observer's inset is always the same). */
      get ballMap() {
        const m = (ball?.mesh.material as THREE.MeshLambertMaterial | undefined)?.map;
        return (m?.image as HTMLImageElement | undefined)?.src ?? null;
      },
      set: setWilson,
    },
    faceLock: {
      get on() {
        return lockOn;
      },
      get place() {
        return lockPlace;
      },
      set(on: boolean, p?: Place) {
        if (p) setLockPlace(p);
        setLock(on);
        panel.update("face-lock", { value: on });
      },
      get readouts() {
        return fView ? { angleDeg: fView.faceOffsetDeg, farSideShare: farSideShare(fView.faceOffsetDeg), rollDeg: fView.rollDeg } : null;
      },
    },
  };

  return {
    sections,
    async enter() {
      (window as unknown as { __parallax?: Record<string, unknown> }).__parallax ??= {};
      (window as unknown as { __parallax: Record<string, unknown> }).__parallax["moonFace"] = debug;
      scope.onDispose(() => {
        const w = window as unknown as { __parallax?: Record<string, unknown> };
        if (w.__parallax) delete w.__parallax["moonFace"];
      });
      texture = await loadMoonTexture(ctx.signal);
      if (texture) scope.onDispose(() => texture?.dispose());
      setupObjects();
      setupLabels();
      if (wilsonOn) setWilson(true);

      // a link may carry the two places, how far along, the time, and the face rule
      const q = linkParams();
      placeA = parseLatLon(q.get("a"), "A") ?? placeA;
      placeB = parseLatLon(q.get("b"), "B") ?? placeB;
      const face = q.get("face");
      const t = q.get("t");
      const tMs = t ? (/^\d{10,}$/.test(t) ? Number(t) : Date.parse(t)) : NaN;
      const u = Number(q.get("u"));

      // the clock is frozen at a moment when the Moon is up along the whole path, unless the link names one
      let epoch = state.get().time.epochMs;
      if (Number.isFinite(tMs)) epoch = tMs;
      else {
        const good = core.findMoonUpTime(placeA, placeB, epoch, 30, 5);
        if (good !== null) {
          epoch = good;
          findNote = `Started at ${new Date(good).toISOString().slice(0, 16).replace("T", " ")} UT, the first hour the Moon is above 5° at every point.`;
        }
      }
      const flat = { ...state.get().flat };
      if (face === "down" || face === "inward") flat.moonFace = face;
      state.set({
        view: "outside",
        place: placeA,
        placeMotion: "fly",
        flat,
        time: { ...state.get().time, epochMs: epoch, playing: false },
      });
      lastPlaceWritten = placeA;
      if (q.has("u") && Number.isFinite(u) && u > 0 && u <= 1) {
        drift.scrub(u);
        setMotion("follow");
        writePlace();
      }
      reframe(0);

      scope.onDispose(
        state.subscribe((n, p) => {
          if (n.model !== p.model) reframe(n.model === "flat" ? 1 : 0);
        }),
      );
      scope.onDispose(() => {
        setMotion("fly");
        stage.setEarthOpacity(1);
      });
    },
    update: frameUpdate,
    photoQuery() {
      return { facingAzDeg: undefined };
    },
    exit() {
      drift.pause();
      if (ts.running) endTrueScale();
    },
    dispose() {
      if (ts.running) endTrueScale();
      stage.setOutsideOverride?.(null);
      stage.setEarthOpacity(1);
    },
  };
}

const demo: DemoModule = { meta, create };
export default demo;
