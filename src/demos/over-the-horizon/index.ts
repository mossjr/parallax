// Demo 5: Over the horizon (ARCHITECTURE 6.6). A target on calm water at a distance, seen by an observer at an eye height, on both models at once.
// This file is the module wiring: the controls, the readout card, the sail-away clock and the photos. The numbers all come from core/horizon.ts through model.ts,
// and the picture (scene.ts, Vikram) is fed the same HorizonView, so the card and the pictures cannot disagree.
import type { DemoContext, DemoInstance, DemoModule, FrameInfo, PanelSection } from "../../contracts/app";
import type { PhotoRecord } from "../../contracts/core";
import { DISTANCE_RANGE_KM, EYE_HEIGHT_RANGE_M, K_PRESETS, K_SLIDER_RANGE, RADIUS_RANGE_KM, REFRACTION_NOT_MODELLED, WAVE_RANGE_M, effectiveRadiusKm, EXAGGERATION_PRESETS, exaggerationLabel } from "../../core/horizon";
import { EXTENDED_LENS_MARKS } from "../../core/lens-tele";
import { focalMmFromHFov } from "../../core/lens";
import { formatDistance, formatNumber } from "../../core/units";
import { currentUnits } from "../../app/units";
import { el } from "../../ui/dom";
import { meta } from "./meta";
import {
  DEFAULT_CONTROLS, LENS_RANGE, SAIL_SPEED, SKYLINE_REFERENCE_ID, fromLog, horizonPhotos, kOf, paramsOf, photoPrediction, readoutRows, sailStep, shipMinutesPerSecond,
  toLog, viewOf, zoomToSee, type HorizonControls, type KChoice, type Sail, type ViewMode,
} from "./model";
import { HorizonScene } from "./scene";
import { objectPicker, photoCard, renderReadout } from "./ui";
import "./over-the-horizon.css";

const EYE_MARKS = [0.5, 2, 10, 100, 1000] as const;
const DIST_MARKS = [0.1, 1, 10, 20, 100, 200] as const;
const K_LABELS: Record<KChoice, string> = { none: "None", survey: "Surveyors", standard: "Standard", sealevel: "Sea level", strong: "Strong", custom: "Custom" };

const lensLabel = (deg: number): string => `like a ${formatNumber(focalMmFromHFov(deg), focalMmFromHFov(deg) >= 100 ? 0 : 1)} mm lens, ${formatNumber(deg, deg < 10 ? 2 : 1)}\u00b0 across`;

