// Demo 9: "Why don't we fly off?" (ARCHITECTURE 6.13; D88 to D98). A 2D cutaway drawn on a canvas over a cleared stage, with a small globe inset. Three scenes, one picture each: Spin (the tug of war between
// gravity and the push from the spin), Moving with the Earth (why everything goes along with the ground), The air (why it thins with height, and the toy). The panel is an accordion of the same three, and a
// tab strip on the stage is the same state. The calculations are labelled as what the globe model's numbers give; on the flat model the screen shows what its sources state, a labelled what-if, or "This model
// doesn't say". Nothing here argues for either model, and nothing is saved. Core: src/core/flyoff*.ts and air-column.ts. Pure drawing: cutaway.ts, motion.ts, air.ts. Shared: shared/.
import type { Control, DemoContext, DemoInstance, DemoModule, FrameInfo, PanelSection } from "../../contracts/app";
import { discSection, flatMapSelectorSection } from "../../app/shared";
import { SAYS_NOTHING, flatStateBlock } from "../../app/flatGate";
import { AirColumn, AIR_MOLAR_MASS, timeLapseFactor } from "../../core/air-column";
import { EARTH, EARTH_OMEGA, SIDEREAL_DAY_S, centripetalMs2, criticalDayS, criticalSpinMultiple, discOutwardPush, gripNeeded, kmhToMs, lighterByKg, planetFrom, plumbLeanDeg, slideDayS, spinPush, spinState, surfaceGravity, turnAccelerationMs2, verticalThrow, groundSpeedMs, ASSUMED_GRIP_MU, averageAcceleration, liftOffHalfWidthDeg, type Planet } from "../../core/flyoff";
import { escapeSpeedMs, jeansLambda, meanMoleculeSpeedMs, pressureHalvingHeightM } from "../../core/flyoff-atmosphere";
import { FLYOFF_TOPICS, FLYOFF_TOPIC_LABEL, flyoffFlatCell } from "../../core/flyoff-flat";
import { FLYOFF_CLAIMS } from "../../core/flyoff-sources";
import { flatSupport } from "../../core/flat-model-support";
import { parseFlatModel } from "../../core/flat-models";
import { el } from "../../ui/dom";
import { DEFAULT_PALETTE, SPIN_PLACES, drawFlatSlab, drawSpinGlobe, twinKeyText, type Palette, type SpinPictureResult } from "./cutaway";
import { drawRealAir, drawToy, airAt, gravityPctAt, type AirLayout } from "./air";
import { createGlobeInset, type GlobeInset } from "./insetGlobe";
import { drawMotion } from "./motion";
import { FrameMix, flightTimeS, throwFacts, type ThrowInputs } from "./shared/frame";
import { accelText, dayLengthText, kmText, lengthText, multText, oneInText, percentText, sig, speedText, DEG } from "./shared/format";
import { factorText } from "./shared/arrows";
import { meta } from "./meta";
import "./flyoff.css";

type Scene = "spin" | "move" | "air";
const SCENES: readonly { id: Scene; label: string }[] = [
  { id: "spin", label: "Spin" },
  { id: "move", label: "Moving" },
  { id: "air", label: "The air" },
];
const SECTION_OF: Record<Scene, string> = { spin: "fo-spin", move: "fo-move", air: "fo-air" };
const MAX_SPIN = 20;
const DISC_R_KM = 6371.0088;
const TOY_PARCELS: Record<string, number> = { high: 2000, balanced: 1200, low: 600 };
const ZOOMS = [100, 1000, 10000, 100000];

const cssPx = (name: string, fallback: number): number => {
  const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
  return Number.isFinite(v) ? v : fallback;
};
const cssColour = (name: string, fallback: string): string => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

/** Slider value (0 to 100) <-> the three planet numbers. The Spin slider is square-root spaced so "today" is a third of the way along; Gravity and Size are log. */
const multOfSpinSlider = (v: number): number => MAX_SPIN * (v / 100) ** 2;
const spinSliderOfMult = (m: number): number => 100 * Math.sqrt(Math.max(0, Math.min(MAX_SPIN, m)) / MAX_SPIN);
const massOfSlider = (v: number): number => 10 ** (v / 50 - 1);
const sizeOfSlider = (v: number): number => 4 ** ((v - 50) / 50);
const DAY_LO_H = 1.2, DAY_HI_H = 100;
const dayHoursOfSlider = (v: number): number => DAY_LO_H * (DAY_HI_H / DAY_LO_H) ** (v / 100);
const daySliderOfHours = (h: number): number => (100 * Math.log(h / DAY_LO_H)) / Math.log(DAY_HI_H / DAY_LO_H);

function seg(label: string, options: { value: string; label: string }[], value: string, onChange: (v: string) => void): { root: HTMLElement; set(v: string): void } {
  const group = el("div", { class: "seg", role: "radiogroup", "aria-label": label });
  const pill = el("span", { class: "seg-pill", "aria-hidden": "true" });
  group.append(pill);
  let cur = value;
  const buttons = options.map((o) => {
    const b = el("button", { class: "seg-opt", type: "button", role: "radio", "data-value": o.value, "aria-checked": "false" }, el("span", { text: o.label }));
    b.addEventListener("click", () => { if (o.value !== cur) { set(o.value); onChange(o.value); } });
    return b;
  });
  group.append(...buttons);
  group.style.setProperty("--n", String(options.length));
  const set = (v: string): void => {
    cur = v;
    buttons.forEach((b) => { const on = b.dataset["value"] === v; b.setAttribute("aria-checked", String(on)); b.tabIndex = on ? 0 : -1; });
    group.style.setProperty("--i", String(Math.max(0, options.findIndex((o) => o.value === v))));
  };
  set(value);
  return { root: group, set };
}

/** A share as the panel says it: "1 in 290" while it is small, a percent once it is a real part of the whole. */
/** "0.35% = 1 in 290" for a small share, "88%" once it is a real part of the whole, "none" for float noise. */
const shareEq = (share: number): string => (share < 0.05 && share > 1e-9 ? `${percentText(share)} = ${oneInText(share)}` : share > 1e-9 ? percentText(share) : "none");
/** "At the equator", "At the North Pole", "At 45\u00b0 N": the article only before a name that wants one. */
const placePhrase = (name: string): string => (name === "Equator" ? "At the equator" : /^\d/.test(name) ? `At ${name}` : `At the ${name}`);
const shareText = (share: number): string => (share < 0.05 ? oneInText(share) : percentText(share));
const claimText = (id: string): string => FLYOFF_CLAIMS.find((c) => c.id === id)?.text ?? "";

