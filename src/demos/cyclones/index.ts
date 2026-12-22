// Demo 8: Spinning air (ARCHITECTURE 6.12; D74 to D87). An outside view of the ground with a thin layer of air on it. Two ways to play: Snow globe (spin the ground by hand about any axis and watch the
// air lag and swirl) and Spin at Earth's rate (the ground turns eastward, you drop low-pressure centres and watch which way the inflow turns). Reference: Space or Earth (one sim, two cameras).
// The flat model runs the same physics on a disc: Stationary (stated) by default, Spinning as a labelled what-if; bi-polar and Pac-Man say "This model doesn't say".
// This file is the module wiring. The integrator, the storm presets and the figures are core (air.ts, cyclone*.ts); the sim (sim.ts), the ground's own turning (ground.ts), the drawing (layer.ts,
// scene.ts), the panel text and the gallery (gallery.ts) are the module's. Nothing here argues: it shows the effect, says what is observed, and says plainly where a model doesn't say.
import * as THREE from "three";
import type { Control, DemoContext, DemoInstance, DemoModule, FrameInfo, PanelSection } from "../../contracts/app";
import { discSection, flatMapSelectorSection } from "../../app/shared";
import { discCentrifugal } from "../../core/air";
import { AIR_SIM } from "../../core/air-presets";
import { OMEGA_RAD_S, TC_MIN_LATITUDE_DEG, canFormAt, coriolisF, cycloneSpin, inertialPeriodHours, type SpinSense } from "../../core/cyclone";
import { STORMS, stormSeed, stormSpin, type StormPreset } from "../../core/cyclone-storms";
import { flatSupport } from "../../core/flat-model-support";
import { parseFlatModel } from "../../core/flat-models";
import { DEG } from "../../core/geo";
import table from "../../../tests/fixtures/air-spin-table.json";
import { el } from "../../ui/dom";
import { icon } from "../../ui/icons";
import { cyclonesGallery } from "./gallery";
import { turnAboutCentre, turnBetween } from "./ground";
import { AIR_TIERS, AirLayer } from "./layer";
import { OutwardArrows, SeedRings, SpaceBackdrop } from "./scene";
import { AirSim, MAX_SEEDS, STRENGTH, type SimMode, type SimSeed, type SimSurface, type StrengthName } from "./sim";
import { meta } from "./meta";
import "./cyclones.css";

const SAMPLE_DT = 0.12;
const AIR_R = 1.006;
const DISC_LIFT = 0.04;
/** The disc draws the same parcels over a smaller picture (the storm is about 0.06 across, not 0.1), so the air is dimmer or the low saturates to a white patch. */
const DISC_AIR_ALPHA = 0.3;
const MEASURE_EVERY_S = 0.25;
const PUSH_RATE = 1.4; // rad/s, one push

type Reference = "space" | "earth";

const SUP: Record<number, string> = { 0: "\u2070", 1: "\u00b9", 2: "\u00b2", 3: "\u00b3", 4: "\u2074", 5: "\u2075", 6: "\u2076", 7: "\u2077", 8: "\u2078", 9: "\u2079" };
/** 6.4e-5 as "6.4 \u00d7 10\u207b\u2075". */
export function sci(x: number, digits = 1): string {
  if (x === 0) return "0";
  const [m, e] = x.toExponential(digits).split("e") as [string, string];
  const n = Number(e);
  return `${m} \u00d7 10${n < 0 ? "\u207b" : ""}${String(Math.abs(n)).split("").map((d) => SUP[Number(d)]).join("")}`;
}
const senseWord = (s: SpinSense): string => (s === "counter-clockwise" ? "Counter-clockwise" : s === "clockwise" ? "Clockwise" : "No turning");
const signOf = (s: SpinSense): number => (s === "counter-clockwise" ? 1 : s === "clockwise" ? -1 : 0);
const latText = (lat: number, lon: number): string => `${Math.abs(lat).toFixed(1)}\u00b0 ${lat >= 0 ? "N" : "S"}, ${Math.abs(lon).toFixed(1)}\u00b0 ${lon >= 0 ? "E" : "W"}`;

interface SpinTableRow { id: string; discStationary: { sense: SpinSense; meanL: number }; discSpinning: { sense: SpinSense; meanL: number }; globe: { sense: SpinSense; meanL: number } }
const SPIN_TABLE = (table as unknown as { rows: SpinTableRow[] }).rows;