function create(ctx: DemoContext): DemoInstance {
  const { state, stage, panel, scope, audio } = ctx;
  let c: HorizonControls = { ...DEFAULT_CONTROLS };
  let sail: Sail = { playing: false, distanceKm: c.distanceKm, speed: SAIL_SPEED.default };
  let sailAccum = 0;
  const scene = new HorizonScene();
  const cardHost = el("div", { class: "ho-card", "aria-label": "What each model predicts" });
  const zoomNote = el("p", { class: "hint ho-zoom-note", "aria-live": "polite" });
  const photos = horizonPhotos(ctx.photos);

  const mode = (): ViewMode => (state.get().compare ? "both" : state.get().model);
  const unitsText = (km: number): string => formatDistance(km, currentUnits(), km < 10 ? 1 : 0);

  /** One function to push the controls out to the picture, the card and the panel, so they cannot drift apart. */
  function apply(opts: { fromSail?: boolean } = {}): void {
    const v = viewOf(c);
    scene.setInput({ view: v, objectId: c.objectId, lensHFovDeg: c.lensHFovDeg, exaggeration: c.exaggeration, showOtherCut: c.showOtherCut, mode: mode() });
    renderReadout(cardHost, readoutRows(c, currentUnits(), scene.panelWidthPx()), `Refraction: k = ${formatNumber(v.params.k, 3)} (effective radius ${formatDistance(v.effectiveRadiusKm, currentUnits(), 0)}) on the Globe model; not applied to the Flat view (the flat model states straight light). ${REFRACTION_NOT_MODELLED}`);
    panel.update("ho-eye-val", { value: `${formatNumber(v.params.eyeHeightM, v.params.eyeHeightM < 10 ? 2 : 1)} m` });
    panel.update("ho-dist-val", { value: unitsText(v.params.distanceKm) });
    panel.update("ho-k-val", { value: `k = ${formatNumber(v.params.k, 3)}; effective radius ${formatDistance(effectiveRadiusKm(v.params.k, v.params.radiusKm), currentUnits(), 0)}` });
    panel.update("ho-sail-eq", { value: `${formatNumber(shipMinutesPerSecond(sail.speed), 1)} min per second` });
    if (opts.fromSail) panel.update("ho-distance", { value: toLog(c.distanceKm) });
    photosCard.refresh();
  }

  function setDistance(km: number, stopSail = true): void {
    c = { ...c, distanceKm: Math.min(DISTANCE_RANGE_KM.max, Math.max(DISTANCE_RANGE_KM.min, km)) };
    sail = { ...sail, distanceKm: c.distanceKm, ...(stopSail ? { playing: false } : {}) };
    if (stopSail) panel.update("ho-sail", { label: "Sail away" });
  }

  const picker = objectPicker({
    current: () => c.objectId,
    onPick: (id) => {
      audio.sfx("select");
      c = { ...c, objectId: id };
      picker.set(id);
      photosCard.setObject(id);
      apply();
    },
  });

  const photosCard = photoCard(
    photos,
    (p) => photoPrediction(p, c, currentUnits()),
    (p: PhotoRecord) => {
      if (p.horizon?.distanceKm === undefined) return;
      audio.sfx("select");
      // stated values only: the distance, the eye height if the page gives one, and the object the photo shows (the Chicago skyline photos have none, so the reference building)
      c = { ...c, ...(p.horizon.eyeHeightM !== undefined ? { eyeHeightM: p.horizon.eyeHeightM } : {}), objectId: p.objectId ?? (p.horizon.targetHeightM === undefined ? SKYLINE_REFERENCE_ID : c.objectId) };
      setDistance(p.horizon.distanceKm);
      picker.set(c.objectId);
      photosCard.setObject(c.objectId, p.id);
      panel.update("ho-distance", { value: toLog(c.distanceKm) });
      panel.update("ho-eye", { value: toLog(c.eyeHeightM) });
      apply();
    },
    c.objectId,
  );

  function startStopSail(): void {
    if (sail.playing) {
      sail = { ...sail, playing: false };
      panel.update("ho-sail", { label: "Resume sailing" });
      return;
    }
    if (state.get().reducedMotion) {
      // no animation with reduced motion: jump to the far end in one step, so the person can still compare the two ends
      setDistance(DISTANCE_RANGE_KM.max);
      apply({ fromSail: true });
      return;
    }
    if (c.distanceKm >= DISTANCE_RANGE_KM.max - 1e-9) setDistance(DISTANCE_RANGE_KM.default);
    sail = { ...sail, playing: true, distanceKm: c.distanceKm };
    audio.sfx("flyStart");
    panel.update("ho-sail", { label: "Pause" });
    apply({ fromSail: true });
  }

  const sections = (): PanelSection[] => {
    const u = currentUnits();
    return [
      {
        id: "ho-target",
        title: "Target",
        icon: "eye",
        defaultOpen: true,
        controls: [{ type: "custom", id: "ho-picker", label: "Target", mount(host) { host.append(picker.root); return { dispose() {} }; } }],
      },
      {
        id: "ho-view",
        title: "Eye, distance and lens",
        icon: "sliders",
        defaultOpen: true,
        controls: [
          {
            type: "slider", id: "ho-eye", label: "Eye height",
            hint: "How high your eyes are above the water. A mast head is about 10 m.",
            min: toLog(EYE_HEIGHT_RANGE_M.min), max: toLog(EYE_HEIGHT_RANGE_M.max), step: 0.001, value: toLog(c.eyeHeightM),
            marks: EYE_MARKS.map((m) => ({ value: toLog(m), label: m >= 1000 ? "1 km" : `${m} m`, emphasis: m === EYE_HEIGHT_RANGE_M.default })),
            snapWithin: 0.02,
            format: (v) => `${formatNumber(fromLog(v, EYE_MARKS), 3)} m`,
            shortFormat: (v) => `${formatNumber(fromLog(v, EYE_MARKS), 3)} m`,
            onChange: (v) => { c = { ...c, eyeHeightM: fromLog(v, EYE_MARKS) }; apply(); },
          },
          {
            type: "slider", id: "ho-distance", label: "Distance along the water",
            hint: "Measured along the water, as a map or GPS gives it. Some calculators measure along the line of sight instead.",
            min: toLog(DISTANCE_RANGE_KM.min), max: toLog(DISTANCE_RANGE_KM.max), step: 0.001, value: toLog(c.distanceKm),
            marks: DIST_MARKS.map((m) => ({ value: toLog(m), label: formatDistance(m, u, 0).replace(/\s/g, "\u00a0"), emphasis: m === DISTANCE_RANGE_KM.default })),
            snapWithin: 0.02,
            format: (v) => formatDistance(fromLog(v, DIST_MARKS), u, fromLog(v, DIST_MARKS) < 10 ? 1 : 0),
            shortFormat: (v) => formatDistance(fromLog(v, DIST_MARKS), u, fromLog(v, DIST_MARKS) < 10 ? 1 : 0),
            onChange: (v) => {
              const km = fromLog(v, DIST_MARKS);
              if (Math.abs(km - c.distanceKm) < 1e-9) return;
              if (sail.playing) return; // the sail drives this slider while it runs; a drag by the person is handled as a pause
              setDistance(km);
              apply();
            },
          },
          {
            type: "slider", id: "ho-lens", label: "Lens",
            hint: "Both panels use the same lens. 3,000 mm is a current superzoom camera.",
            min: LENS_RANGE.min, max: LENS_RANGE.max, step: 0.01, value: c.lensHFovDeg,
            marksEvenly: true, snapWithin: 0.2,
            marks: EXTENDED_LENS_MARKS.map((m) => ({ value: m.hFovDeg, label: m.focalMm === null ? "Fish" : m.focalMm >= 1000 ? `${m.focalMm / 1000}k` : String(m.focalMm), detail: `${m.label} \u00b7 ${formatNumber(m.hFovDeg, m.hFovDeg < 10 ? 2 : 1)}\u00b0`, emphasis: m.key === "tele400" })),
            format: (v) => lensLabel(v),
            shortFormat: (v) => `${formatNumber(v, v < 10 ? 2 : 0)}\u00b0`,
            onChange: (v) => { c = { ...c, lensHFovDeg: v }; zoomNote.textContent = ""; apply(); },
          },
          {
            type: "button", id: "ho-zoom", label: "Zoom to see it", variant: "secondary", icon: "eye",
            hint: "Picks the widest lens at which the hidden part is at least 5% of the frame height.",
            onClick: () => {
              audio.sfx("tick");
              const z = zoomToSee(c, Math.max(1, window.innerWidth / Math.max(1, window.innerHeight)));
              if ("none" in z) { zoomNote.textContent = z.reason; return; }
              c = { ...c, lensHFovDeg: z.hFovDeg };
              panel.update("ho-lens", { value: z.hFovDeg });
              zoomNote.textContent = `Lens set to ${z.label}.`;
              apply();
            },
          },
          { type: "custom", id: "ho-zoom-note", label: "Zoom result", mount(host) { host.append(zoomNote); return { dispose() {} }; } },
        ],
      },
      {
        id: "ho-card",
        title: "What each model predicts",
        icon: "globe",
        defaultOpen: true,
        controls: [{ type: "custom", id: "ho-card-host", label: "Comparison", mount(host) { host.append(cardHost); return { dispose() {} }; } }],
      },
      {
        id: "ho-sailing",
        title: "Sail away",
        icon: "plane",
        defaultOpen: true,
        controls: [
          { type: "button", id: "ho-sail", label: "Sail away", variant: "primary", icon: "play", onClick: startStopSail },
          {
            type: "slider", id: "ho-speed", label: "Speed", hint: "Kilometres of distance per second of the demo.",
            min: toLog(SAIL_SPEED.min), max: toLog(SAIL_SPEED.max), step: 0.001, value: toLog(sail.speed),
            marks: [{ value: toLog(0.1), label: "0.1" }, { value: toLog(1), label: "1", emphasis: true }, { value: toLog(10), label: "10" }],
            snapWithin: 0.02,
            format: (v) => `${formatDistance(fromLog(v, [0.1, 1, 10]), u, 2)} per second`,
            shortFormat: (v) => `${formatDistance(fromLog(v, [0.1, 1, 10]), u, 2)}/s`,
            onChange: (v) => { sail = { ...sail, speed: fromLog(v, [0.1, 1, 10]) }; apply(); },
          },
          { type: "readout", id: "ho-sail-eq", label: "A 20 km/h ship takes", value: "" },
          { type: "button", id: "ho-replay", label: "Back to the start", variant: "ghost", onClick: () => { audio.sfx("tick"); setDistance(DISTANCE_RANGE_KM.default); apply({ fromSail: true }); } },
        ],
      },
      {
        id: "ho-air",
        title: "Air and water",
        icon: "sparkle",
        collapsible: true,
        defaultOpen: false,
        controls: [
          {
            type: "segmented", id: "ho-k", label: "Refraction",
            hint: "How much the air bends light along the water. The Globe model's rays curve with k; the Flat model uses straight light.",
            value: c.kChoice,
            options: (["none", "survey", "standard", "sealevel", "strong", "custom"] as const).map((k) => ({ value: k, label: K_LABELS[k] })),
            onChange: (v) => {
              audio.sfx("toggle");
              c = { ...c, kChoice: (K_PRESETS.some((p) => p.id === v) ? v : "custom") as KChoice };
              panel.update("ho-k-custom", { hidden: c.kChoice !== "custom" });
              apply();
            },
          },
          { type: "readout", id: "ho-k-val", label: "Coefficient", value: "", hint: K_PRESETS.map((p) => p.label).join("; ") + ". Strong is the radio 4/3-Earth value, shown here as our own illustration for light." },
          {
            type: "slider", id: "ho-k-custom", label: "Custom k", min: K_SLIDER_RANGE.min, max: K_SLIDER_RANGE.max, step: 0.001, value: c.customK,
            format: (v) => `k = ${formatNumber(v, 3)}`, shortFormat: (v) => formatNumber(v, 3),
            onChange: (v) => { c = { ...c, customK: v, kChoice: "custom" }; apply(); },
          },
          {
            type: "slider", id: "ho-waves", label: "Wave height", hint: "Crest height above the mean water level; it affects the Globe view only (a plane hides nothing when raised).",
            min: WAVE_RANGE_M.min, max: WAVE_RANGE_M.max, step: 0.05, value: c.waveHeightM,
            format: (v) => `${formatNumber(v, 2)} m`, shortFormat: (v) => `${formatNumber(v, 1)} m`,
            onChange: (v) => { c = { ...c, waveHeightM: v }; apply(); },
          },
        ],
      },
      {
        id: "ho-strip",
        title: "Side profile",
        icon: "orbit",
        collapsible: true,
        defaultOpen: false,
        controls: [
          {
            type: "segmented", id: "ho-exag", label: "Vertical scale",
            hint: "At true scale the curve is tiny. Raising the scale stretches heights, not distances, and the strip says so.",
            value: String(c.exaggeration),
            options: [...EXAGGERATION_PRESETS.map((n) => ({ value: String(n), label: n === 1 ? "True" : `\u00d7${n.toLocaleString("en-US")}` })), { value: "fit", label: "Fit" }],
            onChange: (v) => { audio.sfx("toggle"); c = { ...c, exaggeration: v === "fit" ? "fit" : Number(v) }; apply(); },
          },
          { type: "note", id: "ho-exag-note", label: "Scale", text: exaggerationLabel(1) + ". Whenever it is not true scale, the strip says so in its corner." },
          { type: "toggle", id: "ho-cut", label: "Mark the other model's cut-off", hint: "A thin dashed line in each panel where the other model would cut the target.", value: c.showOtherCut, onChange: (v) => { c = { ...c, showOtherCut: v }; apply(); } },
        ],
      },
      {
        id: "ho-params",
        title: "Model parameters",
        icon: "settings",
        collapsible: true,
        defaultOpen: false,
        controls: [
          {
            type: "slider", id: "ho-radius", label: "Earth radius (Globe model)",
            hint: `Default ${formatDistance(DEFAULT_CONTROLS.radiusKm, u, 4)}, the IUGG mean radius. Change it to test another size.`,
            min: RADIUS_RANGE_KM.min, max: RADIUS_RANGE_KM.max, step: 1, value: c.radiusKm,
            marks: [{ value: DEFAULT_CONTROLS.radiusKm, label: "6,371", emphasis: true }], snapWithin: 40,
            format: (v) => formatDistance(Math.abs(v - DEFAULT_CONTROLS.radiusKm) < 40 ? DEFAULT_CONTROLS.radiusKm : v, u, Math.abs(v - DEFAULT_CONTROLS.radiusKm) < 40 ? 4 : 0),
            shortFormat: (v) => formatDistance(Math.abs(v - DEFAULT_CONTROLS.radiusKm) < 40 ? DEFAULT_CONTROLS.radiusKm : v, u, 0),
            onChange: (v) => { c = { ...c, radiusKm: Math.abs(v - DEFAULT_CONTROLS.radiusKm) < 40 ? DEFAULT_CONTROLS.radiusKm : v }; apply(); },
          },
          { type: "button", id: "ho-reset", label: "Reset every control", variant: "ghost", onClick: resetAll },
        ],
      },
      {
        id: "ho-photos",
        title: "What cameras record",
        icon: "image",
        collapsible: true,
        defaultOpen: true,
        controls: [{ type: "custom", id: "ho-photo-card", label: "What cameras record", mount(host) { photosCard.mount(host); return { dispose() {} }; } }],
      },
    ];
  };

  function resetAll(): void {
    audio.sfx("tick");
    c = { ...DEFAULT_CONTROLS };
    sail = { playing: false, distanceKm: c.distanceKm, speed: SAIL_SPEED.default };
    picker.set(c.objectId);
    panel.update("ho-eye", { value: toLog(c.eyeHeightM) });
    panel.update("ho-distance", { value: toLog(c.distanceKm) });
    panel.update("ho-lens", { value: c.lensHFovDeg });
    panel.update("ho-speed", { value: toLog(sail.speed) });
    panel.update("ho-sail", { label: "Sail away" });
    panel.update("ho-k", { value: c.kChoice });
    panel.update("ho-k-custom", { value: c.customK, hidden: true });
    panel.update("ho-waves", { value: c.waveHeightM });
    panel.update("ho-exag", { value: String(c.exaggeration) });
    panel.update("ho-cut", { value: c.showOtherCut });
    panel.update("ho-radius", { value: c.radiusKm });
    zoomNote.textContent = "";
    apply();
  }

  function frameUpdate(f: FrameInfo): void {
    if (sail.playing) {
      const r = sailStep(sail, f.dt);
      sail = r.sail;
      c = { ...c, distanceKm: sail.distanceKm };
      // the picture moves every frame (cheap: one matrix per panel); the card and the sliders are repainted about ten times a second
      scene.setInput({ view: viewOf(c), objectId: c.objectId, lensHFovDeg: c.lensHFovDeg, exaggeration: c.exaggeration, showOtherCut: c.showOtherCut, mode: mode() });
      sailAccum += f.dt;
      if (sailAccum > 0.1 || r.arrived) {
        sailAccum = 0;
        apply({ fromSail: true });
      }
      if (r.arrived) {
        audio.sfx("flyEnd");
        panel.update("ho-sail", { label: "Sail again" });
      }
    }
    scene.update(f);
  }

  const debug = {
    get controls() { return c; },
    get view() { return viewOf(c); },
    get params() { return paramsOf(c); },
    get k() { return kOf(c); },
    get sail() { return sail; },
    get scene() { return scene; },
    rows: () => readoutRows(c, currentUnits(), scene.panelWidthPx()),
    set: (patch: Partial<HorizonControls>) => { c = { ...c, ...patch }; if (patch.distanceKm !== undefined) setDistance(patch.distanceKm); picker.set(c.objectId); apply({ fromSail: true }); },
    sailTo: (km: number) => { setDistance(km); apply({ fromSail: true }); },
    startStopSail,
  };

  return {
    sections,
    async enter() {
      const w = window as unknown as { __parallax?: Record<string, unknown> };
      w.__parallax ??= {};
      w.__parallax["over-the-horizon"] = debug;
      scope.onDispose(() => { if (w.__parallax) delete w.__parallax["over-the-horizon"]; });
      stage.setPinVisible?.(false);
      const before = state.get();
      scope.onDispose(() => {
        stage.setPinVisible?.(true);
        state.set({ compare: before.compare ?? false, view: before.view, placeMotion: before.placeMotion ?? "fly" });
      });
      state.set({ compare: true, view: "outside", pickMode: false });
      scene.attach({ stage, overlayRoot: ctx.overlayRoot, scope });
      scope.onDispose(() => scene.dispose());
      scope.onDispose(
        state.subscribe((n, p) => {
          if (n.model !== p.model || n.compare !== p.compare) apply();
          if (n.view !== "outside") state.set({ view: "outside" });
        }),
      );
      apply({ fromSail: true });
    },
    update: frameUpdate,
    exit() {
      sail = { ...sail, playing: false };
    },
    dispose() {
      stage.setPinVisible?.(true);
    },
  };
}

const demo: DemoModule = { meta, create };
export default demo;
