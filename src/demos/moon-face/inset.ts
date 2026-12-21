import * as THREE from "three";
import type { InsetHandle, StageApi } from "../../contracts/app";
import type { MoonView } from "../../contracts/core";
import { el } from "../../ui/dom";
import { bodyBasis, createMoonBall, type MoonBall } from "./body";

// "What the observer sees": the Moon alone, in the observer's own sight frame, drawn into a square of the main canvas.
// The camera is a telescope on the Moon: it is zoomed so the Moon's angular size (from the observer's position, in whichever model) fills
// FILL of the frame, so a small distant Moon and a large near one both come out at the right size relative to the frame, and the
// picture is what that sphere would look like from there. MoonView says where lunar north and the middle of the face are in the sight frame
// (x right, y up = the observer's zenith, z toward the observer), so the ball is simply put there.

const DEG = Math.PI / 180;
const FILL = 0.72; // the Moon fills this much of the frame's height (a little under the 78% in the design note, so the limb clears the horizon band)
const THETA_MIN = 0.005; // degrees: the clamp on the angular size the telescope is built for
const THETA_MAX = 20;
/** The reference lens for the zoom factor: the default field of view (the 50 mm view), degrees. */
export const ZOOM_REFERENCE_DEG = 40;

/** The telescope for a Moon of this angular diameter: camera distance (the ball has radius 1) and the vertical field of view. */
export function telescope(angularDiameterDeg: number): { theta: number; distance: number; fovDeg: number; zoom: number } {
  const theta = Math.min(THETA_MAX, Math.max(THETA_MIN, Number.isFinite(angularDiameterDeg) ? angularDiameterDeg : 0.52));
  const distance = 1 / Math.sin((theta * DEG) / 2); // a sphere of radius 1 at this distance subtends exactly theta
  const fovDeg = theta / FILL;
  return { theta, distance, fovDeg, zoom: ZOOM_REFERENCE_DEG / fovDeg };
}

export interface InsetFrame {
  /** Shows this view of the Moon: the ball in the sight frame, zoomed to its angular size. `observedDeg` is the measured apparent diameter, for the readout. */
  show(view: MoonView, observedDeg: number): void;
  /** Dev read-back: the zoom and the telescope's field of view the last view was drawn with. */
  telescopeNow(): { theta: number; fovDeg: number; zoom: number; distance: number } | null;
  /** Dev read-back: the clockwise angle of the "N" tick from the frame's up, in degrees. Should match MoonView.rollDeg. */
  tickDeg(): number | null;
  /** The frame's size in CSS pixels now. */
  readonly size: number;
  /** From the ground the readout card sits bottom left, so the frame moves along to clear it. */
  setObserverDock(on: boolean): void;
  /** Hides the whole frame (the flat model on a map that does not say what the Moon's face does, D71). */
  setHidden(on: boolean): void;
  /** Swaps the ball's colour map. */
  setTexture(t: THREE.Texture | null): void;
  dispose(): void;
}

export function createInset(stage: StageApi, root: HTMLElement, texture: THREE.Texture | null): InsetFrame {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07090d);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  let lastTheta = NaN;
  let last: { theta: number; fovDeg: number; zoom: number; distance: number } | null = null;
  /** Re-aims the telescope only when the angular size changes (the projection matrix is not free). */
  const aim = (angularDiameterDeg: number): { theta: number; fovDeg: number; zoom: number; distance: number } => {
    const t = telescope(angularDiameterDeg);
    if (t.theta !== lastTheta) {
      lastTheta = t.theta;
      camera.fov = t.fovDeg;
      camera.near = Math.max(0.01, t.distance - 2);
      camera.far = t.distance + 2;
      camera.position.set(0, 0, t.distance);
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
    }
    last = { theta: t.theta, fovDeg: t.fovDeg, zoom: t.zoom, distance: t.distance };
    return last;
  };
  aim(0.52);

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
  const readout = el("p", { class: "inset-readout" });
  const caption = el("p", { class: "inset-caption" });
  window_.append(up, turned, horizon, tick);
  const frame = el("section", { class: "moon-inset", "aria-label": "What the observer sees of the Moon" }, window_, readout, caption);
  // where the face is not stated the frame is replaced by a card of the same place (Aditya, flat-states FIG 17): nothing jumps, nothing is claimed
  const none = el(
    "div",
    { class: "fm-inset-none", role: "group", "aria-label": "The Moon\u2019s face on this map" },
    el("span", { class: "fm-inset-title", text: "The Moon\u2019s face" }),
    el("strong", { text: "This model doesn\u2019t say" }),
    el("small", { text: "Which face an observer sees on this map." }),
  );
  none.hidden = true;
  root.append(frame, none);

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
    setHidden(on) {
      frame.hidden = on;
      none.hidden = !on;
    },
    setTexture: (t) => ball.setTexture(t),
    telescopeNow: () => last,
    show(v, observedDeg) {
      const t = aim(v.angularDiameterDeg);
      const zoomText = t.zoom >= 10 ? Math.round(t.zoom).toString() : t.zoom.toFixed(1);
      // the exact figures the picture is built from, in words: the size from this observer's position in this model, beside what is measured
      readout.textContent = `Angular size ${v.angularDiameterDeg.toFixed(2)}° · observed about ${observedDeg.toFixed(2)}° · Zoom ×${zoomText}`;
      caption.textContent = `Your view of the Moon, zoomed ×${zoomText}.`;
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
      none.remove();
      ball.dispose();
      scene.clear();
    },
  };
}
