import * as THREE from "three";
import type { FrameInfo, SharedState, Store } from "../contracts/app";
import type { SkyCoreApi } from "../contracts/core";
import type { Stage } from "../engine/stage";
import { el } from "../ui/dom";
import { icon } from "../ui/icons";
import { fmtLocal } from "./shared";

// The observer HUD (Aditya's frames): a compass tape along the top, an altitude ruler down the left that follows the real lens, a card that
// says where you are looking, and a look bar for jumping to N, E, S, W and straight up. All plain HTML over the canvas; text goes in
// through textContent only. Positions come from the active camera each frame, so the ruler is true to the picture.

const DEG = Math.PI / 180;
const PX_PER_DEG = 9.5;
const CARD = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const cardinal = (az: number): string => CARD[Math.round((((az % 360) + 360) % 360) / 45) % 8]!;
const WORDS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
const cardinalWord = (az: number): string => WORDS[Math.round((((az % 360) + 360) % 360) / 45) % 8]!;

export interface Hud {
  top: HTMLElement;
  observer: HTMLElement;
  update(f: FrameInfo): void;
}

export function buildHud(opts: { title: string; stage: Stage; state: Store<SharedState>; core: SkyCoreApi; onBack(): void }): Hud {
  const { stage, state, core } = opts;

  // ---- top-left: back and the place
  const back = el("button", { class: "btn btn-secondary hud-back", type: "button" }, icon("back", 18), "Menu");
  back.addEventListener("click", opts.onBack);
  const place = el("span", { class: "chip" }, el("span", { class: "tone-dot", "aria-hidden": "true" }), el("span", { class: "chip-text" }));
  const top = el("div", { class: "hud-top" }, back, place);
  top.setAttribute("aria-label", `${opts.title} status`);
  const dotEl = place.querySelector(".tone-dot") as HTMLElement;
  const placeText = place.querySelector(".chip-text") as HTMLElement;

  // ---- compass tape
  const track = el("div", { class: "tape-track", "aria-hidden": "true" });
  for (let d = -360; d <= 720; d += 5) {
    const n = ((d % 360) + 360) % 360;
    const major = n % 15 === 0;
    const tick = el("span", { class: `tape-tick${major ? " is-major" : ""}${n % 90 === 0 ? " is-card" : ""}` });
    tick.style.setProperty("--x", `${d * PX_PER_DEG}px`);
    track.append(tick);
    if (major) {
      const label = el("span", { class: `tape-label${n % 45 === 0 ? " is-card" : ""}`, text: n % 45 === 0 ? CARD[n / 45]! : String(n) });
      label.style.setProperty("--x", `${d * PX_PER_DEG}px`);
      track.append(label);
    }
  }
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
  ruler.append(pole);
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
  bar.hidden = true;
  const hint = el("p", { class: "hud-hint", text: "Drag to look around · Scroll to zoom" });
  hint.hidden = true;

  const observer = el("div", { class: "hud-observer" }, tape, ruler, card, bar, hint);

  const v = new THREE.Vector3();
  let last = 0;
  let lastKey = "";
  return {
    top,
    observer,
    update(f) {
      const s = f.state;
      const now = performance.now();
      const isObs = f.mode === "observer";
      for (const n of [tape, ruler, card, bar, hint]) n.hidden = !isObs;
      if (now - last > 100) {
        last = now;
        const flat = f.morph >= 0.5;
        const key = `${isObs ? cardinalWord(s.look.azDeg) : "outside"}|${flat}`;
        if (key !== lastKey) {
          lastKey = key;
          placeText.textContent = `${flat ? "Flat model" : "Globe model"} · ${isObs ? `looking ${cardinalWord(s.look.azDeg)}` : "outside view"}`;
          dotEl.className = `tone-dot ${flat ? "tone-model-flat" : "tone-model-globe"}`;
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
      // tape: slide the strip so the facing direction sits under the needle
      const az = stage.cam.look.az;
      track.style.transform = `translateX(${(-az * PX_PER_DEG).toFixed(1)}px)`;
      // ruler: each altitude is placed where the lens really draws it, looking along the current azimuth
      const cam = stage.camera as THREE.PerspectiveCamera;
      cam.updateMatrixWorld();
      const H = window.innerHeight;
      const azr = stage.cam.look.az * DEG;
      const place1 = (alt: number, node: HTMLElement): boolean => {
        const a = alt * DEG;
        v.set(Math.sin(azr) * Math.cos(a), Math.sin(a), -Math.cos(azr) * Math.cos(a)).multiplyScalar(10).project(cam);
        const y = (-v.y * 0.5 + 0.5) * H;
        const ok = v.z < 1 && y > 84 && y < H - 190;
        node.hidden = !ok;
        if (ok) node.style.transform = `translateY(${y.toFixed(1)}px)`;
        return ok;
      };
      for (const m of marks) place1(m.alt, m.node);
      const flat = f.morph >= 0.5;
      const poleAlt = flat ? core.flatAxisView(s.place, s.flat).altDeg : Math.abs(s.place.lat);
      poleText.textContent = flat ? `Centre of the circles, ${poleAlt.toFixed(1)}°` : `Pole = your latitude, ${poleAlt.toFixed(1)}°`;
      pole.classList.toggle("tone-model-flat", flat);
      pole.classList.toggle("tone-model-globe", !flat);
      place1(poleAlt, pole);
    },
  };
}
