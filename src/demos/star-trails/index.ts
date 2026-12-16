import type { DemoContext, DemoInstance, DemoModule, FrameInfo, PanelSection } from "../../contracts/app";
import type { StarCatalogue } from "../../contracts/core";
import { Matrix4, Vector3 } from "three";
import { startOfLocalDay } from "../../core";
import { StarSky } from "../../engine/starfield";
import { observerFromFlatSky } from "../../engine/observer";
import { meta } from "./meta";

const SIDEREAL_RAD_PER_S = (2 * Math.PI) / 86164.0905;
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
  let exposure = 0; // radians the sky has turned since the shutter opened
  let complexity = 0.54;
  let precessAt = NaN;
  let lastText = 0;
  let labelsVisible = true;
  const flatM = new Matrix4();

  const runLabel = (playing: boolean): string => (playing ? "Stop" : "Start");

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
            icon: s.time.playing ? "pause" : "play",
            onClick: () => {
              const t = state.get().time;
              ctx.audio.sfx("toggle");
              state.set({ time: { ...t, playing: !t.playing } });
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
            id: "clear",
            label: "Clear trails",
            variant: "secondary",
            onClick: () => {
              exposure = 0;
              ctx.audio.sfx("back");
            },
          },
          { type: "readout", id: "exposure", label: "Exposure", value: "0 min", tone: "observed" },
          { type: "readout", id: "turned", label: "Sky has turned", value: "0", unit: "°" },
          {
            type: "toggle",
            id: "labels",
            label: "Label Polaris and Sigma Octantis",
            hint: "Polaris is the north star. Sigma Octantis is the faint star nearest the south celestial pole.",
            value: labelsVisible,
            onChange: (v) => {
              labelsVisible = v;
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
          { type: "readout", id: "polaris", label: "Polaris from here", value: "…" },
          { type: "readout", id: "sigma", label: "Sigma Octantis from here", value: "…" },
        ],
      },
    ];
  };

  const applyCount = (): void => {
    if (!cat || !sky) return;
    sky.setCount(core.countBrighterThan(cat, core.magnitudeLimitFor(complexity)));
    ctx.panel.update("complexity", { value: complexity });
  };

  const labelOn = (): boolean => labelsVisible;

  function setupLabels(): void {
    if (!cat) return;
    for (const key of ["polaris", "sigma-octantis"]) {
      const n = cat.named.find((x) => x.key === key);
      if (!n) continue;
      const ra = cat.ra[n.index]!;
      const dec = cat.dec[n.index]!;
      ctx.labels.set({
        id: key,
        text: n.name,
        detail: n.role,
        kind: key === "polaris" ? "pole" : "star",
        anchor(out: Vector3, f: FrameInfo): boolean {
          if (f.mode !== "observer" || !labelOn()) return false;
          const p = f.state.place;
          if (f.morph < 0.5) {
            const a = core.starAltAz(ra, dec, p, f.epochMs);
            if (a.altDeg < 1) return false;
            const alt = a.altDeg * DEG;
            const az = a.azDeg * DEG;
            out.set(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)).multiplyScalar(OBS_R * 0.98);
            return true;
          }
          const w = core.flatStarPosition(ra, dec, f.epochMs, f.state.flat);
          out.set(w[0], w[1], w[2]).applyMatrix4(flatM);
          return out.y > 0.0004;
        },
      });
    }
  }

  const aboveHorizon = (alt: number): string => (alt >= 0 ? `altitude ${alt.toFixed(1)}°` : `below the horizon (${alt.toFixed(1)}°)`);
  const azName = (az: number): string => ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][Math.round((((az % 360) + 360) % 360) / 45) % 8]!;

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
      scope.onDispose(() => {
        ctx.labels.remove("polaris");
        ctx.labels.remove("sigma-octantis");
      });
      // Start on a clear evening at the observer's place, looking south with the sky already turning.
      const s = state.get();
      const tz = s.place.timezone ?? "UTC";
      const base = startOfLocalDay(Date.now(), tz) + 21 * 3_600_000;
      state.set({ view: "observer", look: { azDeg: 180, altDeg: 28, fovDeg: 75 }, time: { epochMs: base, rateSecPerSec: 1800, playing: true } });
      precessAt = NaN;
    },
    update(f: FrameInfo) {
      if (!sky || !cat) return;
      if (f.simDt > 0) exposure = Math.min(2 * Math.PI, exposure + f.simDt * SIDEREAL_RAD_PER_S);
      sky.setTrailAngle(exposure);
      if (Number.isNaN(precessAt) || Math.abs(f.epochMs - precessAt) > 20 * 86_400_000) {
        precessAt = f.epochMs;
        sky.setPrecession(core.precessionMatrix(f.epochMs));
      }
      const p = f.state.place;
      observerFromFlatSky(p.lat, p.lon, 0, flatM);

      const now = performance.now();
      if (now - lastText < 250) return;
      lastText = now;
      const playing = f.state.time.playing;
      ctx.panel.update("run", { label: runLabel(playing) });
      ctx.panel.update("exposure", { value: fmtDuration(exposure / SIDEREAL_RAD_PER_S) });
      ctx.panel.update("turned", { value: (exposure / DEG).toFixed(1) });
      const lat = p.lat;
      const pole = Math.abs(lat);
      ctx.panel.update("pred-globe", { value: `pole ${pole.toFixed(1)}° up, due ${lat >= 0 ? "north" : "south"}` });
      const axis = core.flatAxisView(p, f.state.flat);
      ctx.panel.update("pred-flat", { value: `centre ${axis.altDeg.toFixed(1)}° up, ${azName(axis.azDeg)}` });
      const pol = cat.named.find((n) => n.key === "polaris");
      const sig = cat.named.find((n) => n.key === "sigma-octantis");
      const line = (n: typeof pol): string => {
        if (!n) return "not in catalogue";
        const g = core.starAltAz(cat!.ra[n.index]!, cat!.dec[n.index]!, p, f.epochMs);
        const fl = core.flatStarView(cat!.ra[n.index]!, cat!.dec[n.index]!, p, f.epochMs, f.state.flat);
        return `globe: ${aboveHorizon(g.altDeg)} · flat: ${aboveHorizon(fl.altDeg)}`;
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
