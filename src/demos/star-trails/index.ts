import type { DemoContext, DemoInstance, DemoModule, FrameInfo, PanelSection } from "../../contracts/app";
import type { StarCatalogue } from "../../contracts/core";
import { Matrix4, Vector3, Line, LineBasicMaterial, BufferGeometry, BufferAttribute, Sphere, Color } from "three";
import { startOfLocalDay } from "../../core";
import { StarSky } from "../../engine/starfield";
import {
  DEFAULT_EXPOSURE_SECONDS,
  EXPOSURE_NOTE,
  EXPOSURE_TICKS,
  SIDEREAL_DAY_SECONDS,
  arcRadiansForExposure,
  describeExposure,
  exposureFromSlider,
  formatDuration,
  sliderFromExposure,
  snapExposure,
} from "../../core/exposure";
import { el } from "../../ui/dom";
import { icon } from "../../ui/icons";
import { currentSettings, setLabelPref } from "../../app/settings";
import { discSection, flatMapSelectorSection, flatParametersSection } from "../../app/shared";
import { flatNoteControl, gateNow } from "../../app/flatGate";
import { meta } from "./meta";

/** The stars the viewer can ask to have named. The first key of a group carries the tag; the others get a ring. */
const GROUPS: ReadonlyArray<{ id: string; chip: string; tag: string; detail: string; hint: string; keys: readonly string[] }> = [
  { id: "polaris", chip: "Polaris", tag: "Polaris", detail: "The North Star", hint: "Polaris is the star nearest the north celestial pole.", keys: ["polaris"] },
  { id: "sigma", chip: "Sigma Octantis", tag: "Sigma Octantis", detail: "The faint South Star", hint: "Sigma Octantis is the faint star nearest the south celestial pole.", keys: ["sigma-octantis"] },
  { id: "cross", chip: "Southern Cross", tag: "Southern Cross", detail: "Points toward the pole", hint: "The four bright stars of Crux; the long axis points toward the south celestial pole.", keys: ["acrux", "mimosa", "gacrux", "imai"] },
];

const SIDEREAL_RAD_PER_S = (2 * Math.PI) / SIDEREAL_DAY_SECONDS;
const DEG = Math.PI / 180;
/** Observer space distance for labels (matches the sky sphere the stage draws in observer view). */
const OBS_R = 50;

/** Playback speeds, as simulated seconds per real second. The slider is exponential: 1 minute per second up to 4 hours per second. */
const RATE_MIN = 60;
const RATE_MAX = 14400;
const rateFor = (v: number): number => Math.round(RATE_MIN * Math.pow(RATE_MAX / RATE_MIN, v));
const valueForRate = (r: number): number => Math.log(r / RATE_MIN) / Math.log(RATE_MAX / RATE_MIN);

export function fmtRate(r: number): string {
  if (r < 3600) return `${Math.round(r / 60)} min per second`;
  const h = r / 3600;
  return `${h % 1 === 0 ? h : h.toFixed(1)} h per second`;
}
export function fmtDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  if (m < 1) return "0 min";
  const h = Math.floor(m / 60);
  return h ? `${h} h ${String(m % 60).padStart(2, "0")} min` : `${m} min`;
}

const TIER_NAMES: Array<[number, string]> = [
  [2.9, "Few"],
  [4.15, "Some"],
  [5.15, "Many"],
  [6.0, "All"],
];
function complexityLabel(core: DemoContext["core"], c: number, cat: StarCatalogue): string {
  const lim = core.magnitudeLimitFor(c);
  const n = core.countBrighterThan(cat, lim);
  const tier = TIER_NAMES.find(([m]) => Math.abs(m - lim) < 0.12)?.[1];
  return `${tier ? `${tier} · ` : ""}${n.toLocaleString("en-AU")} stars`;
}

