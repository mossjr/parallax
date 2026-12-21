import * as THREE from "three";
import type { DisposableScope, LabelApi, StageApi } from "../../contracts/app";
import { MOON_RADIUS_KM } from "../../core/eclipse";
import { surfacePointK } from "../../core/flights";
import { bodyBasis, createMoonBall, type MoonBall } from "../moon-face/body";
import { coneRadius, SCENE_RE_KM, type OutsideGeometry } from "./geometry";
import type { Observer } from "./model";
import { addShadow, newShadowUniforms } from "./shadowShader";

// The outside view of the eclipse (ARCHITECTURE 6.8.3): the Earth with its night side, two translucent cones (umbra and penumbra) along the line from the Sun through
// the Earth, the Moon passing through them, an arrow toward the Sun, a soft tint where the Moon is above the horizon, and one marker per observer.
// All the numbers come from geometry.ts (and from core under it); this file only draws them. The cones' vertices are rewritten each frame (a few hundred floats).

const RING = 72;
const IVORY = 0xf3eee2;

function makeCone(color: number, opacity: number): THREE.Mesh {
  const pos = new Float32Array(2 * (RING + 1) * 3);
  const idx: number[] = [];
  for (let i = 0; i < RING; i++) {
    const a = i;
    const b = i + 1;
    idx.push(a, b, RING + 1 + a, b, RING + 1 + b, RING + 1 + a);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }));
  m.frustumCulled = false;
  m.renderOrder = 2;
  return m;
}

/** Writes a truncated cone along local +z: radius r0 at z = 0 and r1 at z = len. */
function setCone(m: THREE.Mesh, r0: number, r1: number, len: number): void {
  const a = (m.geometry as THREE.BufferGeometry).getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i <= RING; i++) {
    const t = (i / RING) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    a.setXYZ(i, c * r0, s * r0, 0);
    a.setXYZ(RING + 1 + i, c * r1, s * r1, len);
  }
  a.needsUpdate = true;
}

export interface OutsideInput {
  geometry: OutsideGeometry;
  morph: number;
  moonDirScene: readonly [number, number, number];
  moonPoleScene: readonly [number, number, number];
  flatMoon: { position: readonly [number, number, number]; radius: number } | null;
  observers: readonly Observer[];
  discScale: number;
  /** Where a ground point is at this morph on the map showing (the stage's `surfacePoint`); absent: the monopole's. */
  surfacePoint?: (lat: number, lon: number, t: number) => { x: number; y: number; z: number };
}

export interface OutsideScene {
  update(i: OutsideInput): void;
  /** For the dev hook and the tests: where the Moon is drawn, its radius and the cones' radii now. */
  drawn(): { moon: [number, number, number]; moonRadius: number; coneVisible: boolean; umbraAtMoon: number; length: number } | null;
  dispose(): void;
}

