import * as THREE from "three";
import type { InsetHandle, StageApi } from "../../contracts/app";
import type { MoonView } from "../../contracts/core";
import { el } from "../../ui/dom";
import { bodyBasis, createMoonBall, type MoonBall } from "./body";

// "What the observer sees": the Moon alone, in the observer's own sight frame, drawn into a square of the main canvas.
// The camera never moves. MoonView already says where lunar north and the middle of the face are in that frame
// (x right, y up = the observer's zenith, z toward the observer), so the ball is simply put there.

const DEG = Math.PI / 180;
const FILL = 0.72; // the Moon fills this much of the frame's height (a little under the 78% in the design note, so the limb clears the horizon band)
const FOV = 30;

export interface InsetFrame {
  /** Shows this view of the Moon. `aboveHorizonDeg` is the topocentric altitude shown in the horizon band. */
  show(view: MoonView): void;
  /** Dev read-back: the clockwise angle of the "N" tick from the frame's up, in degrees. Should match MoonView.rollDeg. */
  tickDeg(): number | null;
  /** The frame's size in CSS pixels now. */
  readonly size: number;
  /** From the ground the readout card sits bottom left, so the frame moves along to clear it. */
  setObserverDock(on: boolean): void;
  dispose(): void;
}

export function createInset(stage: StageApi, root: HTMLElement, texture: THREE.Texture | null): InsetFrame {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07090d);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 50);
  const d = 1 / (FILL * Math.tan((FOV * DEG) / 2));
  camera.position.set(0, 0, d);
  camera.lookAt(0, 0, 0);

  const ball: MoonBall = createMoonBall(texture);
  scene.add(ball.group);
  const sunLight = new THREE.DirectionalLight(0xffffff, 3.1);
  const ambient = new THREE.AmbientLight(0xffffff, 0.2); // about 6% of the lit side: earthshine
  scene.add(sunLight, sunLight.target, ambient);

  // ---- the frame, in the overlay (never inside the glass panel)
  const window_ = el("div", { class: "inset-window", "aria-hidden": "true" });
  const up = el("div", { class: "inset-up" }, el("span", { class: "inset-arrow", "aria-hidden": "true", text: "↑" }), el("span", { text: "Your up" }));
  const tick = el("div", { class: "inset-n", "aria-hidden": "true", text: "N" });
  const horizon = el("div", { class: "inset-horizon" });
  const turned = el("div", { class: "inset-turned" });
  turned.hidden = true;
  const caption = el("p", { class: "inset-caption", text: "Enlarged. Your view of the Moon, not to scale." });
  window_.append(up, turned, horizon, tick);
  const frame = el("section", { class: "moon-inset", "aria-label": "What the observer sees of the Moon" }, window_, caption);
  root.append(frame);

  const handle: InsetHandle = stage.addInset({
    scene,
    camera,
    rect() {
      const r = window_.getBoundingClientRect();
      if (r.width < 2 || frame.hidden) return null;
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    },
  });

  let tickAngle: number | null = null;
  const sunDir = new THREE.Vector3();

  return {
    get size() {
      return window_.getBoundingClientRect().width;
    },
    setObserverDock(on) {
      frame.classList.toggle("is-observer", on);
    },
    show(v) {
      bodyBasis(v.north, v.face, ball.group.quaternion);
      sunDir.set(v.sun[0], v.sun[1], v.sun[2]).normalize();
      sunLight.position.copy(sunDir).multiplyScalar(10);

      // the "N" tick sits on the limb at the screen direction of lunar north
      const len = Math.hypot(v.north[0], v.north[1]);
      if (len > 0.05) {
        const nx = v.north[0] / len;
        const ny = v.north[1] / len;
        tickAngle = Math.atan2(nx, ny) / DEG;
        const r = 50 * FILL + 4; // percent of the frame: just outside the limb
        tick.style.left = `${50 + nx * r}%`;
        tick.style.top = `${50 - ny * r}%`;
        tick.hidden = false;
      } else {
        tickAngle = null;
        tick.hidden = true;
      }

      const alt = v.altDeg;
      horizon.textContent = alt >= 0 ? `${alt.toFixed(1)}° above the horizon` : "Below the horizon: seen through the Earth";
      horizon.classList.toggle("is-below", alt < 0);
      if (v.faceOffsetDeg > 5) {
        turned.hidden = false;
        turned.textContent = `Face turned ${Math.round(v.faceOffsetDeg)}° away`;
      } else turned.hidden = true;
      handle.invalidate();
    },
    tickDeg: () => tickAngle,
    dispose() {
      handle.dispose();
      frame.remove();
      ball.dispose();
      scene.clear();
    },
  };
}