function create(ctx: DemoContext): DemoInstance {
  const { state, stage, panel, scope, labels, overlayRoot } = ctx;
  const tierName = state.get().quality;
  const tier = AIR_TIERS[tierName] ?? AIR_TIERS.balanced;
  const sim = new AirSim(tier.parcels, 20241221);
  const layer = new AirLayer(tier);
  layer.setPixelRatio(typeof devicePixelRatio === "number" ? devicePixelRatio : 1);
  const rings = new SeedRings(MAX_SEEDS);
  const backdrop = new SpaceBackdrop();
  const arrows = new OutwardArrows();

  let mode: SimMode = "reality"; // Snow globe is switched off (Kyle 2026-12-22); the code stays for a later return
  let reference: Reference = "space";
  let paused = false;
  let showPush = false;
  let showBand = true;
  let selectedId: number | null = null;
  let preset: StormPreset | null = null;
  let sampleAcc = 0;
  let measureAcc = 0;
  let readoutAcc = 1;
  let surface: SimSurface | null = "globe";
  let lastKey = "";
  let hasGrabbed = false;
  let placeBefore: ReturnType<typeof state.get>["place"] | null = null;
  if (import.meta.env?.DEV) (window as unknown as Record<string, unknown>)["__cyclones"] = { sim, rings, layer };

  // ---- what the chosen model gives (the module draws air on the globe and on the monopole disc and the plane; the other maps say nothing)
  const availability = (): { surface: SimSurface | null; plane: boolean; flatId: ReturnType<typeof parseFlatModel> } => {
    const s = state.get();
    const flatId = parseFlatModel(s.flat.model);
    if (s.model === "globe") return { surface: "globe", plane: false, flatId };
    if (flatId === "monopole") return { surface: "disc", plane: false, flatId };
    if (flatId === "plane") return { surface: "disc", plane: true, flatId };
    return { surface: null, plane: false, flatId };
  };
  const onDisc = (): boolean => surface === "disc";
  const flatSays = (body: "cyclone-cause" | "air-stationary" | "air-spinning"): boolean => flatSupport(availability().flatId, body).status !== "not-stated";

  // ---- the scene
  scope.add(stage.layers.earth, layer.group);
  scope.add(stage.layers.earth, rings.group);
  scope.add(stage.layers.earth, arrows.group);
  scope.add(stage.layers.overlay, backdrop.group);
  scope.add(stage.layers.earth, backdrop.axis);
  layer.group.renderOrder = 6;

  // ---- text on the stage
  const hint = el("p", { class: "sa-hint hud-hint", role: "status" });
  const legendText = el("span", {});
  const legendNote = el("span", { class: "sa-legend-2", text: "Storms are drawn about 4 times larger than real ones so they can be seen." });
  const legend = el("div", { class: "sa-legend", role: "note" }, legendText, legendNote);
  overlayRoot.append(hint, legend);
  scope.onDispose(() => { hint.remove(); legend.remove(); });

  const setStageText = (): void => {
    const ground = onDisc() ? "disc" : "globe";
    legendText.textContent = "Streaks are air moving over the ground. Longer and brighter means faster.";
    legendNote.hidden = mode === "snow";
    hint.textContent = mode === "snow" ? `Drag or flick to spin${onDisc() ? " (left or right)" : ""} \u00b7 Right-drag to look around \u00b7 Scroll to zoom` : `Click to drop a storm \u00b7 Drag to look around \u00b7 Scroll to zoom`;
    void ground;
  };

  // ---- the sim and the drawing, together
  const space = (): boolean => reference === "space" && !(onDisc() && mode === "reality" && !sim.cfg.discSpinning);
  const applyReference = (): void => {
    stage.setSpaceFrame?.(space() ? (out) => out.copy(sim.ground.Q) : null);
  };
  const rebuild = (): void => {
    const a = availability();
    surface = a.surface;
    sim.planeFlag = a.plane;
    sim.cfg.mode = mode;
    selectedId = null;
    if (surface) {
      sim.reset(surface, { plane: a.plane });
      layer.resetQ(sim.ground.Q);
      sim.onSpawn((i) => {
        const o = 3 * i, p = sim.air.p;
        if (surface === "globe") layer.respawn(i, p[o]! * AIR_R, p[o + 1]! * AIR_R, p[o + 2]! * AIR_R);
        else { const s = stage.discScale ?? 1; layer.respawn(i, p[o]! * s, DISC_LIFT, p[o + 2]! * s); }
      });
      for (let i = 0; i < sim.n; i++) {
        const o = 3 * i, p = sim.air.p;
        if (surface === "globe") layer.respawn(i, p[o]! * AIR_R, p[o + 1]! * AIR_R, p[o + 2]! * AIR_R);
        else { const s = stage.discScale ?? 1; layer.respawn(i, p[o]! * s, DISC_LIFT, p[o + 2]! * s); }
      }
    }
    applyReference();
    setStageText();
    availabilityUi();
  };

  // ---- seeds
  const addSeedAt = (lat: number, lon: number, p: StormPreset | null): SimSeed | null => {
    if (!surface) return null;
    if (sim.seeds.length >= MAX_SEEDS) {
      if (p) sim.removeSeed(sim.seeds[0]!.id); // a preset replaces the oldest when four are down
      else return null;
    }
    const s = sim.addSeed(lat, lon, availability().plane, p);
    if (s) { selectedId = s.id; audioTick(); }
    return s;
  };
  const audioTick = (): void => ctx.audio.sfx("tick");
  const selected = (): SimSeed | null => sim.seeds.find((s) => s.id === selectedId) ?? sim.seeds[sim.seeds.length - 1] ?? null;

  // ---- the drag handler: Snow globe grabs the ground; Simulate reality leaves the drag to the camera and takes the click for a seed
  const hitA = { x: 0, y: 0, z: 0 }, hitB = { x: 0, y: 0, z: 0 };
  const va = new THREE.Vector3(), vb = new THREE.Vector3();
  let held = false;
  const grabbing = (): boolean => mode === "snow" && surface !== null && state.get().view === "outside";
  const handler = {
    down(x: number, y: number): boolean {
      if (!grabbing() || !stage.rayToSurface?.(x, y, hitA)) return false;
      held = true;
      sim.ground.grab();
      hasGrabbed = true;
      return true;
    },
    move(x: number, y: number): void {
      if (!held) return;
      const prev = hitA;
      if (!stage.rayToSurface?.(x, y, hitB)) return;
      if (surface === "globe") sim.ground.follow(turnBetween(va.set(prev.x, prev.y, prev.z), vb.set(hitB.x, hitB.y, hitB.z)));
      else sim.ground.follow(turnAboutCentre(prev.x, prev.z, hitB.x, hitB.z));
      hitA.x = hitB.x; hitA.y = hitB.y; hitA.z = hitB.z;
    },
    up(): void {
      if (!held) return;
      held = false;
      sim.ground.release();
    },
    click(x: number, y: number): boolean {
      if (mode !== "reality" || !surface) return false;
      const p = stage.pick(x, y);
      if (p) addSeedAt(p.lat, p.lon, null);
      refreshPanel(true);
      return true;
    },
    key(k: string): boolean {
      if (mode !== "snow" || !surface) return false;
      return push(k === "ArrowLeft" ? "left" : k === "ArrowRight" ? "right" : k === "ArrowUp" ? "up" : k === "ArrowDown" ? "down" : "");
    },
  };
  const push = (dir: "left" | "right" | "up" | "down" | ""): boolean => {
    if (!dir || !surface) return false;
    const cam = stage.camera;
    const m = cam.matrixWorld.elements;
    const right = new THREE.Vector3(m[0]!, m[1]!, m[2]!), up = new THREE.Vector3(m[4]!, m[5]!, m[6]!);
    // the surface's front moves left or right about the camera's up axis, up or down about its right axis (a rotation about +Y by +theta sends +Z toward +X)
    let axis = dir === "right" ? up : dir === "left" ? up.clone().negate() : dir === "up" ? right.clone().negate() : right;
    if (surface === "disc") {
      if (dir === "up" || dir === "down") return true;
      axis = new THREE.Vector3(0, dir === "right" ? 1 : -1, 0);
      // the disc is seen from above: right of the screen is the way +Z goes toward +X only if the camera looks down; the sign follows the drag, which is what the person expects
    }
    sim.ground.push(axis.applyQuaternion(sim.ground.Q).multiplyScalar(PUSH_RATE));
    audioTick();
    return true;
  };
  stage.setDragHandler?.(handler);
  scope.onDispose(() => stage.setDragHandler?.(null));
  scope.onDispose(() => stage.setSpaceFrame?.(null));

  // ---- the panel
  const textHost = (cls: string): { root: HTMLElement; set(t: string): void } => {
    const p = el("p", { class: cls });
    return { root: p, set: (t) => { if (p.textContent !== t) p.textContent = t; } };
  };
  const modeHint = textHost("hint");
  const refHint = textHost("hint");
  const earthNote = textHost("hint");
  const stateHost = el("div", {});
  const presetCard = el("div", {});
  const observedHost = el("div", { class: "sa-observed" });

  const custom = (id: string, label: string, node: HTMLElement): Control => ({ type: "custom", id, label, mount(host) { host.append(node); return { dispose() { node.remove(); } }; } });

  const pushControl = (): Control => {
    const row = el("div", { class: "sa-push", role: "group", "aria-label": "Give the surface a push" });
    const mk = (dir: "left" | "right" | "up" | "down", glyph: string, name: string): HTMLButtonElement => {
      const b = el("button", { class: "btn btn-secondary sa-push-btn", type: "button", "aria-label": `Push the surface ${name}` }, glyph);
      b.addEventListener("click", () => { push(dir); });
      return b;
    };
    row.append(mk("left", "\u2190", "left"), mk("right", "\u2192", "right"), mk("up", "\u2191", "up"), mk("down", "\u2193", "down"));
    return custom("sa-push", "Give it a push", row);
  };

  const sections = (): PanelSection[] => {
    const a = availability();
    const onDiscNow = a.surface === "disc";
    const thing = onDiscNow ? "disc" : "globe";
    return [
      {
        id: "air",
        title: "Spinning air",
        icon: "wind",
        collapsible: true,
        defaultOpen: true,
        controls: [
          custom("sa-state", "What this map's sources say here", stateHost),
          {
            type: "segmented", id: "sa-mode", label: `What the ${thing} does`, value: mode,
            options: [{ value: "snow", label: "Snow globe" }, { value: "reality", label: "Spin at Earth\u2019s rate" }],
            onChange: (v) => setMode(v === "reality" ? "reality" : "snow"),
          },
          custom("sa-mode-hint", "About this mode", modeHint.root),
          {
            type: "segmented", id: "sa-disc", label: "Disc", value: sim.cfg.discSpinning ? "spin" : "stat",
            options: [{ value: "stat", label: "Stationary" }, { value: "spin", label: "Spinning (what if)" }],
            onChange: (v) => { sim.cfg.discSpinning = v === "spin"; rebuildKeepMode(); },
          },
          {
            type: "segmented", id: "sa-ref", label: "Reference", value: reference,
            options: [{ value: "space", label: "Space" }, { value: "earth", label: "Earth" }],
            onChange: (v) => setReference(v === "earth" ? "earth" : "space"),
          },
          custom("sa-ref-hint", "About this reference", refHint.root),
          custom("sa-earth-note", "In the Earth view", earthNote.root),
          { type: "button", id: "sa-stop", label: `Stop the ${thing}`, variant: "secondary", icon: "pause", onClick: () => { sim.ground.stop(); audioTick(); } },
          pushControl(),
          { type: "button", id: "sa-pause", label: "Pause time", variant: "primary", icon: "pause", onClick: () => { paused = !paused; panel.update("sa-pause", { label: paused ? "Resume time" : "Pause time" }); audioTick(); } },
          {
            type: "slider", id: "sa-day", label: "One day lasts", min: 12, max: 60, step: 1, value: sim.cfg.dayLenS,
            format: (v) => `${Math.round(v)} s of screen time is one day`,
            shortFormat: (v) => `${Math.round(v)} s`,
            marks: [{ value: 12, label: "12 s" }, { value: 24, label: "24 s", emphasis: true }, { value: 60, label: "60 s" }], snapWithin: 2,
            hint: "How fast the globe turns. A day is 24 hours of Earth time whichever you choose.",
            onChange: (v) => { sim.cfg.dayLenS = Math.round(v); },
          },
          {
            type: "slider", id: "sa-strength", label: "Storm strength", min: 0, max: 2, step: 1, value: ["weak", "medium", "strong"].indexOf(sim.cfg.strength),
            format: (v) => ["Weak", "Medium", "Strong"][Math.round(v)] ?? "Medium",
            shortFormat: (v) => ["Weak", "Medium", "Strong"][Math.round(v)] ?? "Medium",
            marks: [{ value: 0, label: "Weak" }, { value: 1, label: "Medium", emphasis: true }, { value: 2, label: "Strong" }], snapWithin: 0.4,
            hint: "How deep the low-pressure centre is. Drawn about 4 times larger than a real storm so it can be seen.",
            onChange: (v) => { sim.cfg.strength = (["weak", "medium", "strong"] as StrengthName[])[Math.round(v)] ?? "medium"; },
          },
          { type: "toggle", id: "sa-push-arrows", label: "Show the outward push", value: showPush, hint: "Centrifugal acceleration, drawn as arrows that grow with distance from the centre.", onChange: (v) => { showPush = v; } },
          { type: "toggle", id: "sa-band", label: "Show the band near the equator", value: showBand, hint: `About ${TC_MIN_LATITUDE_DEG}\u00b0 either side of the equator.`, onChange: (v) => { showBand = v; } },
          { type: "button", id: "sa-remove", label: "Remove this storm", variant: "ghost", onClick: () => { const s = selected(); if (s) sim.removeSeed(s.id); selectedId = null; preset = null; refreshPanel(true); } },
          { type: "button", id: "sa-clear", label: "Clear all", variant: "ghost", onClick: () => { sim.clearSeeds(); selectedId = null; preset = null; refreshPanel(true); } },
        ],
      },
      ...(a.surface === "disc" || state.get().model === "flat" ? [discSection(state, panel, {}), flatMapSelectorSection(state)] : []),
      {
        id: "storms",
        title: "Storms on record",
        icon: "star",
        collapsible: true,
        defaultOpen: false,
        controls: [
          { type: "custom", id: "sa-presets", label: "Storms on record", mount(host) { return mountPresets(host); } },
          custom("sa-preset-card", "The storm", presetCard),
        ],
      },
      {
        id: "predict",
        title: "What each model predicts",
        icon: "eye",
        collapsible: true,
        defaultOpen: true,
        controls: [
          { type: "readout", id: "sa-at", label: "Storm seed at", value: "\u2026" },
          { type: "readout", id: "sa-globe", label: "Globe model predicts", value: "\u2026", tone: "model-globe" },
          { type: "readout", id: "sa-flat", label: "Flat model predicts", value: "\u2026", tone: "model-flat" },
          { type: "readout", id: "sa-observed", label: "Observed", value: "\u2026", tone: "observed" },
          { type: "readout", id: "sa-f", label: "Coriolis strength f at the seed", value: "\u2026", unit: "per s" },
          { type: "readout", id: "sa-ic-earth", label: "Inertial circle, Earth time", value: "\u2026", unit: "h" },
          { type: "readout", id: "sa-ic-screen", label: "Inertial circle, on screen", value: "\u2026", unit: "s" },
          { type: "readout", id: "sa-spin", label: "Simulated spin", value: "\u2026" },
          { type: "readout", id: "sa-life", label: "Storm life", value: "\u2026" },
          { type: "readout", id: "sa-rim", label: "Outward push at the rim", value: "\u2026", tone: "model-flat" },
          { type: "readout", id: "sa-rimspeed", label: "Rim speed", value: "\u2026", unit: "m/s", tone: "model-flat" },
          { type: "readout", id: "sa-eq", label: "Globe equator, for comparison", value: "\u2026", tone: "model-globe" },
          { type: "readout", id: "sa-eqspeed", label: "Globe equator speed", value: "\u2026", unit: "m/s", tone: "model-globe" },
          custom("sa-observed-rule", "The observed rule", observedHost),
        ],
      },
      {
        id: "gallery",
        title: "Satellite images",
        icon: "image",
        collapsible: true,
        defaultOpen: false,
        controls: [{ type: "custom", id: "sa-gallery", label: "Satellite images", mount(host) { return cyclonesGallery(host, ctx.photos, state, (id: string) => choosePreset(STORMS.find((s) => s.id === id)!)); } }],
      },
    ];
  };

  // ---- the observed rule, in the panel (always shown: it is an observation)
  const buildObserved = (): void => {
    observedHost.replaceChildren(
      el("span", { class: "fm-chip is-stated", text: "Observed" }),
      el("p", { text: "Hurricanes turn counter-clockwise in the Northern Hemisphere and clockwise in the Southern. No storm forms within about 5\u00b0 of the equator." }),
      el("p", { class: "sa-sub" }, "NOAA Hurricane Research Division FAQ; Australian Bureau of Meteorology, What is a tropical cyclone? Quotes and links: ", el("a", { class: "link-quiet", href: "/methods.html#src-cyc-rotation-noaa", target: "_blank", rel: "noopener noreferrer", text: "Methods and sources" }), "."),
    );
  };

  // ---- the flat model's state block, for the three cyclone cells
  const paintState = (): void => {
    const a = availability();
    stateHost.replaceChildren();
    if (state.get().model !== "flat") return;
    const rows: { cls: string; chip: string; title: string; text: string }[] = [];
    for (const [body, title] of [["cyclone-cause", "The cause of the spin"], ["air-stationary", "A disc that is not turning"], ["air-spinning", "A spinning disc"]] as const) {
      const s = flatSupport(a.flatId, body);
      if (s.status === "not-stated") rows.push({ cls: "is-none", chip: "Doesn\u2019t say", title, text: s.why.charAt(0).toLowerCase() + s.why.slice(1) });
      else if (s.status === "what-if") rows.push({ cls: "is-whatif", chip: "What if", title, text: "no flat-model source states that the disc turns. Our construction, not the model\u2019s claim." });
      else rows.push({ cls: "is-stated", chip: "Stated", title, text: body === "cyclone-cause" ? "the sources give a cause in words (Kelvin waves, the Equatorial Counter Current, friction vortexes) and no calculation." : "the sources state that the Earth is fixed and not rotating. The air drawn round a low is ours." });
    }
    const ul = el("ul", {});
    for (const r of rows) ul.append(el("li", { class: "fm-state-row" }, el("span", { class: `fm-chip ${r.cls}`, text: r.chip }), el("span", {}, el("b", { text: `${r.title}:` }), ` ${r.text}`)));
    stateHost.append(el("div", { class: "fm-state", role: "group", "aria-label": "What this map\u2019s sources say here" }, ul));
  };

  // ---- presets
  const mountPresets = (host: HTMLElement): { dispose(): void } => {
    const chips = el("div", { class: "chips", role: "group", "aria-label": "Storms on record" });
    const btns = STORMS.map((st) => {
      const b = el("button", { class: "chip-btn place-chip", type: "button", "aria-pressed": "false", text: st.name.replace("Severe Tropical Cyclone", "Cyclone") });
      b.addEventListener("click", () => choosePreset(st));
      chips.append(b);
      return { st, b };
    });
    host.append(chips, el("p", { class: "hint", text: "Choose a storm to place its low on the recorded track and see how the air turns." }));
    const paint = (): void => { for (const { st, b } of btns) b.setAttribute("aria-pressed", String(preset?.id === st.id)); };
    presetPaint = paint;
    paint();
    return { dispose() { presetPaint = () => {}; chips.remove(); } };
  };
  let presetPaint: () => void = () => {};
  const choosePreset = (st: StormPreset): void => {
    if (!surface) return;
    if (mode !== "reality") { mode = "reality"; reference = "earth"; sim.cfg.mode = "reality"; rebuild(); syncPanelControls(); }
    preset = st;
    const p = stormSeed(st);
    // turn the view to the storm (the demo has no pin, so the shared place only steers the camera); the viewer's own place is put back on exit
    if (!placeBefore) placeBefore = state.get().place;
    state.set({ place: { name: st.name, region: "", lat: p.lat, lon: p.lon, timezone: "UTC" } });
    const s = addSeedAt(p.lat, p.lon, st);
    if (s) s.ageS = 0;
    presetPaint();
    refreshPanel(true);
    ctx.audio.sfx("select");
  };
  const paintPresetCard = (): void => {
    presetCard.replaceChildren();
    if (!preset) return;
    const st = preset;
    const row = SPIN_TABLE.find((r) => r.id === st.id);
    const rec = stormSpin(st);
    const sense = (s: SpinSense): string => senseWord(s);
    const kids: (HTMLElement | string)[] = [
      el("b", { text: st.name }),
      el("span", { class: "sa-sub", text: `${st.basin} \u00b7 ${stormSeed(st).t.slice(0, 4)}` }),
      el("span", { class: "sa-spinrow" }, icon("orbit", 16), `${st.hemisphere === "north" ? "Northern" : "Southern"} hemisphere \u00b7 recorded: ${rec}`),
      el("span", { class: "sa-sub", text: `Track from ${st.trackSource === "cy-hurdat2" ? "NOAA NHC HURDAT2" : "NOAA NCEI IBTrACS"}. The air is the model\u2019s. The low follows the recorded path.` }),
    ];
    if (row) {
      const cmp = el("div", { class: "sa-cmp" });
      const add = (k: string, v: string): void => { cmp.append(el("span", { text: k }), el("span", { class: "sa-cmp-v", text: v })); };
      add("Recorded", sense(rec));
      add("Globe", sense(row.globe.sense));
      add("Flat, stationary", row.discStationary.sense === "none" ? "No turning" : sense(row.discStationary.sense));
      add("Flat, spinning (what if)", sense(row.discSpinning.sense));
      kids.push(cmp);
    }
    presetCard.append(el("div", { class: "sa-card" }, ...kids));
  };

  // ---- the controls that depend on what is available
  const availabilityUi = (): void => {
    const a = availability();
    const can = a.surface !== null;
    const d = a.surface === "disc";
    const reality = mode === "reality";
    const show = (id: string, on: boolean): void => panel.update(id, { hidden: !on });
    const thing = d ? "disc" : "globe";
    panel.update("sa-mode", { label: `What the ${thing} does` });
    panel.update("sa-stop", { label: `Stop the ${thing}` });
    panel.update("sa-day", { hint: `How fast the ${thing} turns. A day is 24 hours of Earth time whichever you choose.` });
    show("sa-mode", false); // Snow globe off: one mode, so no mode switch
    show("sa-mode-hint", can);
    show("sa-disc", can && d && reality);
    show("sa-ref", can);
    show("sa-ref-hint", can);
    show("sa-earth-note", can && mode === "snow" && reference === "earth");
    show("sa-stop", can && mode === "snow");
    show("sa-push", can && mode === "snow");
    show("sa-pause", can && reality);
    show("sa-day", can && reality);
    show("sa-strength", can && reality);
    show("sa-push-arrows", can && d && reality && sim.cfg.discSpinning);
    show("sa-band", can && !d && reality);
    show("sa-remove", can && reality);
    show("sa-clear", can && reality);
    for (const id of ["sa-at", "sa-globe", "sa-flat", "sa-f", "sa-ic-earth", "sa-ic-screen", "sa-spin", "sa-life"]) show(id, can && (reality || id === "sa-globe" || id === "sa-flat"));
    // the infinite plane has no rim: its figures are the monopole disc's
    show("sa-rim", can && d && !a.plane && reality && sim.cfg.discSpinning);
    show("sa-rimspeed", can && d && !a.plane && reality && sim.cfg.discSpinning);
    show("sa-eq", can && d && reality && sim.cfg.discSpinning);
    show("sa-eqspeed", can && d && reality && sim.cfg.discSpinning);
    // Reference is the same frame when nothing turns
    const sameFrame = d && reality && !sim.cfg.discSpinning;
    panel.update("sa-ref", { disabled: sameFrame });
    refHint.set(sameFrame ? "Space and Earth are the same frame when nothing turns." : reference === "space" ? "You float beside the Earth and watch it turn. The air is still drawn as it moves over the ground, so the storms are the same as in the Earth view, the way weather satellites see them." : "You ride with the ground. The ground holds still and the storms turn in place.");
    earthNote.set("In the Earth view the ground holds still while you spin it, so only the air moves.");
    modeHint.set(
      !can ? "This model doesn\u2019t say."
        : mode === "snow" ? `Drag or flick the ${d ? "disc left or right" : "globe"} to spin it${d ? "" : " about any axis"}. Right-drag, Shift-drag or two fingers look around. The air lags, then the ground drags it along.`
        : d ? (sim.cfg.discSpinning ? "The disc turns once a day, sped up, about its centre. Click or tap the disc to drop a low-pressure centre (up to 4)." : "The disc is not turning: no Coriolis term, net circulation 0. Click or tap the disc to drop a low-pressure centre (up to 4).")
        : "The globe turns once a day, sped up. Click or tap the globe to drop a low-pressure centre (up to 4).",
    );
    paintState();
  };

  const syncPanelControls = (): void => {
    panel.update("sa-mode", { value: mode });
    panel.update("sa-ref", { value: reference });
  };
  const setMode = (m: SimMode): void => {
    if (m === mode) return;
    mode = m;
    reference = m === "snow" ? "space" : "earth"; // the default per mode (Snow globe: Space, Simulate: Earth)
    preset = null;
    presetPaint();
    sim.cfg.mode = m;
    rebuild();
    syncPanelControls();
    refreshPanel(true);
  };
  const rebuildKeepMode = (): void => { rebuild(); refreshPanel(true); };
  const setReference = (r: Reference): void => {
    reference = r;
    applyReference();
    setStageText();
    availabilityUi();
  };

  // ---- readouts (a few times a second)
  const set = (id: string, value: string): void => panel.update(id, { value });
  const refreshPanel = (force = false): void => {
    if (force) readoutAcc = 1;
    paintPresetCard();
  };
  const readouts = (): void => {
    const a = availability();
    if (!a.surface) {
      for (const id of ["sa-globe", "sa-flat"]) set(id, "This model doesn\u2019t say");
      set("sa-observed", "Counter-clockwise north, clockwise south");
      return;
    }
    const s = selected();
    const d = a.surface === "disc";
    const dayLen = sim.cfg.dayLenS;
    if (s) {
      s.reading = s.reading ?? null;
      set("sa-at", latText(s.latDeg, s.lonDeg));
      const rule = cycloneSpin(s.latDeg);
      // what the model gives: the measured sense on the surface showing
      const meas = sim.senseOf(s);
      const globeSense: SpinSense = d ? (preset && SPIN_TABLE.find((r) => r.id === preset!.id)?.globe.sense) || rule : meas;
      set("sa-globe", d ? senseWord(globeSense) : senseWord(globeSense));
      const row = preset ? SPIN_TABLE.find((r) => r.id === preset!.id) : undefined;
      if (d) {
        set("sa-flat", sim.cfg.discSpinning ? `${senseWord(meas)} (what if)` : senseWord(meas === "none" ? "none" : meas));
        panel.update("sa-flat", { none: false });
      } else {
        set("sa-flat", row ? (flatSays("air-stationary") ? `Stationary disc: ${senseWord(row.discStationary.sense)}; spinning (what if): ${senseWord(row.discSpinning.sense)}` : "This model doesn\u2019t say") : flatSays("air-stationary") ? "Switch to the flat model to see it" : "This model doesn\u2019t say");
      }
      set("sa-observed", canFormAt(s.latDeg) ? senseWord(rule) : "No storms form here");
      const f = d ? (sim.cfg.discSpinning ? 2 * OMEGA_RAD_S : 0) : coriolisF(s.latDeg);
      set("sa-f", sci(f));
      const per = d ? (sim.cfg.discSpinning ? inertialPeriodHours(90) : Infinity) : inertialPeriodHours(s.latDeg);
      set("sa-ic-earth", Number.isFinite(per) ? per.toFixed(1) : "none");
      const sinl = d ? 1 : Math.abs(Math.sin(s.latDeg * DEG));
      set("sa-ic-screen", d && !sim.cfg.discSpinning ? "none" : sinl < 1e-3 ? "none" : (dayLen / (2 * sinl)).toFixed(0));
      const m = s.reading ? s.reading.meanL : 0;
      set("sa-spin", meas === "none" ? "No turning (about 0)" : `${senseWord(meas)} ${m >= 0 ? "+" : "\u2212"}${Math.abs(m) < 1e-3 ? Math.abs(m).toExponential(1) : Math.abs(m).toFixed(4)} R\u00b2 per s`);
      const ph = sim.stageOf(s); // a globe seed with no turning is in its Filling stage (D79)
      set("sa-life", `${ph === "forming" ? "Forming" : ph === "holding" ? "Holding" : ph === "filling" ? "Filling" : "Gone"} \u00b7 day ${sim.daysOf(s).toFixed(1)}`);
    } else {
      for (const id of ["sa-at", "sa-flat", "sa-f", "sa-ic-earth", "sa-ic-screen", "sa-spin", "sa-life", "sa-globe", "sa-observed"]) set(id, "\u2014");
      set("sa-observed", "Counter-clockwise north, clockwise south");
    }
    if (d && sim.cfg.discSpinning) {
      const k = stage.discScale ?? 1;
      const rimKm = Math.PI * 6371.0088 * k;
      const c = discCentrifugal(OMEGA_RAD_S, rimKm);
      set("sa-rim", `${c.accelMs2.toFixed(3)} m/s\u00b2 \u00b7 ${(c.shareOfG * 100).toFixed(2)}% of g`);
      set("sa-rimspeed", c.speedMs.toFixed(0));
      const e = discCentrifugal(OMEGA_RAD_S, 6371.0088);
      set("sa-eq", `${e.accelMs2.toFixed(3)} m/s\u00b2 \u00b7 ${(e.shareOfG * 100).toFixed(2)}% of g`);
      set("sa-eqspeed", e.speedMs.toFixed(0));
    }
  };

  buildObserved();
  const unsubState = state.subscribe((n, p) => {
    if (n.model !== p.model || n.flat.model !== p.flat.model) {
      preset = null;
      presetPaint();
      rebuild();
      refreshPanel(true);
    }
  });
  scope.onDispose(unsubState);

  // ---- seed labels
  const seedLabelKey = (): string => sim.seeds.map((s) => `${s.id}:${s.preset?.id ?? ""}:${Math.round(sim.senseOf(s).length)}:${sim.inBand(s)}`).join("|");
  let labelKey = "";
  const v3 = new THREE.Vector3();
  for (let i = 0; i < MAX_SEEDS; i++) {
    labels.set({ id: `sa-seed-${i}`, text: "L", kind: "place", anchor: (out, f) => { const s = sim.seeds[i]; if (!s || !surface || f.mode === "title") return false; rings.anchor(s, surface, stage.discScale ?? 1, out, AIR_SIM.r0); return true; } });
  }
  const setSeedLabels = (): void => {
    const key = seedLabelKey();
    if (key === labelKey) return;
    labelKey = key;
    for (let i = 0; i < MAX_SEEDS; i++) {
      const s = sim.seeds[i];
      if (!s) { labels.set({ id: `sa-seed-${i}`, text: "L", kind: "place", anchor: () => false }); continue; }
      const sense = sim.inBand(s) ? "Filling: too close to the equator to turn" : senseWord(sim.senseOf(s));
      labels.set({ id: `sa-seed-${i}`, text: s.preset ? `${s.preset.name.replace("Severe Tropical Cyclone", "Cyclone")} \u00b7 low` : "L", detail: sense, kind: "place", anchor: (out, f) => { const q = sim.seeds[i]; if (!q || !surface || f.mode === "title") return false; rings.anchor(q, surface, stage.discScale ?? 1, out, AIR_SIM.r0); return true; } });
    }
    void v3;
  };

  return {
    sections,
    async enter() {
      stage.layers.earth.userData["noBackdrop"] = true;
      stage.layers.earth.userData["dayNight"] = false;
      stage.setPinVisible?.(false);
      state.set({ view: "outside", pickMode: false });
      reference = "earth";
      mode = "reality";
      sim.cfg.mode = "reality";
      rebuild();
      paintPresetCard();
    },
    update(f: FrameInfo) {
      const dt = Math.min(0.05, f.dt);
      const a = surface;
      const k = stage.discScale ?? 1;
      // visibility: the layer belongs to the model it was built for; while the map morphs the other model is hiding
      const m = f.morph;
      const alpha = !a ? 0 : a === "globe" ? 1 - smooth(0.02, 0.35, m) : smooth(0.65, 0.98, m);
      layer.group.visible = alpha > 0.01;
      layer.setAlpha(a === "disc" ? alpha * DISC_AIR_ALPHA : alpha);
      rings.group.visible = alpha > 0.01;
      backdrop.group.visible = true;
      if (a) {
        const step = mode === "reality" && paused ? 0 : dt;
        const subs = mode === "snow" ? 2 : tierName === "high" ? 1 : 1;
        sim.step(step, subs);
        // ground-frame positions and the brightness of each parcel
        const p = sim.air.p, w = sim.air.w;
        const vRef = mode === "reality" ? 0.14 * ((2 * Math.PI) / sim.cfg.dayLenS) : Math.max(0.3, 0.8 * sim.ground.omega.length());
        const inv = 1 / vRef;
        const globe = a === "globe";
        for (let i = 0; i < sim.n; i++) {
          const o = 3 * i;
          const sp = Math.hypot(w[o]!, w[o + 1]!, w[o + 2]!) * inv;
          const sp01 = sp >= 1 ? 1 : Math.sqrt(sp);
          const fade = sim.fadeOf(i);
          if (globe) layer.live(i, p[o]! * AIR_R, p[o + 1]! * AIR_R, p[o + 2]! * AIR_R, sp01, fade);
          else layer.live(i, p[o]! * k, DISC_LIFT, p[o + 2]! * k, sp01, fade);
        }
        sampleAcc += step;
        if (sampleAcc >= SAMPLE_DT) { sampleAcc = 0; layer.commit(sim.ground.Q); }
        layer.prepare(sim.ground.Q, false); // trails always relative to the ground: the Reference moves only the camera (Kyle 2026-12-22)
        measureAcc += step;
        if (measureAcc >= MEASURE_EVERY_S) { measureAcc = 0; sim.measure(); }
        // seeds
        const sel = selected();
        const hex = state.get().model === "flat" ? 0xe39a68 : 0x8db6dd;
        rings.update(sim.seeds, a, k, AIR_SIM.r0, sel?.id ?? null, (s) => (a === "disc" && !sim.cfg.discSpinning ? 0 : signOf(sim.senseOf(s))), (s) => showBand && sim.inBand(s), hex);
        arrows.update(a === "disc" && mode === "reality" && sim.cfg.discSpinning && showPush, k);
        // the fixed stars: inertial places, drawn in the ground's frame; and the spin axis
        backdrop.group.quaternion.copy(sim.ground.Q).invert();
        const om = sim.ground.omega;
        if (om.lengthSq() > 1e-6) {
          v3.copy(om).normalize().applyQuaternion(sim.ground.Q.clone().invert());
          backdrop.setAxis(v3, globe ? 1.35 : 3.6 * k);
        } else backdrop.setAxis(null, 0);
        if (!globe) backdrop.axis.position.set(0, 0.03, 0);
        else backdrop.axis.position.set(0, 0, 0);
        readoutAcc += dt;
        if (readoutAcc >= 0.2) { readoutAcc = 0; readouts(); setSeedLabels(); }
      } else {
        arrows.update(false, 1);
        rings.update([], "globe", 1, 0, null, () => 0, () => false, 0);
        backdrop.setAxis(null, 0);
        readoutAcc += dt;
        if (readoutAcc >= 0.5) { readoutAcc = 0; readouts(); }
      }
      void hasGrabbed;
      const key = `${mode}|${reference}|${surface}|${sim.cfg.discSpinning}`;
      if (key !== lastKey) { lastKey = key; availabilityUi(); setStageText(); }
    },
    exit() {
      stage.setSpaceFrame?.(null);
      stage.setDragHandler?.(null);
    },
    dispose() {
      if (placeBefore) state.set({ place: placeBefore });
      stage.layers.earth.userData["noBackdrop"] = false;
      stage.setPinVisible?.(true);
      layer.dispose();
      rings.dispose();
      backdrop.dispose();
      arrows.dispose();
    },
  };
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
void STRENGTH;
void icon;

const demo: DemoModule = { meta, create };
export default demo;