function create(ctx: DemoContext): DemoInstance {
  const { core, state, stage, scope } = ctx;
  let cat: StarCatalogue | null = null;
  let sky: StarSky | null = null;
  // The exposure is how long the shutter stays open: the longest trail a star leaves. `grown` is how much of it has been drawn so far (the sky
  // turns it forward while time plays), so a trail grows up to the exposure and then keeps that length as it rotates.
  let exposureSec = DEFAULT_EXPOSURE_SECONDS;
  let grown = 0; // radians the sky has turned since the shutter opened (or since Clear trails)
  let exposure = 0; // radians of trail actually drawn now: min(grown, the exposure's arc)
  let complexity = 0.54;
  let precessAt = NaN;
  let lastText = 0;
  const shown: Record<string, boolean> = { ...currentSettings().labels };
  const flatM = new Matrix4();

  const runLabel = (playing: boolean): string => (playing ? "Stop" : "Start");

  let reference: "earth" | "stars" = "earth";
  let trailK = 1; // 0..1, how much of the trail is drawn (eased in and out when the Reference changes)
  scope.onDispose(() => stage.setReferenceFrame?.("earth"));
  const sections = (): PanelSection[] => {
    const s = state.get();
    return [
      {
        id: "trails",
        title: "Star trails",
        icon: "star",
        defaultOpen: true,
        controls: [
          {
            type: "button",
            id: "run",
            label: runLabel(s.time.playing),
            variant: "primary",
            onClick: () => {
              const t = state.get().time;
              ctx.audio.sfx("toggle");
              state.set({ time: { ...t, playing: !t.playing } });
            },
          },
          {
            type: "segmented",
            id: "reference",
            label: "Reference",
            hint: "Outside view only.",
            options: [
              { value: "earth", label: "Earth" },
              { value: "stars", label: "Stars" },
            ],
            value: reference,
            onChange: (v: string) => {
              reference = v === "stars" ? "stars" : "earth";
              ctx.audio.sfx("toggle");
              stage.setReferenceFrame?.(reference);
            },
          },
          {
            type: "slider",
            id: "speed",
            label: "Speed",
            hint: "How much sky time passes each second.",
            min: 0,
            max: 1,
            step: 0.01,
            value: valueForRate(s.time.rateSecPerSec),
            format: (v) => fmtRate(rateFor(v)),
            onChange: (v) => state.set({ time: { ...state.get().time, rateSecPerSec: rateFor(v) } }),
          },
          {
            type: "slider",
            id: "exposure-len",
            label: "Trail length (exposure)",
            hint: "How long the shutter stays open: the longest trail each star leaves. Both models, both views.",
            min: 0,
            max: 1,
            step: 0.01,
            value: sliderFromExposure(exposureSec),
            // a log scale, so a few minutes are as easy to pick as a few hours; the marks are Kyle's
            marks: EXPOSURE_TICKS.map((t) => ({ value: t.position, label: t.id === "full" ? "Full" : t.label.replace(" min", "m").replace(" h", "h").replace("4h (a typical photo)", "4h"), detail: t.label, emphasis: t.id === "4h" })),
            snapWithin: 0.02,
            shortFormat: (v) => (exposureFromSlider(v) >= SIDEREAL_DAY_SECONDS - 1e-6 ? "23 h 56 min" : formatDuration(exposureFromSlider(v))),
            format: (v) => describeExposure(exposureFromSlider(v)).text,
            onChange: (v) => {
              exposureSec = exposureFromSlider(v) >= SIDEREAL_DAY_SECONDS - 1e-6 ? SIDEREAL_DAY_SECONDS : snapExposure(exposureFromSlider(v), 0);
              // the trail takes the new length at once (a longer exposure is a longer trail, not a wait), then keeps it as the sky turns
              grown = Math.max(grown, arcRadiansForExposure(exposureSec));
            },
          },
          { type: "note", id: "exposure-note", label: "About long exposures", text: EXPOSURE_NOTE },
          {
            type: "slider",
            id: "complexity",
            label: "Stars",
            hint: "Fewer stars make the circles easier to follow. All is every star to magnitude 6.",
            min: 0,
            max: 1,
            step: 0.01,
            value: complexity,
            format: (v) => (cat ? complexityLabel(core, v, cat) : "…"),
            onChange: (v) => {
              complexity = v;
              applyCount();
            },
          },
          {
            type: "button",
            id: "full-exposure",
            label: "Show full exposure",
            variant: "secondary",
            onClick: () => {
              // draw every trail at the chosen length at once: the still-picture version of letting it run
              grown = arcRadiansForExposure(exposureSec);
              ctx.audio.sfx("select");
            },
          },
          {
            type: "button",
            id: "clear",
            label: "Clear trails",
            variant: "secondary",
            onClick: () => {
              grown = 0;
              ctx.audio.sfx("back");
            },
          },
          { type: "readout", id: "turned", label: "Trail drawn so far", value: "0", unit: "°", hint: "Grows while time plays, up to the exposure." },
          {
            type: "custom",
            id: "name-these",
            label: "Labels",
            mount(host) {
              host.append(el("p", { class: "chips-title", text: "Labels" }));
              const row = el("div", { class: "chips", role: "group", "aria-label": "Labels" });
              for (const g of GROUPS) {
                const b = el("button", { class: "chip-toggle", type: "button", "aria-pressed": String(shown[g.id]) }, el("span", { class: "chip-check", "aria-hidden": "true" }, icon("check", 14)), g.chip);
                b.title = g.hint;
                b.addEventListener("click", () => {
                  shown[g.id] = !shown[g.id];
                  setLabelPref(g.id as "polaris" | "sigma" | "cross", shown[g.id]!);
                  b.setAttribute("aria-pressed", String(shown[g.id]));
                  ctx.audio.sfx("toggle");
                });
                row.append(b);
              }
              host.append(row);
              return { dispose() {} };
            },
          },
        ],
      },
      {
        id: "predict",
        title: "What each model predicts",
        icon: "compass",
        defaultOpen: true,
        controls: [
          { type: "readout", id: "pred-globe", label: "Globe model predicts", value: "…", tone: "model-globe", hint: "The sky turns about the celestial pole, which stands as high above the horizon as your latitude." },
          { type: "readout", id: "pred-flat", label: "Flat model predicts", value: "…", tone: "model-flat", hint: "Every star circles one point above the centre of the disc." },
          flatNoteControl(state, "star-trails"),
          { type: "readout", id: "polaris", label: "Polaris altitude", value: "…", hint: "Degrees above the horizon. Negative means below it." },
          { type: "readout", id: "sigma", label: "Sigma Octantis altitude", value: "…" },
        ],
      },
      discSection(state, ctx.panel, { observer: true }),
      flatMapSelectorSection(state),
      flatParametersSection(state, core, ["starApexHeightKm", "starSurface"], "Flat model: star dome"),
    ];
  };

  const applyCount = (): void => {
    if (!cat || !sky) return;
    sky.setCount(core.countBrighterThan(cat, core.magnitudeLimitFor(complexity)));
    ctx.panel.update("complexity", { value: complexity });
  };

  function setupLabels(): void {
    if (!cat) return;
    for (const g of GROUPS) {
      for (const key of g.keys) {
        const n = cat.named.find((x) => x.key === key);
        if (!n) continue;
        const ra = cat.ra[n.index]!;
        const dec = cat.dec[n.index]!;
        const lead = key === g.keys[0];
        ctx.labels.set({
          id: key,
          // the first star of a group carries the tag; the rest get a ring only
          text: lead ? g.tag : "",
          detail: lead ? g.detail : undefined,
          kind: g.id === "polaris" ? "pole" : "star",
          anchor(out: Vector3, f: FrameInfo): boolean {
            if (f.mode !== "observer" || !shown[g.id]) return false;
            const p = f.state.place;
            if (f.morph < 0.5) {
              const a = core.starAltAz(ra, dec, p, f.epochMs);
              if (a.altDeg < 1) return false;
              const alt = a.altDeg * DEG;
              const az = a.azDeg * DEG;
              out.set(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)).multiplyScalar(OBS_R * 0.98);
              return true;
            }
            // the star's own point on this map; on the rectangle the east-west copy nearest the observer (D70)
            const w = core.flatStarPosition(ra, dec, f.epochMs, f.state.flat);
            out.set(stage.foldToObserver?.(w[0], p.lat, p.lon) ?? w[0], w[1], w[2]).applyMatrix4(flatM);
            return out.y > 0.0004;
          },
        });
      }
    }
  }

  /** The flat prediction in words, for the map showing (D69, D70): one centre, two (the observer's own first) or none, where the stars drift west along their parallels. */
  const flatCentres = (f: FrameInfo): string => {
    const g = gateNow(f.state, "stars");
    const axes = core.flatAxes(f.state.place, f.state.flat);
    const say = (a: { pole: "north" | "south"; view: { altDeg: number; azDeg: number } }): string => `${axes.length === 2 ? `${a.pole} centre ` : "centre "}${a.view.altDeg.toFixed(1)}° up, ${azName(a.view.azDeg)}`;
    if (!g.shows) return "This model doesn\u2019t say";
    if (axes.length === 0) return "no centre: the stars drift west along their parallels";
    const own = axes.length === 2 && f.state.place.lat < 0 ? [axes[1]!, axes[0]!] : axes;
    return own.map(say).join(" · ");
  };

  const azName = (az: number): string => ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][Math.round((((az % 360) + 360) % 360) / 45) % 8]!;

  // ---- sightlines to the two pole stars, from outside: a thin ray from the pin toward the star, labelled where it ends.
  // Globe: parallel to the Earth's axis (the star is effectively at infinity). Flat: to the star's own point on the dome.
  interface Ray {
    key: "polaris" | "sigma";
    starKey: string;
    text: string;
    detail: string;
    solid: Line;
    ghost: Line;
    pos: Float32Array;
    end: Vector3;
    on: boolean;
  }
  const RAY_LEN = 2.2;
  const STEEL = new Color(0x8db6dd);
  const CLAY = new Color(0xe39a68);
  const rayColour = new Color();
  const rays: Ray[] = [];
  let lastMorph = 0;
  const rayPin = { x: 0, y: 0, z: 0 };

  function setupRays(): void {
    for (const [key, starKey, text, detail] of [
      ["polaris", "polaris", "Toward Polaris", "The North Star"],
      ["sigma", "sigma-octantis", "Toward Sigma Octantis", "The faint South Star"],
    ] as const) {
      const pos = new Float32Array(6);
      const geo = new BufferGeometry();
      geo.setAttribute("position", new BufferAttribute(pos, 3));
      geo.boundingSphere = new Sphere(new Vector3(), 50);
      const mk = (opacity: number, depthTest: boolean): Line => {
        const m = new LineBasicMaterial({ color: 0xf3eee2, transparent: true, opacity, depthTest, depthWrite: false });
        const l = new Line(geo, m);
        l.frustumCulled = false;
        l.renderOrder = 45;
        l.visible = false;
        return l;
      };
      const solid = mk(0.9, true);
      const ghost = mk(0.28, false); // the part hidden behind the model, shown faintly
      scope.add(stage.layers.overlay, solid);
      scope.add(stage.layers.overlay, ghost);
      scope.onDispose(() => {
        geo.dispose();
        (solid.material as LineBasicMaterial).dispose();
        (ghost.material as LineBasicMaterial).dispose();
      });
      const ray: Ray = { key, starKey, text, detail, solid, ghost, pos, end: new Vector3(), on: false };
      rays.push(ray);
      ctx.labels.set({
        id: `ray-${key}`,
        text,
        detail,
        kind: "place",
        anchor(out: Vector3): boolean {
          if (!ray.on) return false;
          out.copy(ray.end);
          // on the globe, a label whose end of the ray is behind the model is not shown through it
          if (lastMorph < 0.5) {
            const c = stage.camera.position;
            const dx = out.x - c.x;
            const dy = out.y - c.y;
            const dz = out.z - c.z;
            const len2 = dx * dx + dy * dy + dz * dz;
            const t = Math.max(0, Math.min(1, -(c.x * dx + c.y * dy + c.z * dz) / len2));
            const px = c.x + dx * t;
            const py = c.y + dy * t;
            const pz = c.z + dz * t;
            if (px * px + py * py + pz * pz < 0.98 * 0.98) return false;
          }
          return true;
        },
      });
      scope.onDispose(() => ctx.labels.remove(`ray-${key}`));
    }
  }

  function updateRays(f: FrameInfo): void {
    if (!cat) return;
    const outside = f.mode === "outside" || f.mode === "transition";
    const p = f.state.place;
    const pinF = stage.surfacePoint?.(p.lat, p.lon, f.morph, rayPin) ?? rayPin;
    const m = f.morph;
    lastMorph = m;
    const gm = core.gmstDeg(f.epochMs);
    for (const r of rays) {
      r.on = outside && !!shown[r.key];
      r.solid.visible = r.ghost.visible = r.on;
      if (!r.on) continue;
      const n = cat.named.find((x) => x.key === r.starKey);
      if (!n) {
        r.on = false;
        r.solid.visible = r.ghost.visible = false;
        continue;
      }
      const ra = cat.ra[n.index]!;
      const dec = cat.dec[n.index]!;
      // globe: toward the point on the sky sphere that is overhead where the star is overhead
      const pr = core.precessFromJ2000(ra, dec, f.epochMs);
      const dG = core.globePoint(pr.decDeg, pr.raDeg - gm);
      // flat: the star's own point above the disc
      const w = core.flatStarPosition(ra, dec, f.epochMs, f.state.flat);
      const wx = stage.foldToObserver?.(w[0], p.lat, p.lon) ?? w[0]; // the ray is a view from the pin: the nearest east-west copy on the rectangle
      const gx = pinF.x + dG[0] * RAY_LEN;
      const gy = pinF.y + dG[1] * RAY_LEN;
      const gz = pinF.z + dG[2] * RAY_LEN;
      const ex = gx + (wx - gx) * m;
      const ey = gy + (w[1] - gy) * m;
      const ez = gz + (w[2] - gz) * m;
      r.pos[0] = pinF.x;
      r.pos[1] = pinF.y;
      r.pos[2] = pinF.z;
      r.pos[3] = ex;
      r.pos[4] = ey;
      r.pos[5] = ez;
      (r.solid.geometry.getAttribute("position") as BufferAttribute).needsUpdate = true;
      r.end.set(ex, ey, ez);
      rayColour.copy(STEEL).lerp(CLAY, m); // steel for the globe, clay for the flat model
      (r.solid.material as LineBasicMaterial).color.copy(rayColour);
      (r.ghost.material as LineBasicMaterial).color.copy(rayColour);
    }
  }

  return {
    sections,
    async enter() {
      cat = await core.loadStars(ctx.signal);
      sky = new StarSky(cat, stage.uniforms);
      scope.onDispose(() => sky?.dispose());
      for (const o of [sky.globeTrails, sky.globeHeads]) scope.add(stage.layers.skyGlobe, o);
      for (const o of [sky.flatTrails, sky.flatHeads]) scope.add(stage.layers.skyFlat, o);
      sky.setTrailAngle(0);
      applyCount();
      setupLabels();
      setupRays();
      // every star on screen here turns with the sky: the still decorative starfield is off in this demo
      stage.layers.earth.userData["noBackdrop"] = true;
      scope.onDispose(() => {
        for (const g of GROUPS) for (const k of g.keys) ctx.labels.remove(k);
      });
      // Start on a clear evening at the observer's place, looking south with the sky already turning.
      const s = state.get();
      const tz = s.place.timezone ?? "UTC";
      const base = startOfLocalDay(Date.now(), tz) + 21 * 3_600_000;
      state.set({ view: "observer", look: { azDeg: 180, altDeg: 20, fovDeg: s.look.fovDeg }, time: { epochMs: base, rateSecPerSec: 1800, playing: !s.reducedMotion } });
      precessAt = NaN;
    },
    update(f: FrameInfo) {
      if (!sky || !cat) return;
      const arc = arcRadiansForExposure(exposureSec);
      if (f.simDt > 0) grown = Math.min(2 * Math.PI, grown + f.simDt * SIDEREAL_RAD_PER_S);
      exposure = Math.min(grown, arc);
      // held against the stars, a star does not trail: the trails draw back into the stars over half a second, and grow back out
      // behind each star's current place when the Earth is the reference again (the trail is drawn back from where the star is now)
      const starRef = reference === "stars" && f.mode === "outside";
      const kT = starRef ? 0 : 1;
      if (f.state.reducedMotion) trailK = kT;
      else trailK = kT > trailK ? Math.min(kT, trailK + f.dt / 0.5) : Math.max(kT, trailK - f.dt / 0.5);
      const ease = trailK * trailK * (3 - 2 * trailK);
      sky.setTrailAngle(exposure * ease);
      sky.setTrailDetail(stage.fisheyeActive); // five cube faces a frame: draw the trails coarser while the fisheye is on
      if (Number.isNaN(precessAt) || Math.abs(f.epochMs - precessAt) > 20 * 86_400_000) {
        precessAt = f.epochMs;
        sky.setPrecession(core.precessionMatrix(f.epochMs));
      }
      const p = f.state.place;
      stage.observerFlatMatrix?.(p.lat, p.lon, flatM);
      updateRays(f);

      const now = performance.now();
      if (now - lastText < 250) return;
      lastText = now;
      const playing = f.state.time.playing;
      ctx.panel.update("run", { label: runLabel(playing) });
      ctx.panel.update("reference", { disabled: f.mode === "observer" });
      ctx.panel.update("turned", { value: (exposure / DEG).toFixed(1) });
      const lat = p.lat;
      const pole = Math.abs(lat);
      ctx.panel.update("pred-globe", { value: `pole ${pole.toFixed(1)}° up, due ${lat >= 0 ? "north" : "south"}` });
      ctx.panel.update("pred-flat", { value: flatCentres(f) });
      const pol = cat.named.find((n) => n.key === "polaris");
      const sig = cat.named.find((n) => n.key === "sigma-octantis");
      const line = (n: typeof pol): string => {
        if (!n) return "not in catalogue";
        const g = core.starAltAz(cat!.ra[n.index]!, cat!.dec[n.index]!, p, f.epochMs);
        const fl = core.flatStarView(cat!.ra[n.index]!, cat!.dec[n.index]!, p, f.epochMs, f.state.flat);
        const sg = (v: number): string => `${v < 0 ? "−" : ""}${Math.abs(v).toFixed(0)}°`;
        return `globe ${sg(g.altDeg)} · flat ${sg(fl.altDeg)}`;
      };
      ctx.panel.update("polaris", { value: line(pol) });
      ctx.panel.update("sigma", { value: line(sig) });
    },
    photoQuery() {
      return { facingAzDeg: state.get().look.azDeg };
    },
    exit() {},
    dispose() {},
  };
}

const demo: DemoModule = { meta, create };
export default demo;
