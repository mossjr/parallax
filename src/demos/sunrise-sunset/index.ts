import * as THREE from "three";
import type { DemoContext, DemoInstance, DemoModule, FrameInfo, LabelSpec, PanelSection } from "../../contracts/app";
import type { FlatParams, LatLon, StarCatalogue } from "../../contracts/core";
import { formatClock, startOfLocalDay, sunDay, flatLightDay, dayLengthHours, subsolarPoint, sunAngularDiameterDeg, flatSunSizeRange, OBSERVED_SUN_DIAMETER, type SunDay, type FlatLightDay } from "../../core";
import { currentSettings, setLabelPref } from "../../app/settings";
import { discSection, flatParametersSection, lightRadiusHint } from "../../app/shared";
import { fmtKm } from "../../app/units";
import { el } from "../../ui/dom";
import { icon } from "../../ui/icons";
import { smoothstep } from "../../engine/flight";
import { morphFrame } from "../../engine/morph";
import { StarSky } from "../../engine/starfield";
import { SunSprite } from "../../engine/sun";
import { meta } from "./meta";

const R_KM = 6371.0088;
const DEG = Math.PI / 180;
const OBS_R = 50;
const RATE_MIN = 60;
const RATE_MAX = 14400;
const rateFor = (v: number): number => Math.round(RATE_MIN * Math.pow(RATE_MAX / RATE_MIN, v));
const valueForRate = (r: number): number => Math.log(r / RATE_MIN) / Math.log(RATE_MAX / RATE_MIN);
const fmtRate = (r: number): string => (r < 3600 ? `${Math.round(r / 60)} min per second` : `${(r / 3600).toFixed(r % 3600 === 0 ? 0 : 1)} h per second`);

