import * as THREE from "three";
import type { FrameInfo, SharedState, Store } from "../contracts/app";
import type { FlatModelId } from "../contracts/core";
import type { SkyCoreApi } from "../contracts/core";
import type { Stage } from "../engine/stage";
import { el } from "../ui/dom";
import { icon } from "../ui/icons";
import { centrePxPerDeg } from "../core/lens";
import { fmtLocal } from "./shared";
import { matchLatText } from "../ui/discScaleControl";
import { FLAT_MAP_WHAT_IF, METHODS_FLAT_MAPS_HREF, flatMapName } from "../ui/flatMapControl";
import { FLAT_MODULE_BODIES, type FlatModuleId } from "../core/flat-model-support";
import { stageNotice } from "./flatGate";
import { DISC_MATCH_LAT_DEFAULT_DEG, isDefaultMatchLat, clampMatchLat } from "../core/disc-scale";
import type { LookLock } from "./lookLock";

// The observer HUD (Aditya's frames): a compass tape along the top, an altitude ruler down the left that follows the real lens, a card that
// says where you are looking, and a look bar for jumping to N, E, S, W and straight up. All plain HTML over the canvas; text goes in
// through textContent only. Positions come from the active camera each frame, so the ruler is true to the picture.

const DEG = Math.PI / 180;
const CARD = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const cardinal = (az: number): string => CARD[Math.round((((az % 360) + 360) % 360) / 45) % 8]!;
const WORDS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
const cardinalWord = (az: number): string => WORDS[Math.round((((az % 360) + 360) % 360) / 45) % 8]!;

export interface Hud {
  top: HTMLElement;
  /** The stage's one notice for what this screen does not draw on the flat map showing (Aditya, flat-states FIG 3); hidden when there is none. */
  note: HTMLElement;
  observer: HTMLElement;
  update(f: FrameInfo): void;
}