export function createOutsideScene(stage: StageApi, labels: LabelApi, scope: DisposableScope, texture: THREE.Texture | null): OutsideScene {
  const root = new THREE.Group();
  root.visible = false;
  scope.add(stage.layers.overlay, root);

  const ball: MoonBall = createMoonBall(texture);
  const su = newShadowUniforms();
  addShadow(ball.mesh.material as THREE.MeshLambertMaterial, su);
  su.on.value = 1;
  root.add(ball.group);
  scope.onDispose(() => ball.dispose());
  const light = new THREE.DirectionalLight(0xffffff, 3.0);
  const amb = new THREE.AmbientLight(0xffffff, 0.35);
  root.add(light, light.target, amb);

  const umbra = makeCone(IVORY, 0.14);
  const penumbra = makeCone(IVORY, 0.06);
  root.add(penumbra, umbra);
  const edgeU = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: IVORY, transparent: true, opacity: 0.55 }));
  const edgePts = new Float32Array(RING * 3);
  edgeU.geometry.setAttribute("position", new THREE.BufferAttribute(edgePts, 3));
  edgeU.frustumCulled = false;
  root.add(edgeU);

  // arrow toward the Sun (the Sun itself is not drawn to scale in either picture)
  const sunArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, 0), 3, 0xf2c56e, 0.3, 0.16);
  root.add(sunArrow);

  // observer markers: small discs placed by the same surface function the Earth is built from, so they ride the morph
  const markers: { id: string; mesh: THREE.Mesh; lat: number; lon: number }[] = [];
  const markerGeo = new THREE.SphereGeometry(0.022, 12, 8);
  const markerMat = new THREE.MeshBasicMaterial({ color: IVORY, depthTest: true });
  scope.onDispose(() => {
    markerGeo.dispose();
    markerMat.dispose();
    for (const k of ["u", "p"] as const) void k;
    (umbra.geometry as THREE.BufferGeometry).dispose();
    (penumbra.geometry as THREE.BufferGeometry).dispose();
    (umbra.material as THREE.Material).dispose();
    (penumbra.material as THREE.Material).dispose();
    edgeU.geometry.dispose();
    (edgeU.material as THREE.Material).dispose();
  });
  const markerIds = new Set<string>();
  const setMarkers = (obs: readonly Observer[]): void => {
    const want = new Set(obs.map((o) => o.id));
    for (let i = markers.length - 1; i >= 0; i--) {
      if (!want.has(markers[i]!.id)) {
        root.remove(markers[i]!.mesh);
        labels.remove(`ec-obs-${markers[i]!.id}`);
        markerIds.delete(markers[i]!.id);
        markers.splice(i, 1);
      }
    }
    for (const o of obs) {
      if (markerIds.has(o.id)) continue;
      const mesh = new THREE.Mesh(markerGeo, markerMat);
      mesh.frustumCulled = false;
      root.add(mesh);
      markers.push({ id: o.id, mesh, lat: o.lat, lon: o.lon });
      markerIds.add(o.id);
      const mk = markers[markers.length - 1]!;
      labels.set({
        id: `ec-obs-${o.id}`,
        text: o.name,
        kind: "place",
        anchor: (out) => {
          // on a phone the places are named in the tiles below; naming them on the small picture as well makes the labels land on each other
          if (!root.visible || !mk.mesh.visible || window.innerWidth <= 640) return false;
          out.copy(mk.mesh.position).multiplyScalar(1.04);
          return true;
        },
      });
    }
  };

  // labels for the cones, the Sun and the Moon
  const labelPos = { umbra: new THREE.Vector3(), penumbra: new THREE.Vector3(), sun: new THREE.Vector3(), moon: new THREE.Vector3() };
  let coneOn = false;
  labels.set({ id: "ec-umbra", text: "Umbra", kind: "place", anchor: (out) => coneOn && root.visible && (out.copy(labelPos.umbra), true) });
  labels.set({ id: "ec-penumbra", text: "Penumbra", kind: "place", anchor: (out) => coneOn && root.visible && (out.copy(labelPos.penumbra), true) });
  labels.set({ id: "ec-sun", text: "Sun", detail: window.innerWidth <= 640 ? "not to scale" : "this way, not to scale", kind: "sun", anchor: (out) => coneOn && root.visible && (out.copy(labelPos.sun), true) });
  labels.set({ id: "ec-moon", text: "Moon", kind: "moon", anchor: (out) => root.visible && (out.copy(labelPos.moon), true) });
  scope.onDispose(() => {
    for (const id of ["ec-umbra", "ec-penumbra", "ec-sun", "ec-moon"]) labels.remove(id);
    for (const m of markers) labels.remove(`ec-obs-${m.id}`);
  });

  const qZ = new THREE.Quaternion();
  const z = new THREE.Vector3(0, 0, 1);
  const axisV = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const side = new THREE.Vector3();
  let lastDrawn: ReturnType<OutsideScene["drawn"]> = null;

  return {
    update(i) {
      const g = i.geometry;
      const m = i.morph;
      root.visible = true;
      setMarkers(i.observers);
      const globeness = 1 - m;
      // cones, only on the globe model: the flat model's sources state no shadow geometry, so none is drawn
      coneOn = globeness > 0.02;
      umbra.visible = penumbra.visible = edgeU.visible = coneOn;
      sunArrow.visible = coneOn;
      (umbra.material as THREE.MeshBasicMaterial).opacity = 0.14 * globeness;
      (penumbra.material as THREE.MeshBasicMaterial).opacity = 0.06 * globeness;
      (edgeU.material as THREE.LineBasicMaterial).opacity = 0.55 * globeness;
      axisV.set(g.axis[0], g.axis[1], g.axis[2]);
      qZ.setFromUnitVectors(z, axisV);
      if (coneOn) {
        const L = g.length;
        // the cones start one Earth radius behind the Earth's centre (past the night side's far pole), so they never lie over the Earth's own night side
        const x0 = 1;
        const uEnd = coneRadius(g.umbraAtEarth, g.umbraAtMoon, g.axialDrawn, L);
        const pEnd = coneRadius(g.penumbraAtEarth, g.penumbraAtMoon, g.axialDrawn, L);
        setCone(umbra, coneRadius(g.umbraAtEarth, g.umbraAtMoon, g.axialDrawn, x0), Math.max(0, uEnd), L - x0);
        setCone(penumbra, coneRadius(g.penumbraAtEarth, g.penumbraAtMoon, g.axialDrawn, x0), pEnd, L - x0);
        umbra.quaternion.copy(qZ);
        penumbra.quaternion.copy(qZ);
        umbra.position.copy(axisV).multiplyScalar(x0);
        penumbra.position.copy(axisV).multiplyScalar(x0);
        // the umbra's outline where it meets the Moon's distance
        for (let k = 0; k < RING; k++) {
          const t = (k / RING) * Math.PI * 2;
          tmp.set(Math.cos(t) * g.umbraAtMoon, Math.sin(t) * g.umbraAtMoon, g.axialDrawn).applyQuaternion(qZ);
          edgePts[k * 3] = tmp.x;
          edgePts[k * 3 + 1] = tmp.y;
          edgePts[k * 3 + 2] = tmp.z;
        }
        (edgeU.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
        sunArrow.setDirection(tmp.set(g.sunDir[0], g.sunDir[1], g.sunDir[2]));
        sunArrow.position.set(0, 0, 0);
        sunArrow.setLength(3.2, 0.3, 0.16);
        labelPos.sun.set(g.sunDir[0] * 4, g.sunDir[1] * 4, g.sunDir[2] * 4);
        // labels sit on a fixed side of the axis: perpendicular to it and to the world's up (or +x near the poles)
        side.set(0, 1, 0).cross(axisV);
        if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
        side.normalize();
        // the two names sit on opposite sides of the axis so they never land on each other
        const xu = g.axialDrawn * 0.38;
        const xp = g.axialDrawn * 0.7;
        labelPos.umbra.copy(axisV).multiplyScalar(xu).addScaledVector(side, -coneRadius(g.umbraAtEarth, g.umbraAtMoon, g.axialDrawn, xu) - 0.05);
        labelPos.penumbra.copy(axisV).multiplyScalar(xp).addScaledVector(side, coneRadius(g.penumbraAtEarth, g.penumbraAtMoon, g.axialDrawn, xp) + 0.05);
      }
      // the Moon: the diagram or true-scale spot on the globe model, the flat model's own Moon on the disc
      const gm = g.moon;
      const f = i.flatMoon;
      const px = gm[0] * globeness + (f ? f.position[0] : gm[0]) * m;
      const py = gm[1] * globeness + (f ? f.position[1] : gm[1]) * m;
      const pz = gm[2] * globeness + (f ? f.position[2] : gm[2]) * m;
      ball.group.position.set(px, py, pz);
      const rad = g.moonRadius * globeness + (f ? f.radius : g.moonRadius) * m;
      ball.setRadius(rad);
      labelPos.moon.set(px, py + rad * 1.6, pz);
      bodyBasis(i.moonPoleScene, [-i.moonDirScene[0], -i.moonDirScene[1], -i.moonDirScene[2]], ball.group.quaternion);
      // the Sun lights the Moon from the shadow's far side; the shadow is the cylinder about the axis (radii in Earth radii, the world's unit here)
      light.position.set(g.sunDir[0] * 10 + px, g.sunDir[1] * 10 + py, g.sunDir[2] * 10 + pz);
      light.target.position.set(px, py, pz);
      su.on.value = globeness > 0.5 ? 1 : 0;
      su.axis.value.copy(axisV);
      su.centre.value.set(0, 0, 0);
      su.radii.value.set(g.umbraAtMoon, g.penumbraAtMoon);
      // observers
      for (const mk of markers) {
        const sp = i.surfacePoint?.(mk.lat, mk.lon, m);
        const p = sp ? ([sp.x, sp.y, sp.z] as const) : surfacePointK(mk.lat, mk.lon, m, i.discScale);
        mk.mesh.position.set(p[0] * 1.004, p[1] + (m > 0.5 ? 0.012 : 0), p[2] * 1.004);
      }
      lastDrawn = { moon: [px, py, pz], moonRadius: rad, coneVisible: coneOn, umbraAtMoon: g.umbraAtMoon, length: g.length };
    },
    drawn: () => lastDrawn,
    dispose() {
      root.visible = false;
    },
  };
}

export { MOON_RADIUS_KM, SCENE_RE_KM };