const hm = (h: number): string => {
  const m = Math.round(h * 60);
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`;
};

const dirFromAltAz = (out: THREE.Vector3 | number[], altDeg: number, azDeg: number): void => {
  const a = altDeg * DEG;
  const z = azDeg * DEG;
  const x = Math.sin(z) * Math.cos(a);
  const y = Math.sin(a);
  const zz = -Math.cos(z) * Math.cos(a);
  if (Array.isArray(out)) {
    out[0] = x;
    out[1] = y;
    out[2] = zz;
  } else out.set(x, y, zz);
};

function create(ctx: DemoContext): DemoInstance {
  const { core, state, stage, scope } = ctx;
  let cat: StarCatalogue | null = null;
  let stars: StarSky | null = null;
  let sunGlobe: SunSprite | null = null;
  let sunFlat: SunSprite | null = null;
  let groundRing: THREE.Mesh | null = null;
  let stem: THREE.Line | null = null;
  let stemPos: Float32Array | null = null;
  let precessAt = NaN;
  let lastText = 0;
  let evKey = "";
  let magnify = 1;
  let range = { min: 0, max: 0, key: "" };
  let gEv: SunDay | null = null;
  let fEv: FlatLightDay | null = null;
  const sky = { sun: [0, 1, 0], day: 0, glow: 0 };
  const mBasis = new THREE.Matrix4();
  const mRot = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
  const vE = new THREE.Vector3();
  const vU = new THREE.Vector3();
  const vN = new THREE.Vector3();
  const vS = new THREE.Vector3();

  const tz = (): string => state.get().place.timezone ?? "UTC";

  const sections = (): PanelSection[] => {
    const s = state.get();
    return [
      {
        id: "when",
        title: "Date and time",
        icon: "clock",
        defaultOpen: true,
        controls: [
          {
            type: "datetime",
            id: "when",
            label: "Local date and time",
            hint: `In ${tz().replace(/_/g, " ")}. Drag the slider to move through the day.`,
            value: s.time.epochMs,
            timeZone: tz(),
            onChange: (ms) => state.set({ time: { ...state.get().time, epochMs: ms, playing: false } }),
          },
          {
            type: "button",
            id: "play",
            label: s.time.playing ? "Pause" : "Play the day",
            variant: "primary",
            onClick: () => {
              ctx.audio.sfx("toggle");
              const t = state.get().time;
              state.set({ time: { ...t, playing: !t.playing } });
            },
          },
          {
            type: "slider",
            id: "speed",
            label: "Speed",
            min: 0,
            max: 1,
            step: 0.01,
            value: valueForRate(s.time.rateSecPerSec),
            format: (v) => fmtRate(rateFor(v)),
            onChange: (v) => state.set({ time: { ...state.get().time, rateSecPerSec: rateFor(v) } }),
          },
          { type: "button", id: "to-rise", label: "Go to sunrise", variant: "secondary", icon: "sun", onClick: () => jump("sunrise") },
          { type: "button", id: "to-set", label: "Go to sunset", variant: "secondary", icon: "sun", onClick: () => jump("sunset") },
        ],
      },
      {
        id: "predict",
        title: "What each model predicts",
        icon: "compass",
        defaultOpen: true,
        controls: [
          { type: "readout", id: "g-rise", label: "Globe: sunrise", value: "…", tone: "model-globe" },
          { type: "readout", id: "g-set", label: "Globe: sunset", value: "…", tone: "model-globe" },
          { type: "readout", id: "g-len", label: "Globe: daylight", value: "…", tone: "model-globe" },
          { type: "readout", id: "g-now", label: "Globe: sun now", value: "…", tone: "model-globe" },
          { type: "readout", id: "f-rise", label: "Flat: light arrives", value: "…", tone: "model-flat" },
          { type: "readout", id: "f-set", label: "Flat: light leaves", value: "…", tone: "model-flat" },
          { type: "readout", id: "f-len", label: "Flat: daylight", value: "…", tone: "model-flat" },
          { type: "readout", id: "f-now", label: "Flat: sun now", value: "…", tone: "model-flat" },
          { type: "readout", id: "f-lit", label: "Flat: place is", value: "…", tone: "model-flat", hint: "Inside or outside the circle of light around the point under the sun." },
          { type: "readout", id: "f-par", label: "Flat sun, as stated", value: "…", tone: "model-flat", hint: "Change these under Flat model: the sun." },
        ],
      },
      {
        id: "sun-size",
        title: "How big the sun looks",
        icon: "sun",
        defaultOpen: true,
        controls: [
          { type: "readout", id: "a-observed", label: "Observed", value: `about ${OBSERVED_SUN_DIAMETER.meanDeg.toFixed(2)}°`, hint: `Apparent diameter of the sun seen from Earth, ${OBSERVED_SUN_DIAMETER.minDeg.toFixed(2)}° to ${OBSERVED_SUN_DIAMETER.maxDeg.toFixed(2)}° over the year (NASA Sun Fact Sheet).` },
          { type: "readout", id: "a-globe", label: "Globe model, now", value: "…", tone: "model-globe", hint: "Computed from the Earth to sun distance on this date." },
          { type: "readout", id: "a-flat", label: "Flat model, now", value: "…", tone: "model-flat", hint: "2 × atan(diameter ÷ 2 ÷ distance), from the stated height and diameter. It changes as the sun moves nearer and farther." },
          { type: "readout", id: "a-flat-range", label: "Flat model, while lit today", value: "…", tone: "model-flat", hint: "Smallest and largest size across today, counting only the time this place is inside the circle of light." },
          {
            type: "slider",
            id: "magnify",
            label: "Magnify sun",
            hint: "Draws the sun this many times larger so changes are easier to see. The numbers above are always the true size.",
            min: 1,
            max: 20,
            step: 1,
            value: magnify,
            format: (v) => (v <= 1 ? "×1, true size" : `×${Math.round(v)}, enlarged`),
            onChange: (v) => {
              magnify = Math.max(1, Math.round(v));
            },
          },
        ],
      },
      labelsSection(),
      discSection(state, ctx.panel, { observer: true, lit: { controlId: "p-light-r", baseHint: lightRadiusHint(core.DEFAULT_FLAT_PARAMS.lightRadiusKm) } }),
      flatParametersSection(state, core, ["sunHeightKm", "sunDiameterKm", "lightRadiusKm"], "Flat model: the sun"),
    ];
  };

  function jump(kind: "sunrise" | "sunset"): void {
    ctx.audio.sfx("select");
    const flat = stage.morph >= 0.5;
    const t = flat ? (kind === "sunrise" ? fEv?.sunrise : fEv?.sunset) : kind === "sunrise" ? gEv?.sunrise : gEv?.sunset;
    if (t == null) return;
    state.set({ time: { ...state.get().time, epochMs: t, playing: false } });
  }

  function events(p: LatLon & { timezone?: string }, epoch: number, flat: FlatParams): void {
    const day0 = startOfLocalDay(epoch, p.timezone ?? "UTC");
    const key = `${p.lat.toFixed(3)},${p.lon.toFixed(3)},${day0},${flat.sunHeightKm},${flat.lightRadiusKm},${flat.sunDiameterKm}`;
    if (key === evKey) return;
    evKey = key;
    gEv = sunDay(p, day0);
    fEv = flatLightDay(p, day0, flat);
    // the flat sun's apparent size while this place is lit, across the local day (Karan's core, 5-minute steps)
    const r = flatSunSizeRange(p, day0, flat);
    range = r ? { min: r.minDeg, max: r.maxDeg, key } : { min: NaN, max: NaN, key };
  }

  const clock = (t: number | null): string => (t == null ? "none today" : formatClock(t, tz()));

  function addObjects(): void {
    sunGlobe = new SunSprite("far", stage.uniforms.uAlphaGlobe, true);
    sunFlat = new SunSprite("near", stage.uniforms.uAlphaFlat, true);
    scope.add(stage.layers.skyGlobe, sunGlobe.object);
    scope.add(stage.layers.skyFlat, sunFlat.object);
    scope.onDispose(() => {
      sunGlobe?.dispose();
      sunFlat?.dispose();
    });

    const ringMat = new THREE.MeshBasicMaterial({ color: 0xf2c56e, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthTest: false });
    groundRing = new THREE.Mesh(new THREE.RingGeometry(0.02, 0.026, 48), ringMat);
    groundRing.rotation.order = "XYZ";
    groundRing.matrixAutoUpdate = false;
    groundRing.renderOrder = 40;
    groundRing.frustumCulled = false;
    scope.add(stage.layers.overlay, groundRing);

    stemPos = new Float32Array(6);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(stemPos, 3));
    stem = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xf2c56e, transparent: true, opacity: 0, depthTest: false }));
    stem.frustumCulled = false;
    stem.renderOrder = 40;
    scope.add(stage.layers.overlay, stem);
  }

  const updateMarkers = (f: FrameInfo): void => {
    if (!groundRing || !stem || !stemPos) return;
    const sub = subsolarPoint(f.epochMs);
    const fr = morphFrame(sub.lat, sub.lon, f.morph, undefined, stage.discScale ?? 1);
    const k = 1 + Math.max(0, Math.min(2.5, 0.8 * (1 + f.morph)));
    // a ring lying on the surface at the point under the sun, oriented by the local frame
    const m = mBasis.makeBasis(vE.set(fr.east.x, fr.east.y, fr.east.z), vU.set(fr.up.x, fr.up.y, fr.up.z), vN.set(-fr.north.x, -fr.north.y, -fr.north.z));
    m.multiply(mRot);
    m.scale(vS.set(k, k, k));
    m.setPosition(fr.position.x + fr.up.x * 0.004, fr.position.y + fr.up.y * 0.004, fr.position.z + fr.up.z * 0.004);
    groundRing.matrix.copy(m);
    groundRing.matrixWorldNeedsUpdate = true;
    // a line from that point up to the flat sun, shown once the disc is mostly flat
    const P = stage.uniforms.uSunPos.value;
    stemPos[0] = P.x;
    stemPos[1] = 0;
    stemPos[2] = P.z;
    stemPos[3] = P.x;
    stemPos[4] = P.y;
    stemPos[5] = P.z;
    (stem.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    (stem.material as THREE.LineBasicMaterial).opacity = smoothstep(0.55, 0.9, f.morph) * 0.55;
  };

  // ---- Outside view names (Labels chips): Sun, Place, and the Terminator (globe) or the light radius (flat).
  const labelsSection = (): PanelSection => ({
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
          const defs: { key: "sun" | "place" | "terminator"; text: () => string; hint: string }[] = [
            { key: "sun", text: () => "Sun", hint: "Names the sun, in the sky and from outside." },
            { key: "place", text: () => "Place", hint: "Names the observer's place." },
            { key: "terminator", text: () => (state.get().model === "flat" ? "Light radius" : "Terminator"), hint: "Globe: the line where day meets night. Flat: the edge of the circle of light." },
          ];
          const btns = defs.map((d) => {
            const label = el("span", { text: d.text() });
            const b = el("button", { class: "chip-toggle", type: "button", "aria-pressed": String(currentSettings().labels[d.key]) }, el("span", { class: "chip-check", "aria-hidden": "true" }, icon("check", 14)), label);
            b.title = d.hint;
            b.addEventListener("click", () => {
              const on = !currentSettings().labels[d.key];
              setLabelPref(d.key, on);
              b.setAttribute("aria-pressed", String(on));
              ctx.audio.sfx("toggle");
            });
            row.append(b);
            return { label, d };
          });
          host.append(row, el("p", { class: "hint", text: "Names on the scene. Remembered on this device." }));
          const off = state.subscribe((n, p) => {
            if (n.model !== p.model) for (const x of btns) x.label.textContent = x.d.text();
          });
          return { dispose: off };
        },
      },
    ],
  });

  const nameCam = new THREE.Vector3();
  const nameS = new THREE.Vector3();
  let sunFlatText = "";
  const flatSunText = (km: number): string => `Sun, ${fmtKm(km, 0)} up (assumed) · marker not to scale`;

  function setupOutsideLabels(): void {
    const outside = (f: FrameInfo): boolean => f.mode === "outside" || f.mode === "transition";
    const world = (obj: THREE.Object3D, out: THREE.Vector3): void => {
      obj.updateWorldMatrix(true, false);
      obj.getWorldPosition(out);
    };
    ctx.labels.set({
      id: "sun-out-globe",
      text: "Sun, far away",
      detail: "Its rays arrive almost parallel",
      kind: "sun",
      anchor(out, f) {
        if (!outside(f) || f.morph >= 0.5 || !currentSettings().labels.sun || !sunGlobe) return false;
        world(sunGlobe.object, out);
        return true;
      },
    });
    sunFlatText = flatSunText(state.get().flat.sunHeightKm);
    const setFlatSun = (): void => {
      ctx.labels.set({
        id: "sun-out-flat",
        text: sunFlatText,
        kind: "sun",
        anchor(out, f) {
          if (!outside(f) || f.morph < 0.5 || !currentSettings().labels.sun || !sunFlat) return false;
          world(sunFlat.object, out);
          return true;
        },
      });
    };
    setFlatSun();
    refreshFlatSunText = () => {
      const t = flatSunText(state.get().flat.sunHeightKm);
      if (t === sunFlatText) return;
      sunFlatText = t;
      setFlatSun();
    };
    // the pin's own name
    const placeAnchor: LabelSpec["anchor"] = (out, f) => {
      if (!outside(f) || !currentSettings().labels.place) return false;
      const p = f.state.place;
      const fr = morphFrame(p.lat, p.lon, f.morph, undefined, stage.discScale ?? 1);
      out.set(fr.position.x + fr.up.x * 0.03, fr.position.y + fr.up.y * 0.03, fr.position.z + fr.up.z * 0.03);
      return true;
    };
    const setPlace = (): void => ctx.labels.set({ id: "place-out", text: state.get().place.name, kind: "place", anchor: placeAnchor });
    setPlace();

    // globe: the day/night circle, named where it is closest to the viewer
    ctx.labels.set({
      id: "terminator",
      text: "Terminator",
      detail: "Where day meets night",
      kind: "place",
      anchor(out, f) {
        if (!outside(f) || f.morph >= 0.5 || !currentSettings().labels.terminator) return false;
        const S = stage.uniforms.uSunDir.value;
        nameS.set(S.x, S.y, S.z).normalize();
        nameCam.copy(stage.camera.position);
        nameCam.addScaledVector(nameS, -nameCam.dot(nameS));
        if (nameCam.lengthSq() < 1e-6) return false;
        out.copy(nameCam.normalize()).multiplyScalar(1.01);
        return true;
      },
    });

    // flat: the edge of the circle of light on the disc, named on the side nearest the viewer
    const lightAnchor: LabelSpec["anchor"] = (out, f) => {
      if (!outside(f) || f.morph < 0.5 || !currentSettings().labels.terminator) return false;
      const P = stage.uniforms.uSunPos.value;
      const r = f.state.flat.lightRadiusKm / R_KM;
      const cam = stage.camera.position;
      for (const sign of [1, -1]) {
        let dx = (cam.x - P.x) * sign;
        let dz = (cam.z - P.z) * sign;
        const n = Math.hypot(dx, dz) || 1;
        dx /= n;
        dz /= n;
        const x = P.x + dx * r;
        const z = P.z + dz * r;
        if (Math.hypot(x, z) < Math.PI * 0.97) {
          out.set(x, 0.01, z);
          return true;
        }
      }
      return false; // the edge of the light is off the disc here
    };
    const setLight = (): void =>
      ctx.labels.set({ id: "light-radius", text: `Light radius ${fmtKm(state.get().flat.lightRadiusKm, 0)} (assumed)`, kind: "place", anchor: lightAnchor });
    setLight();

    scope.onDispose(
      state.subscribe((n, p) => {
        if (n.place !== p.place) setPlace();
        if (n.flat.lightRadiusKm !== p.flat.lightRadiusKm) setLight();
        if (n.flat.sunHeightKm !== p.flat.sunHeightKm) refreshFlatSunText();
      }),
    );
    scope.onDispose(() => {
      for (const id of ["sun-out-globe", "sun-out-flat", "place-out", "terminator", "light-radius"]) ctx.labels.remove(id);
    });
  }

  let refreshFlatSunText: () => void = () => {};

  return {
    sections,
    async enter() {
      cat = await core.loadStars(ctx.signal);
      stars = new StarSky(cat, stage.uniforms);
      scope.onDispose(() => stars?.dispose());
      stars.setCount(core.countBrighterThan(cat, 4.6));
      stars.setTrailAngle(0);
      stars.setBoost(0.9);
      for (const o of [stars.globeHeads]) scope.add(stage.layers.skyGlobe, o);
      for (const o of [stars.flatHeads]) scope.add(stage.layers.skyFlat, o);
      // every star on screen here turns with the sky (as in Star trails): the still decorative starfield is off in this demo
      stage.layers.earth.userData["noBackdrop"] = true;
      addObjects();
      stage.layers.earth.userData["dayNight"] = true;
      stage.layers.earth.userData["observerSky"] = sky;

      ctx.labels.set({
        id: "sun",
        text: "Sun",
        kind: "sun",
        detail: undefined,
        anchor(out, f) {
          if (f.mode !== "observer" || !currentSettings().labels.sun) return false;
          const flat = f.morph >= 0.5;
          const p = f.state.place;
          const a = flat ? core.flatSunView(p, f.epochMs, f.state.flat) : core.sunAltAz(p, f.epochMs);
          if (a.altDeg < 1) return false;
          dirFromAltAz(out, a.altDeg, a.azDeg);
          out.multiplyScalar(OBS_R * 0.98);
          return true;
        },
      });
      scope.onDispose(() => ctx.labels.remove("sun"));
      setupOutsideLabels();

      // Start just before today's sunrise at the observer's place, looking toward it.
      const s = state.get();
      const day0 = startOfLocalDay(Date.now(), s.place.timezone ?? "UTC");
      const g = sunDay(s.place, day0);
      const rise = g.sunrise ?? day0 + 6 * 3_600_000;
      const a = core.sunAltAz(s.place, rise);
      state.set({
        view: "observer",
        look: { azDeg: g.sunrise ? a.azDeg : 90, altDeg: 14, fovDeg: state.get().look.fovDeg },
        time: { epochMs: rise - 20 * 60_000, rateSecPerSec: 600, playing: !state.get().reducedMotion },
      });
    },
    update(f: FrameInfo) {
      if (!stars || !sunGlobe || !sunFlat) return;
      const s = f.state;
      const p = s.place;
      const U = stage.uniforms;
      const g = U.uGmst.value;
      const c = Math.cos(g);
      const sn = Math.sin(g);
      // The sky layers carry a rotation by -GMST, so the sun (which is fixed to the Earth's frame) is put in with the opposite turn.
      const S = U.uSunDir.value;
      sunGlobe.object.position.set(c * S.x + sn * S.z, S.y, -sn * S.x + c * S.z);
      const P = U.uSunPos.value;
      sunFlat.object.position.set(c * P.x + sn * P.z, P.y, -sn * P.x + c * P.z);
      sunFlat.setPhysicalDiameter(s.flat.sunDiameterKm / R_KM);
      // true angular size: no minimum-size floor in the ground view, so a change in distance can be seen. "Magnify" is the viewer's own choice.
      const minPx = f.mode === "observer" ? 1 : 11;
      sunFlat.setMinPx(minPx);
      sunGlobe.setMinPx(minPx);
      sunFlat.setMagnify(magnify);
      sunGlobe.setMagnify(magnify);
      sunGlobe.setAngularDiameterRad(sunAngularDiameterDeg(f.epochMs) * DEG);

      if (Number.isNaN(precessAt) || Math.abs(f.epochMs - precessAt) > 20 * 86_400_000) {
        precessAt = f.epochMs;
        stars.setPrecession(core.precessionMatrix(f.epochMs));
      }

      const globeSun = core.sunAltAz(p, f.epochMs);
      const flatSun = core.flatSunView(p, f.epochMs, s.flat);
      const flatModel = f.morph >= 0.5;
      const alt = flatModel ? flatSun.altDeg : globeSun.altDeg;
      const az = flatModel ? flatSun.azDeg : globeSun.azDeg;
      // how bright the sky is: by the sun's height (globe), or by the place's distance inside the lit circle (flat)
      const margin = (s.flat.lightRadiusKm - flatSun.groundDistanceKm) / s.flat.lightRadiusKm;
      const day = flatModel ? smoothstep(-0.02, 0.1, margin) : smoothstep(-9, 6, globeSun.altDeg);
      dirFromAltAz(sky.sun, alt, az);
      sky.day = day;
      sky.glow = flatModel ? Math.max(0, 1 - Math.abs(margin - 0.03) / 0.08) * 0.9 : Math.exp(-(((globeSun.altDeg - 1) / 7) ** 2)) * 0.95;
      stars.setDim(Math.pow(day, 0.6));
      updateMarkers(f);

      const now = performance.now();
      if (now - lastText < 250) return;
      lastText = now;
      events(p, f.epochMs, s.flat);
      ctx.panel.update("play", { label: s.time.playing ? "Pause" : "Play the day" });
      ctx.panel.update("when", { value: f.epochMs });
      const gl = gEv!;
      const fl = fEv!;
      ctx.panel.update("g-rise", { value: gl.state === "normal" || gl.sunrise ? clock(gl.sunrise) : gl.state === "midnight-sun" ? "sun stays up" : "sun stays down" });
      ctx.panel.update("g-set", { value: gl.state === "normal" || gl.sunset ? clock(gl.sunset) : gl.state === "midnight-sun" ? "sun stays up" : "sun stays down" });
      ctx.panel.update("g-len", { value: hm(dayLengthHours(gl)) });
      ctx.panel.update("g-now", { value: `${globeSun.altDeg.toFixed(1)}° up, bearing ${Math.round(globeSun.azDeg)}°` });
      const lit = fl.state === "lit-all-window" ? "lit all day" : fl.state === "dark-all-window" ? "dark all day" : null;
      ctx.panel.update("f-rise", { value: lit ?? clock(fl.sunrise) });
      ctx.panel.update("f-set", { value: lit ?? clock(fl.sunset) });
      const flen = fl.sunrise != null && fl.sunset != null ? ((fl.sunset - fl.sunrise) / 3_600_000 + 24) % 24 : fl.state === "lit-all-window" ? 24 : 0;
      ctx.panel.update("f-len", { value: hm(flen) });
      ctx.panel.update("f-now", { value: `${flatSun.altDeg.toFixed(1)}° up, bearing ${Math.round(flatSun.azDeg)}°, ${flatSun.angularDiameterDeg.toFixed(2)}° wide, ${fmtKm(flatSun.distanceKm, 0)} away` });
      ctx.panel.update("f-lit", { value: flatSun.inLight ? "inside the light" : "outside the light" });
      ctx.panel.update("f-par", { value: `${fmtKm(s.flat.sunHeightKm, 0)} up, ${fmtKm(s.flat.sunDiameterKm)} wide, lights ${fmtKm(s.flat.lightRadiusKm, 0)}` });
      ctx.panel.update("a-globe", { value: `${sunAngularDiameterDeg(f.epochMs).toFixed(2)}°` });
      ctx.panel.update("a-flat", { value: `${flatSun.angularDiameterDeg.toFixed(2)}°` });
      ctx.panel.update("a-flat-range", { value: Number.isNaN(range.min) ? "no light today" : `${range.min.toFixed(2)}° to ${range.max.toFixed(2)}°` });
    },
    // Round 3 item 1: the Sun is a body the Observer view can lock on to (the look bar's "Sun" chip). Flat model: the local sun's computed
    // direction (straight line to the Sun at its stated height), the same numbers the readouts show. Below the horizon it keeps tracking
    // and asks the shell to ghost the ground.
    lockTarget(f: FrameInfo) {
      const p = f.state.place;
      const a = f.morph >= 0.5 ? core.flatSunView(p, f.epochMs, f.state.flat) : core.sunAltAz(p, f.epochMs);
      return { label: "Sun", azDeg: a.azDeg, altDeg: a.altDeg, ghostGround: true };
    },
    onShared(next, prev) {
      if (next.place !== prev.place) {
        evKey = "";
        ctx.panel.replaceSection(sections()[0]!);
      }
    },
    photoQuery() {
      return { facingAzDeg: state.get().look.azDeg };
    },
    exit() {},
    dispose() {
      stage.layers.earth.userData["dayNight"] = false;
      stage.layers.earth.userData["observerSky"] = null;
    },
  };
}

const demo: DemoModule = { meta, create };
export default demo;