export function buildHud(opts: { title: string; moduleId?: string; stage: Stage; state: Store<SharedState>; core: SkyCoreApi; lock?: LookLock; onBack(): void }): Hud {
  const { stage, state, core } = opts;

  // ---- top-left: back and the place
  const back = el("button", { class: "btn btn-secondary hud-back", type: "button" }, icon("back", 18), "Menu");
  back.addEventListener("click", opts.onBack);
  const place = el("span", { class: "chip" }, el("span", { class: "tone-dot", "aria-hidden": "true" }), el("span", { class: "chip-text" }), el("span", { class: "ds-pilltag", hidden: "" }));
  // D67: a flat map that no source lays out is a what-if as a whole, so the stage says so for as long as it is shown (the monopole shows none)
  const whatIf = el("span", { class: "fm-chip is-whatif" });
  const whatIfLink = el("a", { class: "fm-stage-chip", href: METHODS_FLAT_MAPS_HREF, hidden: "" }, whatIf);
  const top = el("div", { class: "hud-top" }, back, place, whatIfLink);
  top.setAttribute("aria-label", `${opts.title} status`);
  const dotEl = place.querySelector(".tone-dot") as HTMLElement;
  const placeText = place.querySelector(".chip-text") as HTMLElement;
  // ARCHITECTURE 6.10 / Aditya: while the flat model is on and the disc is not the standard map, the pill says so, so a screenshot or a shared link shows the assumption
  const discTag = place.querySelector(".ds-pilltag") as HTMLElement;

  // ---- the stage's notice for bodies this screen does not draw on this map
  const noteText = el("span", {});
  const note = el("div", { class: "fm-st-note", role: "status", hidden: "" }, el("span", { class: "fm-chip is-none", text: "Doesn\u2019t say" }), noteText);
  const moduleBodies = opts.moduleId && opts.moduleId in FLAT_MODULE_BODIES ? FLAT_MODULE_BODIES[opts.moduleId as FlatModuleId] : null;

  // ---- compass tape
  // The scale is the lens's own: pixels per degree at the centre of the picture (core/lens.ts centrePxPerDeg), so a degree on the tape is a
  // degree in the picture at every lens. A small pool of ticks is laid out round the facing direction each frame; the spacing of ticks and
  // labels follows the scale, so there are always readable numbers whether the lens is 10 or 180 degrees wide.
  const track = el("div", { class: "tape-track", "aria-hidden": "true" });
  const POOL = 96;
  const pool: Array<{ tick: HTMLElement; label: HTMLElement }> = [];
  for (let i = 0; i < POOL; i++) {
    const tick = el("span", { class: "tape-tick" });
    const label = el("span", { class: "tape-label" });
    tick.hidden = true;
    label.hidden = true;
    track.append(tick, label);
    pool.push({ tick, label });
  }
  const STEPS = [1, 5, 15, 45, 90];
  let tapeW = 560;
  const layoutTape = (az: number, ppd: number): void => {
    const tickStep = STEPS.find((st) => st * ppd >= 14) ?? 90;
    const labelStep = STEPS.find((st) => st >= tickStep && st * ppd >= 56) ?? 90;
    const half = tapeW / 2 / ppd + labelStep;
    const first = Math.ceil((az - half) / tickStep) * tickStep;
    let i = 0;
    for (let d = first; d <= az + half && i < POOL; d += tickStep, i++) {
      const n = ((Math.round(d) % 360) + 360) % 360;
      const { tick, label } = pool[i]!;
      const x = `${((d - az) * ppd).toFixed(1)}px`;
      const isLabel = n % labelStep === 0;
      const card = n % 90 === 0;
      tick.hidden = false;
      tick.className = `tape-tick${isLabel ? " is-major" : ""}${card ? " is-card" : ""}`;
      tick.style.setProperty("--x", x);
      label.hidden = !isLabel;
      if (isLabel) {
        label.className = `tape-label${n % 45 === 0 ? " is-card" : ""}`;
        label.style.setProperty("--x", x);
        const text = n % 45 === 0 ? CARD[n / 45]! : String(n);
        if (label.textContent !== text) label.textContent = text;
      }
    }
    for (; i < POOL; i++) {
      pool[i]!.tick.hidden = true;
      pool[i]!.label.hidden = true;
    }
  };
  const tape = el("div", { class: "tape glass", role: "img", "aria-label": "Compass" }, track, el("span", { class: "tape-needle", "aria-hidden": "true" }));
  tape.hidden = true;

  // ---- altitude ruler
  const ruler = el("div", { class: "ruler", "aria-hidden": "true" });
  const rulerLine = el("span", { class: "ruler-line" });
  ruler.append(rulerLine);
  const marks: Array<{ alt: number; node: HTMLElement }> = [];
  for (let a = 0; a <= 80; a += 10) {
    const node = el("span", { class: "ruler-mark" }, el("span", { class: "ruler-num", text: `${a}°` }));
    ruler.append(node);
    marks.push({ alt: a, node });
  }
  const poleText = el("span", { class: "ruler-pole-text" });
  const pole = el("span", { class: "ruler-pole" }, el("span", { class: "ruler-pole-line" }), poleText);
  // the bi-polar map has a second centre (the other hemisphere's); the rectangle has none (D69, D70)
  const poleText2 = el("span", { class: "ruler-pole-text" });
  const pole2 = el("span", { class: "ruler-pole", hidden: "" }, el("span", { class: "ruler-pole-line" }), poleText2);
  ruler.append(pole, pole2);
  ruler.hidden = true;

  // ---- readout card
  const rows = new Map<string, HTMLElement>();
  const card = el("div", { class: "lookcard glass" }, el("p", { class: "lookcard-title", text: "Where you are looking" }));
  for (const [k, label] of [["place", "Place"], ["facing", "Facing"], ["alt", "Altitude"], ["time", "Local time"]] as const) {
    const v = el("span", { class: "lookcard-val" });
    rows.set(k, v);
    card.append(el("div", { class: "lookcard-row" }, el("span", { class: "lookcard-key", text: label }), v));
  }
  card.hidden = true;

  // ---- look bar
  const bar = el("div", { class: "lookbar glass", role: "group", "aria-label": "Look direction" });
  const btns: Array<{ az: number | null; node: HTMLButtonElement }> = [];
  for (const [label, az, ic] of [["N", 0, "↑"], ["E", 90, "→"], ["S", 180, "↓"], ["W", 270, "←"], ["Up", null, "↥"]] as const) {
    const b = el("button", { class: "lookbar-btn", type: "button", "aria-pressed": "false", "aria-label": az === null ? "Look straight up" : `Look ${["north", "east", "south", "west"][az / 90]}` }, el("span", { class: "lookbar-arrow", "aria-hidden": "true", text: ic }), label);
    b.addEventListener("click", () => {
      const s = state.get();
      state.set({ look: az === null ? { ...s.look, altDeg: 80 } : { ...s.look, azDeg: az, altDeg: s.look.altDeg > 70 ? 28 : s.look.altDeg } });
    });
    bar.append(b);
    btns.push({ az, node: b });
  }
  // the lock-on chip (round 3 item 1): shown only when the open demo has a body to lock on to; a drag or any preset above releases it
  const lock = opts.lock;
  const lockLabel = el("span", { class: "lookbar-label" });
  const lockSub = el("span", { class: "lookbar-sub" });
  const lockBtn = el("button", { class: "lookbar-btn lookbar-lock", type: "button", "aria-pressed": "false" }, el("span", { class: "lookbar-arrow", "aria-hidden": "true", text: "\u25CE" }), lockLabel, lockSub);
  lockBtn.hidden = true;
  lockBtn.addEventListener("click", () => lock?.lock());
  bar.append(lockBtn);
  let lockKey = "";
  bar.hidden = true;
  const hint = el("p", { class: "hud-hint", text: "Drag to look around · Scroll to zoom" });
  hint.hidden = true;

  const observer = el("div", { class: "hud-observer" }, tape, ruler, card, bar, hint);

  const v = new THREE.Vector3();
  let last = 0;
  let lastKey = "";
  let lastMeasure = 0;
  return {
    top,
    note,
    observer,
    update(f) {
      const s = f.state;
      const now = performance.now();
      const isObs = f.mode === "observer";
      for (const n of [tape, ruler, card, bar, hint]) n.hidden = !isObs;
      if (lock) {
        const key = `${lock.available}|${lock.label}|${lock.engaged}|${lock.belowHorizon}`;
        if (key !== lockKey) {
          lockKey = key;
          lockBtn.hidden = !lock.available;
          lockLabel.textContent = lock.label;
          lockSub.textContent = lock.engaged ? (lock.belowHorizon ? "below horizon" : "locked") : "";
          lockBtn.setAttribute("aria-pressed", String(lock.engaged));
          lockBtn.classList.toggle("is-on", lock.engaged);
          lockBtn.classList.toggle("is-below", lock.engaged && lock.belowHorizon);
          lockBtn.setAttribute("aria-label", lock.engaged ? `${lock.label}: view locked on it${lock.belowHorizon ? ", below the horizon" : ""}. Drag to look elsewhere.` : `Lock the view on the ${lock.label}`);
        }
      }
      if (now - last > 100) {
        last = now;
        const flat = f.morph >= 0.5;
        const lat = clampMatchLat(s.flat.matchLatDeg ?? DISC_MATCH_LAT_DEFAULT_DEG);
        const tag = flat && !isDefaultMatchLat(lat) ? `Disc scale: ${matchLatText(lat)}` : "";
        const mapId = flat && stage.flatMap !== null ? (stage.flatMap.id as FlatModelId) : "monopole";
        const key = `${isObs ? cardinalWord(s.look.azDeg) : "outside"}|${flat}|${tag}|${mapId}`;
        if (key !== lastKey) {
          lastKey = key;
          discTag.textContent = tag;
          discTag.hidden = tag === "";
          placeText.textContent = `${flat ? (mapId === "monopole" ? "Flat model" : `Flat model · ${flatMapName(mapId)}`) : "Globe model"} · ${isObs ? `looking ${cardinalWord(s.look.azDeg)}` : "outside view"}`;
          const wi = FLAT_MAP_WHAT_IF[mapId];
          whatIfLink.hidden = wi === null;
          whatIf.textContent = wi?.chip ?? "";
          whatIfLink.title = wi?.detail ?? "";
          dotEl.className = `tone-dot ${flat ? "tone-model-flat" : "tone-model-globe"}`;
          const text = flat && moduleBodies ? stageNotice(mapId, moduleBodies) : null;
          note.hidden = text === null;
          note.classList.toggle("is-observer", isObs);
          noteText.textContent = text ?? "";
        }
        if (isObs) {
          const az = ((s.look.azDeg % 360) + 360) % 360;
          rows.get("place")!.textContent = `${s.place.name}  ${Math.abs(s.place.lat).toFixed(1)}° ${s.place.lat >= 0 ? "N" : "S"}`;
          rows.get("facing")!.textContent = `${Math.round(az)}° ${cardinal(az)}`;
          rows.get("alt")!.textContent = `${Math.round(s.look.altDeg)}°`;
          rows.get("time")!.textContent = fmtLocal(f.epochMs, s.place.timezone, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
          for (const b of btns) {
            const on = b.az !== null ? Math.abs(((az - b.az + 540) % 360) - 180) < 45 && s.look.altDeg < 70 : s.look.altDeg >= 70;
            b.node.setAttribute("aria-pressed", String(on));
            b.node.classList.toggle("is-on", on);
          }
          tape.setAttribute("aria-label", `Compass, facing ${Math.round(az)} degrees ${cardinal(az)}`);
        }
      }
      if (!isObs) return;
      // tape: laid out round the facing direction, at the lens's own scale
      const az = stage.cam.look.az;
      if (now - lastMeasure > 500) {
        lastMeasure = now;
        tapeW = tape.clientWidth || tapeW;
      }
      layoutTape(az, centrePxPerDeg(stage.lensHFov, window.innerWidth));
      // ruler: each altitude is placed where the lens really draws it, looking along the current azimuth
      const H = window.innerHeight;
      const azr = stage.cam.look.az * DEG;
      const place1 = (alt: number, node: HTMLElement): boolean => {
        const a = alt * DEG;
        v.set(Math.sin(azr) * Math.cos(a), Math.sin(a), -Math.cos(azr) * Math.cos(a)).multiplyScalar(10);
        const front = stage.projectToNdc(v, v); // the lens's own mapping, fisheye included
        const y = (-v.y * 0.5 + 0.5) * H;
        const ok = front && y > 84 && y < H - 190;
        node.hidden = !ok;
        if (ok) node.style.transform = `translateY(${y.toFixed(1)}px)`;
        return ok;
      };
      for (const m of marks) place1(m.alt, m.node);
      const flat = f.morph >= 0.5;
      // the flat pivots as this map has them (core.flatAxes): one centre (monopole, plane), two (bi-polar: the observer's own hemisphere's first), none (the rectangle)
      const axes = flat ? core.flatAxes(s.place, s.flat) : [];
      const own = axes.length === 2 && s.place.lat < 0 ? axes[1]! : axes[0];
      const other = axes.length === 2 ? (own === axes[0] ? axes[1]! : axes[0]!) : null;
      const poleAlt = flat ? (own ? own.view.altDeg : null) : Math.abs(s.place.lat);
      if (poleAlt === null) {
        pole.hidden = true;
      } else {
        const two = axes.length === 2;
        poleText.textContent = flat ? `${two ? (own!.pole === "north" ? "North centre" : "South centre") : "Centre of the circles"}, ${poleAlt.toFixed(1)}°` : `Pole = your latitude, ${poleAlt.toFixed(1)}°`;
        pole.classList.toggle("tone-model-flat", flat);
        pole.classList.toggle("tone-model-globe", !flat);
        place1(poleAlt, pole);
      }
      if (other) {
        poleText2.textContent = `${other.pole === "north" ? "North centre" : "South centre"}, ${other.view.altDeg.toFixed(1)}°`;
        pole2.classList.add("tone-model-flat");
        place1(other.view.altDeg, pole2);
      } else pole2.hidden = true;
    },
  };
}
