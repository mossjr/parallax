import * as THREE from "three";
import type { InsetHandle, StageApi } from "../../contracts/app";
import { el } from "../../ui/dom";
import { bodyBasis, createMoonBall, type MoonBall } from "../moon-face/body";
import { telescope } from "../moon-face/inset";
import { danjonColours, type TileNumbers } from "./model";
import { addShadow, newShadowUniforms } from "./shadowShader";

// One observer's tile: the Moon as that observer sees it, drawn into a square of the main canvas (the same way the Moon demo's inset is), with the Earth's shadow
// on it. The shadow is exact geometry in the observer's own sight frame (core `shadowOnMoon`): a circle of radius r_u / Rm (in Moon radii) centred where the shadow
// axis falls, so the same stage of the eclipse is drawn everywhere and only the tilt and the height differ. Its colour inside is an illustration of the Danjon scale.

export interface TileElements {
  root: HTMLElement;
  name: HTMLElement;
  time: HTMLElement;
  alt: HTMLElement;
  stage: HTMLElement;
  /** Whether the Moon rises or sets during the eclipse. */
  rise: HTMLElement;
  remove: HTMLButtonElement;
}

export interface Tile {
  readonly els: TileElements;
  show(n: TileNumbers, o: { danjon: number; edgeLine: boolean }): void;
  /** For tests and the dev hook: what was drawn last. */
  drawn(): { centre: { x: number; y: number } | null; umbraRadius: number | null; penumbraRadius: number | null; rollDeg: number; altDeg: number; fovDeg: number } | null;
  setActive(on: boolean): void;
  /** Shows the Moon's face (its colour map) or a plain grey ball: the flat model on a map that does not say what the face does (D71). */
  setFace(on: boolean): void;
  /** Hides the picture of the Moon altogether (the flat model on a map that does not say where the Moon is). */
  setHidden(on: boolean): void;
  dispose(): void;
}

export function createTile(stage: StageApi, host: HTMLElement, texture: THREE.Texture | null, onRemove: () => void): Tile {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07090d);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  const ball: MoonBall = createMoonBall(texture);
  scene.add(ball.group);
  const uniforms = newShadowUniforms();
  addShadow(ball.mesh.material as THREE.MeshLambertMaterial, uniforms);
  const sunLight = new THREE.DirectionalLight(0xffffff, 3.1);
  const ambient = new THREE.AmbientLight(0xffffff, 0.2);
  scene.add(sunLight, sunLight.target, ambient);

  // the umbra's edge as a line (a circle of radius r_u / Rm about the shadow's centre), so the curvature of the edge can be read, not just seen
  const N = 160;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < N; i++) pts.push(new THREE.Vector3(Math.cos((i / N) * Math.PI * 2), Math.sin((i / N) * Math.PI * 2), 0));
  const edge = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xf3eee2, transparent: true, opacity: 0.85, depthTest: false }));
  edge.renderOrder = 5;
  edge.visible = false;
  scene.add(edge);

  const window_ = el("div", { class: "ec-window", "aria-hidden": "true" });
  const horizonNote = el("div", { class: "ec-below", text: "Moon below the horizon" });
  horizonNote.hidden = true;
  window_.append(horizonNote);
  const name = el("strong", { class: "ec-tile-name" });
  const remove = el("button", { class: "ec-tile-remove", type: "button", "aria-label": "Remove this observer", title: "Remove this observer", text: "\u00d7" }) as HTMLButtonElement;
  const time = el("p", { class: "ec-tile-time" });
  const alt = el("p", { class: "ec-tile-alt" });
  const stageEl = el("p", { class: "ec-tile-stage" });
  const riseEl = el("p", { class: "ec-tile-rise" });
  const root = el("section", { class: "ec-tile" }, el("header", { class: "ec-tile-head" }, name, remove), window_, el("div", { class: "ec-tile-body" }, time, alt, stageEl, riseEl));
  remove.addEventListener("click", onRemove);
  host.append(root);

  const handle: InsetHandle = stage.addInset({
    scene,
    camera,
    rect() {
      const r = window_.getBoundingClientRect();
      if (r.width < 2 || root.hidden) return null;
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    },
  });

  let lastTheta = NaN;
  let last: ReturnType<Tile["drawn"]> = null;
  const sunDir = new THREE.Vector3();

  return {
    els: { root, name, time, alt, stage: stageEl, rise: riseEl, remove },
    show(n, o) {
      const v = n.view;
      const t = telescope(v.angularDiameterDeg);
      if (t.theta !== lastTheta) {
        lastTheta = t.theta;
        camera.fov = t.fovDeg;
        camera.near = Math.max(0.01, t.distance - 2);
        camera.far = t.distance + 2;
        camera.position.set(0, 0, t.distance);
        camera.lookAt(0, 0, 0);
        camera.updateProjectionMatrix();
      }
      bodyBasis(v.north, v.face, ball.group.quaternion);
      sunDir.set(v.sun[0], v.sun[1], v.sun[2]).normalize();
      sunLight.position.copy(sunDir).multiplyScalar(10);
      const sh = n.shadow;
      uniforms.on.value = sh ? 1 : 0;
      if (sh) {
        // the shadow is a cylinder along the line of sight (z), centred where the axis falls in this observer's sight frame, in Moon radii
        uniforms.centre.value.set(sh.centre.x, sh.centre.y, 0);
        uniforms.axis.value.set(0, 0, 1);
        uniforms.radii.value.set(sh.umbraRadius, sh.penumbraRadius);
        const c = danjonColours(o.danjon);
        uniforms.core.value.setRGB(c.core[0], c.core[1], c.core[2]);
        uniforms.rim.value.setRGB(c.rim[0], c.rim[1], c.rim[2]);
        edge.position.set(sh.centre.x, sh.centre.y, 2);
        edge.scale.set(sh.umbraRadius, sh.umbraRadius, 1);
      }
      edge.visible = !!sh && o.edgeLine;
      horizonNote.hidden = n.moonUp;
      root.classList.toggle("is-below", !n.moonUp);
      last = { centre: sh ? { ...sh.centre } : null, umbraRadius: sh ? sh.umbraRadius : null, penumbraRadius: sh ? sh.penumbraRadius : null, rollDeg: v.rollDeg, altDeg: v.altDeg, fovDeg: t.fovDeg };
      handle.invalidate();
    },
    drawn: () => last,
    setActive(on) {
      root.classList.toggle("is-active", on);
    },
    setFace(on) {
      ball.setTexture(on ? texture : null);
      handle.invalidate();
    },
    setHidden(on) {
      window_.hidden = on;
    },
    dispose() {
      handle.dispose();
      root.remove();
      edge.geometry.dispose();
      (edge.material as THREE.Material).dispose();
      ball.dispose();
      scene.clear();
    },
  };
}