function create(ctx: DemoContext): DemoInstance {
  const { state, stage, panel, scope } = ctx;
  const root = ctx.overlayRoot;

  // ---------------------------------------------------------------- the demo's own state (nothing is saved)
  const S = {
    scene: "spin" as Scene,
    spinBy: "speed" as "speed" | "day",
    spinV: spinSliderOfMult(1), // 0 to 100
    massV: 50,
    sizeV: 50,
    place: "eq" as "eq" | "mid" | "pole",
    magnify: true,
    discSpinning: false,
    reference: "earth" as "space" | "earth",
    show: "both" as "both" | "cabin" | "ground",
    throwU: 10,
    throwLat: 0,
    progress: 0,
    playing: false,
    airShow: "real" as "real" | "toy",
    graphTab: "pressure" as "pressure" | "gravity",
    rangeKm: 100,
    heightKm: 11,
    tempK: 288.15,
    zoomKm: 100,
    toyPlaying: true,
    paused: false,
  };
  const reduced = (): boolean => state.get().reducedMotion === true;
  const mult = (): number => multOfSpinSlider(S.spinV);
  const planet = (): Planet => planetFrom(massOfSlider(S.massV), sizeOfSlider(S.sizeV));
  const omega = (): number => EARTH_OMEGA * mult();
  const placeLat = (): number => SPIN_PLACES.find((p) => p.id === S.place)!.latDeg;
  const isFlat = (): boolean => state.get().model === "flat";
  const flatId = () => parseFlatModel(state.get().flat.model);
  /** The flat spin picture: only where a spin push is stated or a what-if (monopole and plane). */
  const flatPush = (): boolean => flatSupport(flatId(), "spin-push").status !== "not-stated";
  const discK = (): number => stage.discScale ?? 1;

  // ---------------------------------------------------------------- the DOM
  const canvas = el("canvas", { class: "fo-canvas", "aria-hidden": "true" });
  const tabs = seg("Scene", SCENES.map((s) => ({ value: s.id, label: s.label })), S.scene, (v) => setScene(v as Scene));
  const tabsHost = el("div", { class: "fo-tabs" }, tabs.root);
  const take = el("p", { class: "fo-take", "aria-live": "polite" });
  const takeMain = el("span", {});
  const takeSmall = el("small", {});
  const setTake = (main: string, small: string): void => { takeMain.textContent = main; takeSmall.textContent = small; };
  const keyText1 = el("span", {}), keyText2 = el("span", { class: "fo-key-mag" });
  const keyBar = el("span", { class: "fo-key-bar", "aria-hidden": "true" });
  const key = el("div", { class: "fo-key", role: "note" }, keyBar, el("span", { class: "fo-key-t" }, keyText1, keyText2));
  const pauseBtn = el("button", { class: "fo-pause", type: "button", "aria-label": "Pause the motion", "aria-pressed": "false" }, "\u275a\u275a");
  const notice = el("p", { class: "fm-st-note fo-notice", role: "note" });
  const cards = el("div", { class: "fo-cards" });
  const hits = el("div", { class: "fo-hits" });
  const insetCap = el("span", { class: "fo-inset-cap" });
  const airHit = el("div", { class: "fo-airhit", role: "slider", tabindex: "0", "aria-label": "Height above the ground", "aria-valuemin": "0", "aria-valuemax": "100" });
  const stateHost = el("div", { class: "fo-flatstate" });
  root.classList.add("fo-root");
  root.append(canvas, tabsHost, take, key, pauseBtn, notice, cards, hits, insetCap, airHit);
  scope.onDispose(() => { root.classList.remove("fo-root", "fo-phone"); root.replaceChildren(); });
  take.append(takeMain, takeSmall);
  const g2d = canvas.getContext("2d");

  // ---------------------------------------------------------------- the pictures' numbers
  let palette: Palette = DEFAULT_PALETTE;
  let font = "system-ui, sans-serif";
  const size = { w: 0, h: 0, dpr: 1, phone: false, box: { x: 0, y: 0, w: 0, h: 0 } };
  let dirty = true;
  let clockS = 0;
  let spinResult: SpinPictureResult | null = null;
  let airLayout: AirLayout | null = null;
  const frame = new FrameMix();
  let inset: GlobeInset | null = null;
  let insetRect: { x: number; y: number; w: number; h: number } | null = null;
  let turn = 0;
  const toy = new AirColumn(TOY_PARCELS[state.get().quality] ?? 1200, 20260101);
  const toyParams = () => ({ gm: planet().gm, radiusM: planet().radiusM, temperatureK: S.tempK, molarMassGPerMol: AIR_MOLAR_MASS });
  const resetToy = (settle: boolean): void => {
    toy.setParams(toyParams());
    if (settle) { toy.seedParcels(); toy.settle(12); }
  };
  resetToy(true);

  const throwInputs = (): ThrowInputs => {
    const p = planet();
    const spinning = isFlat() ? S.discSpinning && flatPush() : true;
    const w = isFlat() ? (spinning ? omega() : 0) : omega();
    const lat = S.throwLat;
    // the effective gravity the thrower feels: the planet's pull less the push's upward part (globe); the disc's push never lifts
    const g = isFlat() ? 9.80665 : surfaceGravity(p) - spinPush(p, w, lat).up;
    const ground = isFlat() ? (spinning ? w * (discK() * Math.PI * DISC_R_KM * 1000 * ((90 - Math.min(89.9, Math.abs(lat))) / 180) * 2) : 0) : groundSpeedMs(p, w, lat);
    return { u: S.throwU, g, omega: w, latDeg: isFlat() ? 0 : lat, groundSpeedMs: ground };
  };

  // ---------------------------------------------------------------- layout
  const sheetReserve = (): number => {
    const p = document.querySelector(".panel");
    const top = p ? p.getBoundingClientRect().top : window.innerHeight - 200;
    return Math.max(80, window.innerHeight - top + 8);
  };
  const measure = (): void => {
    const w = window.innerWidth, h = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const margin = cssPx("--panel-margin", 16);
    const panelW = cssPx("--panel-w-expanded", 340);
    const phone = w <= 640;
    const x1 = phone ? w : w - panelW - 2 * margin;
    const reserve = phone ? sheetReserve() : 24;
    if (size.w === w && size.h === h && size.dpr === dpr && Math.abs((size.box.h + 190 + reserve) - h) < 2 && size.phone === phone) return;
    size.w = w; size.h = h; size.dpr = dpr; size.phone = phone;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const top = phone ? 168 : 250;
    size.box = { x: margin, y: top, w: Math.max(160, x1 - 2 * margin), h: Math.max(120, h - top - (phone ? reserve + 8 : 64)) };
    root.classList.toggle("fo-phone", phone);
    tabsHost.classList.toggle("is-ph", phone);
    take.classList.toggle("is-ph", phone);
    pauseBtn.classList.toggle("is-ph", phone);
    dirty = true;
  };

  // ---------------------------------------------------------------- panel text for the readouts
  const set = (id: string, value: string): void => panel.update(id, { value });
  const lifts = (): number | null => liftOffHalfWidthDeg(planet(), omega());

  const refreshSpinReadouts = (forTake = true): void => {
    const p = planet(), w = omega();
    const sGlobe = spinState(p, w, 0);
    const critS = criticalDayS(p);
    set("fo-r-day", w > 0 ? dayLengthText((2 * Math.PI) / w) : "does not turn");
    set("fo-r-speed", speedText(w * p.radiusM));
    const lightKg = lighterByKg(100, p, w, 0);
    set("fo-r-light", `${percentText(sGlobe.share)} (${sig(lightKg, 2)} kg per 100 kg)`);
    set("fo-r-share", oneInText(sGlobe.share));
    set("fo-r-crit", dayLengthText(critS));
    set("fo-r-ratio", w > 0 ? `${sig(criticalSpinMultiple(p) > 0 ? mult() / criticalSpinMultiple(p) : 0, 2)} of the lift-off spin` : "0 of the lift-off spin");
    set("fo-r-lean", `${sig(plumbLeanDeg(p, w, 45), 2)}\u00b0 at 45\u00b0`);
    panel.update("fo-spin-mult", { hint: `Today is 1\u00d7. Lift-off is ${criticalSpinMultiple(p).toFixed(1)}\u00d7 on this planet.` });
    panel.update("fo-grav", { hint: `This planet pulls with ${accelText(surfaceGravity(p))} m/s\u00b2 at its surface (the Earth's is ${accelText(surfaceGravity(EARTH))}).` });
    const half = lifts();
    panel.update("fo-r-lift", { hidden: half === null });
    if (half !== null) set("fo-r-lift", `within ${sig(half, 3)}\u00b0 of the equator`);
    // the chosen place
    const st = spinState(p, w, placeLat());
    const shareTake = `about ${shareText(st.share)} of your weight`;
    const where = SPIN_PLACES.find((x) => x.id === S.place)!.name;
    if (!forTake) return;
    setTake(w > 0 && st.share > 1e-9 ? `${placePhrase(where)}, the spin cancels ${shareTake}.` : w > 0 ? `${placePhrase(where)}, the spin cancels none of your weight.` : "Nothing turns, so the spin cancels none of your weight.", `The push uses the planet's own pull, ${accelText(surfaceGravity(p))} m/s\u00b2, not a scale's reading.`);
  };

  const refreshFlatSpinReadouts = (): void => {
    const w = omega();
    const rimM = discK() * Math.PI * DISC_R_KM * 1000;
    const rimPush = discOutwardPush(S.discSpinning ? w : 0, rimM);
    set("fo-f-rim", S.discSpinning ? `${accelText(rimPush)} m/s\u00b2 along the ground, away from the centre` : "none: the disc is not turning");
    set("fo-f-grip", S.discSpinning ? `${sig(gripNeeded(rimPush, 9.80665), 2)} at the rim` : "none");
    set("fo-f-slide", S.discSpinning ? `${dayLengthText(slideDayS(ASSUMED_GRIP_MU, 9.80665, rimM))} for things at the rim to begin to slide (grip ${ASSUMED_GRIP_MU}, ours)` : "none");
    set("fo-f-speed", S.discSpinning ? speedText(w * rimM) + " at the rim" : "none");
    setTake(S.discSpinning ? "On this what-if the push is sideways, along the ground." : "The disc is not turning, so there is no push from the spin.", S.discSpinning ? "It grows with the distance from the centre, and none of it lifts." : "What the flat sources state is listed in the panel.");
  };

  const refreshMoveReadouts = (): void => {
    const ti = throwInputs();
    const f = throwFacts(ti);
    const r = verticalThrow(ti.u, ti.g, ti.omega, ti.latDeg);
    set("fo-m-flight", `${sig(f.flightS, 3)} s up and down`);
    set("fo-m-speed", ti.groundSpeedMs > 1e-6 ? speedText(ti.groundSpeedMs) : "the ground does not move");
    set("fo-m-drift", `${lengthText(Math.abs(r.landingEastM))} ${r.landingEastM < 0 ? "west" : "east"} of the hand`);
    const bend = 0.5 * (ti.groundSpeedMs > 0 && planet().radiusM > 0 ? turnAccelerationMs2(planet(), ti.omega, ti.latDeg) : 0) * f.flightS * f.flightS;
    set("fo-m-bend", `${lengthText(bend)} in ${sig(f.flightS, 3)} s`);
    set("fo-m-turn", `${accelText(turnAccelerationMs2(planet(), omega(), isFlat() ? 0 : S.throwLat))} m/s\u00b2`);
    set("fo-m-orbit", `${accelText(centripetalMs2(29780, 149.598e9))} m/s\u00b2`);
    set("fo-m-lift", "about 1 m/s\u00b2");
    set("fo-m-car", `${accelText(averageAcceleration(kmhToMs(100), 9.3))} m/s\u00b2`);
    set("fo-m-g", `${accelText(9.80665)} m/s\u00b2`);
    panel.update("fo-m-time", { hint: undefined });
    setTake("We feel changes in speed, not speed itself.", "The ground's turn changes your direction so gently that the effect is a few hundredths of a metre per second squared; a car pulling away is about 3.");
  };

  const refreshAirReadouts = (): void => {
    const a = airAt(S.heightKm);
    set("fo-a-height", kmText(S.heightKm));
    set("fo-a-p", `${sig(a.pressurePct, 3)}% of sea level`);
    set("fo-a-d", `${sig(a.densityPct, 3)}% of sea level`);
    set("fo-a-g", `${sig(gravityPctAt(S.heightKm), 3)}% of the surface value`);
    set("fo-a-half", kmText(pressureHalvingHeightM() / 1000));
    const T = S.tempK, M = AIR_MOLAR_MASS, p = planet();
    const lam = jeansLambda(p.gm, p.radiusM, T, M);
    const esc = Math.exp(-lam);
    set("fo-t-esc", esc > 1e-6 ? percentText(esc) : `1 in 10^${Math.round(lam / Math.LN10)}`);
    set("fo-t-speed", `${sig(meanMoleculeSpeedMs(T, M), 3)} m/s against an escape speed of ${sig(escapeSpeedMs(p.gm, p.radiusM), 3)} m/s`);
    set("fo-t-above", `${sig(lastAbove * 100, 2)}% of the air is above this picture`);
    set("fo-t-lapse", `1 s on screen is ${sig(timeLapseFactor(toy.flightTimeS), 2)} s of the toy's time`);
    set("fo-t-h", kmText(toy.scaleHeightM / 1000));
    setTake(S.airShow === "toy" ? "Air stays because it is pulled down, and it is too slow to leave." : "The air thins because the air above squeezes the air below.", S.airShow === "toy" ? "A toy: one gas at one temperature, no wind, no weather, no layers." : `Pressure halves about every ${kmText(5.5)} at the bottom. Gravity is still 97 percent of its surface value at ${kmText(100)}, where the air is almost gone.`);
  };
  let lastAbove = 0;

  // ---------------------------------------------------------------- the flat state block and notices
  const FLAT_TOPIC_NOTE: Partial<Record<string, string>> = {
    falls: "flyoff.flat.ua", spin: "flyoff.flat.stationary", weight: "flyoff.flat.weight", "air-stays": "flyoff.flat.contain", "air-thins": "flyoff.flat.pressure",
  };
  const paintFlatState = (): void => {
    stateHost.replaceChildren();
    if (!isFlat()) return;
    const id = flatId();
    const block = flatStateBlock(id, ["fall-cause", "air-stays", "spin-push"]);
    if (block) stateHost.append(block);
    const ul = el("ul", { class: "fo-topics" });
    for (const t of FLYOFF_TOPICS) {
      if (t === "push") continue;
      const cell = flyoffFlatCell(id, t);
      const text = cell.status === "stated" ? (claimText(FLAT_TOPIC_NOTE[t] ?? cell.claims[0] ?? "") || claimText(cell.claims[0] ?? "")) : cell.status === "not-stated" ? cell.why : cell.rule;
      const chip = cell.status === "stated" ? ["is-stated", "Stated"] : cell.status === "what-if" ? ["is-whatif", "What if"] : ["is-none", "Doesn\u2019t say"];
      ul.append(el("li", { class: "fm-state-row" }, el("span", { class: `fm-chip ${chip[0]}`, text: chip[1] }), el("span", {}, el("b", { text: `${FLYOFF_TOPIC_LABEL[t]}:` }), ` ${text}`)));
    }
    stateHost.append(el("div", { class: "fm-state fo-topics-wrap", role: "group", "aria-label": "What the flat sources state" }, ul));
  };

  const paintNotice = (): void => {
    let t = "";
    if (isFlat() && S.scene === "spin" && !flatPush()) t = `The push from a turning disc: ${SAYS_NOTHING.toLowerCase()}, so no arrows are drawn here.`;
    else if (isFlat() && S.scene === "air" && S.airShow === "toy") t = `Why the air stays: ${SAYS_NOTHING.toLowerCase()}, so the toy is not drawn. The measured air is shown below.`;
    notice.textContent = t;
    notice.hidden = t === "";
  };

  // ---------------------------------------------------------------- the cards beside the picture (desktop) and the caption (phone)
  const cardEls = new Map<string, { root: HTMLElement; l1: HTMLElement; l2: HTMLElement; l3: HTMLElement; l4: HTMLElement }>();
  for (const pl of [...SPIN_PLACES].reverse()) {
    const root2 = el("button", { class: "fo-place", type: "button", "aria-label": `Look at the ${pl.name}` });
    const l0 = el("b", { class: "fo-place-h", text: pl.name });
    const l1 = el("span", { class: "fo-place-l is-g" }), l2 = el("span", { class: "fo-place-l is-p" }), l3 = el("span", { class: "fo-place-l" }), l4 = el("span", { class: "fo-place-l fo-place-small" });
    root2.append(l0, l1, l2, l3, l4);
    root2.addEventListener("click", () => setPlace(pl.id));
    cards.append(root2);
    cardEls.set(pl.id, { root: root2, l1, l2, l3, l4 });
  }
  const paintCards = (): void => {
    const p = planet(), w = omega();
    for (const pl of SPIN_PLACES) {
      const c = cardEls.get(pl.id)!;
      const st = spinState(p, w, pl.latDeg);
      c.root.classList.toggle("is-chosen", pl.id === S.place);
      c.l1.textContent = `Gravity ${accelText(st.gravity)} m/s\u00b2`;
      c.l2.textContent = st.push.outward > 1e-9 ? `Push ${accelText(st.push.outward)} m/s\u00b2` : "Push 0 on the axis";
      c.l3.textContent = st.push.outward > 1e-9 ? `${shareText(st.push.outward / st.gravity)} of gravity` : "";
      const true1 = spinResult ? spinResult.places.find((q) => q.id === pl.id) : null;
      void true1;
      c.l4.textContent = spinResult && spinResult.anyTooSmall && st.push.outward > 1e-9 && st.push.outward * spinResult.pxPerUnit < 1.5 ? "True arrow: too small to see" : "";
    }
  };

  // ---------------------------------------------------------------- the pictures
  const resizeHits = (): void => {
    hits.replaceChildren();
    if (S.scene !== "spin" || !spinResult || isFlat()) return;
    for (const pl of spinResult.places) {
      const b = el("button", { class: "fo-hit", type: "button", "aria-label": `Look at the ${SPIN_PLACES.find((x) => x.id === pl.id)!.name}` });
      b.style.cssText = `left:${pl.hit.x}px;top:${pl.hit.y}px;width:${Math.max(44, pl.hit.w)}px;height:${Math.max(44, pl.hit.h)}px`;
      b.addEventListener("click", () => setPlace(pl.id));
      hits.append(b);
    }
  };

  const draw = (): void => {
    if (!g2d) return;
    g2d.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    g2d.clearRect(0, 0, size.w, size.h);
    const box = size.box;
    const gravityPx = size.phone ? 50 : 100;
    insetRect = null;
    airHit.hidden = true;
    cards.hidden = true;
    key.hidden = true;
    if (S.scene === "spin") {
      if (isFlat()) {
        if (!flatPush() && S.discSpinning) S.discSpinning = false;
        if (flatPush()) {
          const rim = discK() * Math.PI * DISC_R_KM * 1000;
          const w = S.discSpinning ? omega() : 0;
          const ring = [0, 0.25, 0.5, 1].map((f) => discOutwardPush(w, rim * f));
          const r = drawFlatSlab(g2d, { x: box.x, y: box.y, w: box.w, h: box.h }, { mode: S.discSpinning ? "spinning" : "stationary", ringPush: ring, gravityPx, palette, font, stated: !S.discSpinning, dpr: size.dpr, magnify: S.magnify, place: S.place });
          key.hidden = false;
          keyText1.textContent = S.discSpinning ? "Arrows share one scale." : "One arrow: what the flat sources state.";
          keyText2.textContent = S.discSpinning && S.magnify && r.twinFactor > 1 ? `Dashed arrows: the push, magnified ${factorText(r.twinFactor)}.` : "";
          keyBar.style.width = `${Math.round(5 * r.pxPerUnit)}px`;
          if (S.discSpinning) insetRect = { x: box.x, y: box.y + box.h - (size.phone ? 150 : 190), w: size.phone ? 76 : 100, h: size.phone ? 40 : 56 };
        }
      } else {
        spinResult = drawSpinGlobe(g2d, { x: box.x, y: box.y, w: box.w - (size.phone ? 0 : 214), h: box.h }, { planet: planet(), omega: omega(), place: S.place, magnify: S.magnify, gravityPx, dpr: size.dpr, palette, font, reduced: reduced(), clockS });
        key.hidden = false;
        keyBar.style.width = `${Math.max(8, Math.round(spinResult.key.px))}px`;
        keyText1.textContent = `= ${spinResult.key.value} m/s\u00b2. Arrows share this scale.`;
        keyText2.textContent = twinKeyText(spinResult, S.magnify);
        cards.hidden = false;
        const cr = size.phone ? null : { x: box.x + box.w - 206, y: box.y };
        if (cr) { cards.style.left = `${cr.x}px`; cards.style.top = `${cr.y}px`; cards.classList.remove("is-ph"); } else cards.classList.add("is-ph");
        paintCards();
        resizeHits();
        insetRect = { x: box.x, y: box.y + box.h - (size.phone ? 150 : 190), w: size.phone ? 76 : 100, h: size.phone ? 40 : 56 };
      }
    } else if (S.scene === "move") {
      const ti = throwInputs();
      const f = throwFacts(ti);
      drawMotion(g2d, { x: box.x, y: box.y + 56, w: box.w, h: box.h - 56 }, { show: S.show, lambda: isFlat() && !(S.discSpinning && flatPush()) ? 1 : frame.lambda, progress: S.progress, throwIn: ti, flightS: f.flightS, apexM: f.apexM, palette, font, g: ti.g });
      insetRect = { x: box.x + box.w / 2 - 50, y: box.y - 8, w: 100, h: 56 };
    } else {
      const pad = { x: box.x, y: box.y - 8, w: box.w, h: box.h + 8 };
      if (S.airShow === "real" || isFlat()) {
        airLayout = drawRealAir(g2d, pad, { tab: S.graphTab, rangeKm: S.rangeKm, heightKm: S.heightKm, palette, font, toyCurve: null });
        airHit.hidden = false;
        const gr = airLayout.graph;
        airHit.style.cssText = `left:${gr.x}px;top:${gr.y}px;width:${gr.w}px;height:${gr.h}px`;
      } else {
        const half = pad.w * 0.42;
        const res = drawToy(g2d, { x: pad.x, y: pad.y, w: half, h: pad.h }, { col: toy, viewKm: S.zoomKm, palette, font, tier: toy.n });
        lastAbove = res.aboveShare;
        airLayout = drawRealAir(g2d, { x: pad.x + half + 10, y: pad.y, w: pad.w - half - 10, h: pad.h }, { tab: "pressure", rangeKm: 100, heightKm: S.heightKm, palette, font, toyCurve: toyParams() });
        airHit.hidden = false;
        const gr = airLayout.graph;
        airHit.style.cssText = `left:${gr.x}px;top:${gr.y}px;width:${gr.w}px;height:${gr.h}px`;
      }
    }
    // the inset: the globe on the globe model, the disc on the flat monopole and plane
    inset?.setKind(isFlat() ? "disc" : "globe");
    if (insetRect) {
      insetCap.hidden = false;
      insetCap.style.left = `${insetRect.x}px`;
      insetCap.style.top = `${insetRect.y + insetRect.h + 2}px`;
      insetCap.textContent = S.scene === "move" ? (frame.lambda < 0.5 ? "Turns once per 12 s" : "Held still") : "Seen from outside";
    } else insetCap.hidden = true;
  };

  // ---------------------------------------------------------------- state changes
  const markDirty = (): void => { dirty = true; };
  const refreshAll = (): void => {
    if (S.scene === "spin") { if (isFlat()) refreshFlatSpinReadouts(); else refreshSpinReadouts(); }
    if (S.scene === "move") refreshMoveReadouts();
    if (S.scene === "air") refreshAirReadouts();
    refreshSpinReadouts2();
    paintNotice();
    markDirty();
  };
  /** The spin readouts are in their section whichever scene is showing; keep them current. */
  const refreshSpinReadouts2 = (): void => { if (!isFlat() && S.scene !== "spin") refreshSpinReadouts(false); };

  const setScene = (s: Scene): void => {
    if (S.scene === s && root.dataset["scene"] === s) return;
    S.scene = s;
    root.dataset["scene"] = s;
    tabs.set(s);
    for (const sc of SCENES) panel.setSectionOpen?.(SECTION_OF[sc.id], sc.id === s);
    setStageChrome();
    refreshAll();
    paintFlatState();
  };
  const setPlace = (id: "eq" | "mid" | "pole"): void => { S.place = id; panel.update("fo-look", { value: id }); inset?.setPlace(id); refreshAll(); };
  const setStageChrome = (): void => {
    key.hidden = S.scene !== "spin";
    pauseBtn.hidden = !(S.scene === "move" || (S.scene === "air" && S.airShow === "toy") || (S.scene === "spin" && false));
    insetCap.hidden = true;
  };
  const syncSpinSliders = (): void => {
    panel.update("fo-spin-mult", { value: S.spinV });
    panel.update("fo-spin-day", { value: Math.max(0, Math.min(100, daySliderOfHours(mult() > 0 ? SIDEREAL_DAY_S / 3600 / mult() : DAY_HI_H))) });
  };
  const onPlanetChange = (): void => {
    resetToy(reduced());
    refreshAll();
  };

  // ---------------------------------------------------------------- the panel
  const custom = (id: string, label: string, node: HTMLElement): Control => ({ type: "custom", id, label, mount(host) { host.append(node); return { dispose() { node.remove(); } }; } });
  const refNote = el("p", { class: "hint" });
  const paintRefNote = (): void => {
    refNote.textContent = S.reference === "space"
      ? "Seen from outside: the ground and the cabin move along, and the ball goes with them in a long, shallow arc that the hand keeps up with."
      : "You ride along: the ball just goes up and down, the drink just falls.";
  };
  const spinNote = el("p", { class: "hint" });
  const paintSpinNote = (): void => {
    spinNote.textContent = isFlat()
      ? (flatPush() ? "Flat model: the disc is not turning unless you choose the what-if below. What the flat sources state is listed here." : "Flat model: no source gives a turn or an outward push on this map. What the flat sources state is listed here.")
      : "Globe model: what the numbers give. The push from the spin is a toy-planet sum, not a claim about any planet's shape.";
  };
  const tug = el("div", { class: "fo-tug", role: "img" });
  const paintTug = (): void => {
    const p = planet(), w = omega();
    const share = spinState(p, w, 0).share;
    const zoom = share > 0 ? factorText(snapZoom(0.7 / share)) : "";
    const zf = share > 0 ? snapZoom(0.7 / share) : 1;
    tug.setAttribute("aria-label", shareEq(share));
    tug.replaceChildren(
      el("span", { class: "fo-tug-l", text: "Gravity: the whole bar" }),
      el("span", { class: "fo-tug-bar" }, (() => { const b = el("span", { class: "fo-tug-share" }); b.style.width = "100%"; b.style.background = "rgba(243,238,226,.35)"; return b; })()),
      el("span", { class: "fo-tug-l", text: `The share the spin cancels at the equator: ${shareEq(share)}` }),
      el("span", { class: "fo-tug-bar" }, (() => { const b = el("span", { class: "fo-tug-share" }); b.style.width = `max(2px, ${(share * 100).toFixed(3)}%)`; return b; })()),
      ...(zf > 1 ? [el("span", { class: "fo-tug-l is-zoom", text: `Zoomed ${zoom}` }), el("span", { class: "fo-tug-bar is-zoom" }, (() => { const b = el("span", { class: "fo-tug-share" }); b.style.width = `max(2px, ${Math.min(100, share * zf * 100).toFixed(2)}%)`; return b; })())] : []),
    );
  };
  /** The largest 1, 2 or 5 times a power of ten that is at most x (the zoom of the tug-of-war share, so the zoomed bar fits). */
  const snapZoom = (x: number): number => { if (!(x > 1)) return 1; const e = Math.floor(Math.log10(x)); const b = 10 ** e; for (const m of [5, 2, 1]) if (m * b <= x) return m * b; return b; };
  const refreshTug = (): void => paintTug();

  const row = (id: string, label: string, tone: "default" | "model-globe" | "model-flat" | "observed" = "model-globe"): Control => ({ type: "readout", id, label, value: "\u2026", tone });

  const sections = (): PanelSection[] => [
    {
      id: "fo-spin",
      title: "Spin",
      icon: "orbit",
      collapsible: true,
      defaultOpen: true,
      onToggle: (open) => { if (open) setScene("spin"); },
      controls: [
        custom("fo-spin-note", "About this picture", spinNote),
        custom("fo-flat-state", "What the flat sources state", stateHost),
        { type: "segmented", id: "fo-disc", label: "Disc", value: S.discSpinning ? "spin" : "stat", options: [{ value: "stat", label: "Stationary" }, { value: "spin", label: "Spinning (what if)" }], onChange: (v) => { S.discSpinning = v === "spin"; refreshAll(); } },
        { type: "segmented", id: "fo-look", label: "Look at", value: S.place, options: SPIN_PLACES.map((p) => ({ value: p.id, label: p.name })), onChange: (v) => setPlace(v as "eq" | "mid" | "pole"), hint: "Or tap a person on the picture." },
        { type: "segmented", id: "fo-spinby", label: "Set the spin by", value: S.spinBy, options: [{ value: "speed", label: "Speed" }, { value: "day", label: "Length of the day" }], onChange: (v) => { S.spinBy = v === "day" ? "day" : "speed"; panel.update("fo-spin-mult", { hidden: S.spinBy === "day" }); panel.update("fo-spin-day", { hidden: S.spinBy !== "day" }); syncSpinSliders(); } },
        {
          type: "slider", id: "fo-spin-mult", label: "Spin speed", min: 0, max: 100, step: 0.5, value: S.spinV,
          format: (v) => `${multText(multOfSpinSlider(v))} today`, shortFormat: (v) => multText(multOfSpinSlider(v)),
          marks: [{ value: 0, label: "Stopped" }, { value: spinSliderOfMult(1), label: "Today", emphasis: true }], snapWithin: 2,
          hint: "Today is 1\u00d7. Lift-off is 17.0\u00d7 on this planet.",
          onChange: (v) => { S.spinV = v; syncSpinSliders(); refreshTug(); refreshAll(); },
        },
        {
          type: "slider", id: "fo-spin-day", label: "Length of the day", min: 0, max: 100, step: 0.5, value: daySliderOfHours(SIDEREAL_DAY_S / 3600),
          format: (v) => dayLengthText(dayHoursOfSlider(v) * 3600), shortFormat: (v) => dayLengthText(dayHoursOfSlider(v) * 3600),
          marks: [{ value: daySliderOfHours(SIDEREAL_DAY_S / 3600), label: "Today", emphasis: true }], snapWithin: 2,
          onChange: (v) => { S.spinV = spinSliderOfMult(SIDEREAL_DAY_S / 3600 / dayHoursOfSlider(v)); panel.update("fo-spin-mult", { value: S.spinV }); refreshTug(); refreshAll(); },
        },
        { type: "button", id: "fo-liftoff", label: "Set the spin to lift-off", variant: "secondary", onClick: () => { S.spinV = spinSliderOfMult(Math.min(MAX_SPIN, criticalSpinMultiple(planet()))); syncSpinSliders(); refreshTug(); refreshAll(); } },
        {
          type: "slider", id: "fo-grav", label: "Gravity (the planet's mass)", min: 0, max: 100, step: 0.5, value: S.massV,
          format: (v) => multText(massOfSlider(v)), shortFormat: (v) => multText(massOfSlider(v)),
          marks: [{ value: 0, label: "0.1\u00d7" }, { value: 50, label: "Earth", emphasis: true }, { value: 100, label: "10\u00d7" }], snapWithin: 2,
          onChange: (v) => { S.massV = v; onPlanetChange(); refreshTug(); },
        },
        {
          type: "slider", id: "fo-size", label: "Planet size", min: 0, max: 100, step: 0.5, value: S.sizeV,
          format: (v) => multText(sizeOfSlider(v)), shortFormat: (v) => multText(sizeOfSlider(v)),
          marks: [{ value: 0, label: "\u00bc\u00d7" }, { value: 50, label: "Earth", emphasis: true }, { value: 100, label: "4\u00d7" }], snapWithin: 2,
          onChange: (v) => { S.sizeV = v; onPlanetChange(); refreshTug(); },
        },
        { type: "toggle", id: "fo-magnify", label: "Magnify the push", value: S.magnify, hint: "Adds a dashed twin of the push at a stated factor. The true arrow is always drawn beside it.", onChange: (v) => { S.magnify = v; refreshAll(); } },
        { type: "button", id: "fo-reset", label: "Back to Earth's numbers", variant: "secondary", onClick: () => { S.spinV = spinSliderOfMult(1); S.massV = 50; S.sizeV = 50; panel.update("fo-grav", { value: 50 }); panel.update("fo-size", { value: 50 }); syncSpinSliders(); onPlanetChange(); refreshTug(); } },
        custom("fo-tug", "The tug of war", tug),
        row("fo-r-day", "Length of the day"),
        row("fo-r-speed", "Speed at the equator"),
        row("fo-r-light", "How much lighter at the equator"),
        row("fo-r-share", "Share of gravity the spin cancels"),
        row("fo-r-crit", "The critical day: loose things just float"),
        row("fo-r-ratio", "Today as a share of the critical spin"),
        row("fo-r-lift", "Where loose things lift off"),
        row("fo-r-lean", "How far a plumb line leans"),
        row("fo-f-rim", "Push at the rim (the what-if)", "model-flat"),
        row("fo-f-grip", "Grip needed to stay put", "model-flat"),
        row("fo-f-slide", "The day at which things at the rim slide", "model-flat"),
        row("fo-f-speed", "Speed of the rim", "model-flat"),
      ],
    },
    {
      id: "fo-move",
      title: "Moving with the Earth",
      icon: "swap",
      collapsible: true,
      defaultOpen: false,
      onToggle: (open) => { if (open) setScene("move"); },
      controls: [
        { type: "segmented", id: "fo-ref", label: "Reference", value: S.reference, options: [{ value: "space", label: "Space" }, { value: "earth", label: "Earth" }], onChange: (v) => { S.reference = v === "space" ? "space" : "earth"; frame.set(S.reference === "space" ? 0 : 1, reduced()); paintRefNote(); refreshAll(); } },
        custom("fo-ref-note", "About this reference", refNote),
        { type: "segmented", id: "fo-show", label: "Show", value: S.show, options: [{ value: "both", label: "Both" }, { value: "cabin", label: "Aircraft cabin" }, { value: "ground", label: "The ground" }], onChange: (v) => { S.show = v as typeof S.show; refreshAll(); } },
        { type: "slider", id: "fo-m-u", label: "Throw speed (the ball)", min: 3, max: 30, step: 1, value: S.throwU, format: (v) => `${Math.round(v)} m/s`, shortFormat: (v) => `${Math.round(v)} m/s`, marks: [{ value: 3, label: "3" }, { value: 10, label: "10", emphasis: true }, { value: 30, label: "30 m/s" }], snapWithin: 1, hint: "How fast it leaves your hand, straight up.", onChange: (v) => { S.throwU = v; refreshAll(); } },
        { type: "slider", id: "fo-m-lat", label: "Latitude", min: 0, max: 90, step: 1, value: S.throwLat, format: (v) => `${Math.round(v)}\u00b0`, shortFormat: (v) => `${Math.round(v)}\u00b0`, marks: [{ value: 0, label: "Equator", emphasis: true }, { value: 34, label: "Sydney" }, { value: 90, label: "Pole" }], snapWithin: 2, hint: "Where you throw it. The ground's speed is \u03c9 R cos \u03c6.", onChange: (v) => { S.throwLat = v; refreshAll(); } },
        { type: "button", id: "fo-m-go", label: "Throw the ball and pour the drink", variant: "primary", icon: "play", onClick: () => { if (reduced()) { S.progress = S.progress >= 1 ? 0 : 1; panel.update("fo-m-time", { value: S.progress * 100 }); } else { S.progress = 0; S.playing = true; S.paused = false; } refreshAll(); } },
        { type: "slider", id: "fo-m-time", label: "Time", min: 0, max: 100, step: 1, value: 0, format: (v) => `${sig((v / 100) * throwFacts(throwInputs()).flightS, 2)} s`, shortFormat: (v) => `${sig((v / 100) * throwFacts(throwInputs()).flightS, 2)} s`, onChange: (v) => { S.progress = v / 100; S.playing = false; markDirty(); } },
        row("fo-m-flight", "Flight time"),
        row("fo-m-speed", "How fast the ground moves"),
        row("fo-m-drift", "Where the ball lands"),
        row("fo-m-bend", "The ground's bend away from straight"),
        row("fo-m-turn", "The Earth's turn, felt as an acceleration", "model-globe"),
        row("fo-m-orbit", "The Earth round the Sun", "observed"),
        row("fo-m-lift", "A lift starting", "observed"),
        row("fo-m-car", "A car, 0 to 100 km/h in 9.3 s", "observed"),
        row("fo-m-g", "Gravity (standard)", "observed"),
      ],
    },
    {
      id: "fo-air",
      title: "The air",
      icon: "wind",
      collapsible: true,
      defaultOpen: false,
      onToggle: (open) => { if (open) setScene("air"); },
      controls: [
        { type: "segmented", id: "fo-air-show", label: "Show", value: S.airShow, options: [{ value: "real", label: "Real air" }, { value: "toy", label: "Toy air" }], onChange: (v) => { S.airShow = v === "toy" ? "toy" : "real"; setStageChrome(); refreshAll(); } },
        { type: "segmented", id: "fo-air-graph", label: "Graph", value: S.graphTab, options: [{ value: "pressure", label: "Pressure and density" }, { value: "gravity", label: "Gravity" }], onChange: (v) => { S.graphTab = v === "gravity" ? "gravity" : "pressure"; refreshAll(); }, hint: "Pressure on a log axis; gravity on a linear one, to 450 km." },
        { type: "segmented", id: "fo-air-range", label: "Height range", value: String(S.rangeKm), options: [{ value: "100", label: `Up to ${kmText(100)}` }, { value: "20", label: `Low air, ${kmText(20)}` }], onChange: (v) => { S.rangeKm = Number(v); S.heightKm = Math.min(S.heightKm, S.rangeKm); panel.update("fo-air-h", { value: S.heightKm }); refreshAll(); } },
        { type: "slider", id: "fo-air-h", label: "Height", min: 0, max: 100, step: 0.5, value: S.heightKm, format: (v) => kmText(v), shortFormat: (v) => kmText(v), marks: [{ value: 0, label: "0" }, { value: 50, label: kmText(50) }, { value: 100, label: kmText(100) }], snapWithin: 1, hint: "Drag, or tap a place on the graph.", onChange: (v) => { S.heightKm = v; refreshAll(); } },
        { type: "slider", id: "fo-temp", label: "Temperature (toy)", min: 150, max: 3000, step: 10, value: S.tempK, format: (v) => `${Math.round(v)} K`, shortFormat: (v) => `${Math.round(v)} K`, marks: [{ value: 220, label: "220" }, { value: 288, label: "288", emphasis: true }, { value: 373, label: "373 K" }], snapWithin: 8, hint: "Warmer air moves faster, so it spreads higher.", onChange: (v) => { S.tempK = v; resetToy(reduced()); refreshAll(); } },
        { type: "segmented", id: "fo-zoom", label: "Picture height (toy)", value: String(S.zoomKm), options: ZOOMS.map((z) => ({ value: String(z), label: kmText(z) })), onChange: (v) => { S.zoomKm = Number(v); markDirty(); }, hint: "Zoom out to see where the air goes when gravity is weak or the air is hot." },
        { type: "button", id: "fo-toy-play", label: "Pause the toy", variant: "secondary", icon: "pause", onClick: () => { S.toyPlaying = !S.toyPlaying; panel.update("fo-toy-play", { label: S.toyPlaying ? "Pause the toy" : "Play the toy" }); } },
        row("fo-a-height", "Height"),
        row("fo-a-p", "Air pressure here", "observed"),
        row("fo-a-d", "Air density here", "observed"),
        row("fo-a-g", "Gravity here", "model-globe"),
        row("fo-a-half", "Pressure halves about every", "observed"),
        row("fo-t-h", "The toy's scale height", "model-globe"),
        row("fo-t-esc", "Chance a molecule launched from the ground escapes", "model-globe"),
        row("fo-t-speed", "A typical molecule, and the escape speed", "model-globe"),
        row("fo-t-above", "How much of the toy air is above the picture", "model-globe"),
        row("fo-t-lapse", "The toy's time-lapse", "model-globe"),
        { type: "note", id: "fo-toy-note", label: "About the toy", text: "A toy: one gas at one temperature, no wind, no weather, no layers. The real atmosphere's temperature changes with height (the graph)." },
      ],
    },
    discSection(state, panel, {}),
    flatMapSelectorSection(state),
  ];

  // ---------------------------------------------------------------- events
  pauseBtn.addEventListener("click", () => {
    S.paused = !S.paused;
    pauseBtn.setAttribute("aria-pressed", String(S.paused));
    pauseBtn.setAttribute("aria-label", S.paused ? "Resume the motion" : "Pause the motion");
    pauseBtn.textContent = S.paused ? "\u25b6" : "\u275a\u275a";
  });
  const heightFromPointer = (ev: PointerEvent): void => {
    const gr = airLayout?.graph;
    if (!gr) return;
    const rect = airHit.getBoundingClientRect();
    const t = 1 - (ev.clientY - rect.top) / rect.height;
    const top = S.graphTab === "gravity" ? 450 : S.rangeKm;
    S.heightKm = Math.max(0, Math.min(S.graphTab === "gravity" ? 100 : S.rangeKm, t * top));
    panel.update("fo-air-h", { value: S.heightKm });
    refreshAll();
  };
  airHit.addEventListener("pointerdown", (ev) => { airHit.setPointerCapture(ev.pointerId); heightFromPointer(ev); });
  airHit.addEventListener("pointermove", (ev) => { if (airHit.hasPointerCapture(ev.pointerId)) heightFromPointer(ev); });
  airHit.addEventListener("keydown", (ev) => {
    const d = ev.key === "ArrowUp" ? 1 : ev.key === "ArrowDown" ? -1 : 0;
    if (!d) return;
    ev.preventDefault();
    S.heightKm = Math.max(0, Math.min(S.rangeKm, S.heightKm + d * (ev.shiftKey ? 5 : 1)));
    panel.update("fo-air-h", { value: S.heightKm });
    refreshAll();
  });
  const onResize = (): void => { size.w = 0; measure(); };
  window.addEventListener("resize", onResize);
  scope.onDispose(() => window.removeEventListener("resize", onResize));
  scope.onDispose(state.subscribe((n, p) => {
    if (n.model !== p.model || n.flat.model !== p.flat.model || n.reducedMotion !== p.reducedMotion || n.flat.matchLatDeg !== p.flat.matchLatDeg) {
      if (n.reducedMotion !== p.reducedMotion) frame.set(S.reference === "space" ? 0 : 1, reduced());
      if (!flatPush() && S.discSpinning) { S.discSpinning = false; panel.update("fo-disc", { value: "stat" }); }
      paintFlatState();
      paintSpinNote();
      const flat = n.model === "flat";
      panel.update("fo-disc", { hidden: !(flat && flatPush()) });
      for (const id of ["fo-look", "fo-spinby", "fo-spin-mult", "fo-spin-day", "fo-liftoff", "fo-grav", "fo-size", "fo-r-day", "fo-r-speed", "fo-r-light", "fo-r-share", "fo-r-crit", "fo-r-ratio", "fo-r-lift", "fo-r-lean", "fo-reset", "fo-tug"]) panel.update(id, { hidden: flat });
      for (const id of ["fo-f-rim", "fo-f-grip", "fo-f-slide", "fo-f-speed"]) panel.update(id, { hidden: !(flat && flatPush() && S.discSpinning) });
      panel.update("fo-air-show", { hidden: flat });
      panel.update("fo-ref", { disabled: flat && !(S.discSpinning && flatPush()) });
      if (flat) { S.airShow = "real"; panel.update("fo-air-show", { value: "real" }); }
      setStageChrome();
      refreshAll();
    }
  }));

  // ---------------------------------------------------------------- the inset
  const mountInset = (): void => {
    inset = createGlobeInset({ fill: "#1d3556", line: cssColour("--model-globe", "#8DB6DD"), marker: cssColour("--ivory-100", "#F3EEE2"), chosen: cssColour("--sun", "#F2C36B") });
    inset.setPlace(S.place);
    const handle = stage.addInset({ scene: inset.scene, camera: inset.camera, rect: () => (insetRect && inset ? { x: insetRect.x, y: insetRect.y, w: insetRect.w, h: insetRect.h } : null) });
    scope.onDispose(() => { handle.dispose(); inset?.dispose(); });
    return void handle;
  };

  return {
    sections,
    async enter() {
      palette = { globe: cssColour("--model-globe", DEFAULT_PALETTE.globe), flat: cssColour("--model-flat", DEFAULT_PALETTE.flat), ivory: cssColour("--ivory-100", DEFAULT_PALETTE.ivory), ivoryDim: cssColour("--ivory-300", DEFAULT_PALETTE.ivoryDim), line: DEFAULT_PALETTE.line, ink: DEFAULT_PALETTE.ink, sun: cssColour("--sun", DEFAULT_PALETTE.sun) };
      font = getComputedStyle(document.body).fontFamily || font;
      stage.setPinVisible?.(false);
      stage.setMainPassEnabled?.(false);
      const before = state.get();
      scope.onDispose(() => { stage.setPinVisible?.(true); stage.setMainPassEnabled?.(true); state.set({ compare: before.compare ?? false, view: before.view }); });
      state.set({ compare: false, view: "outside", pickMode: false });
      scope.onDispose(state.subscribe((nx) => { if (nx.view !== "outside") state.set({ view: "outside" }); }));
      mountInset();
      if (import.meta.env?.DEV) { (window as unknown as Record<string, unknown>)["__flyoff"] = { S, toy, frame }; scope.onDispose(() => { delete (window as unknown as Record<string, unknown>)["__flyoff"]; }); }
      root.dataset["scene"] = "";
      measure();
      refreshTug();
      paintFlatState();
      paintSpinNote();
      paintRefNote();
      panel.update("fo-disc", { hidden: !(isFlat() && flatPush()) });
      for (const id of ["fo-f-rim", "fo-f-grip", "fo-f-slide", "fo-f-speed"]) panel.update(id, { hidden: true });
      panel.update("fo-spin-day", { hidden: true });
      panel.update("fo-air-show", { hidden: isFlat() });
      setScene("spin");
      panel.setSectionOpen?.("model", false);
      requestAnimationFrame(() => panel.setSectionOpen?.("model", false)); // the design keeps Model and view closed: one picture and its own section
    },
    update(f: FrameInfo) {
      const dt = Math.min(0.05, f.dt);
      clockS += dt;
      measure();
      let moving = false;
      if (frame.tick(dt)) { moving = true; }
      if (S.scene === "move" && S.playing && !S.paused) {
        const flight = flightTimeS(throwInputs().u, throwInputs().g);
        S.progress = Math.min(1, S.progress + dt / Math.max(0.2, flight));
        panel.update("fo-m-time", { value: S.progress * 100 });
        if (S.progress >= 1) S.playing = false;
        moving = true;
      }
      if (S.scene === "air" && S.airShow === "toy" && !isFlat() && S.toyPlaying && !S.paused && !reduced()) {
        toy.advance(dt * timeLapseFactor(toy.flightTimeS), 8);
        moving = true;
        refreshAirReadoutsThrottled();
      }
      // the inset turns in Space (one turn per 12 s) and holds still in Earth
      if (inset) {
        if (frame.lambda < 0.999 && S.scene === "move" && !S.paused) { turn += (dt / 12) * 2 * Math.PI * (1 - frame.lambda); moving = true; }
        else if (S.scene === "spin" && isFlat() && S.discSpinning && !S.paused && !reduced()) { turn += (dt / 12) * 2 * Math.PI; moving = true; }
        inset.setTurn(turn);
      }
      const half = lifts();
      if ((S.scene === "spin" && !isFlat() && half !== null && !reduced()) || moving || dirty) {
        draw();
        dirty = false;
      }
    },
    exit() {},
    dispose() {
      stage.setPinVisible?.(true);
      stage.setMainPassEnabled?.(true);
    },
  };

  function refreshAirReadoutsThrottled(): void {
    airTick += 1;
    if (airTick % 12 === 0) refreshAirReadouts();
  }
}
let airTick = 0;

const demo: DemoModule = { meta, create };
export default demo;
void DEG;
