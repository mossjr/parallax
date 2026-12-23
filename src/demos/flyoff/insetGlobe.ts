// Demo 9, the small globe inset (ARCHITECTURE 6.13.1): "Seen from outside". A plain sphere with a graticule and three markers (equator, 45 degrees, pole) in an extra scene drawn by the stage into a scissor
// rectangle of its one canvas (stage.addInset): no second WebGL context. In Space it turns (one turn per 12 s, accelerated); in Earth it holds still.
import * as THREE from "three";

export interface GlobeInset {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** Turn angle, radians, about the spin axis (up). */
  setTurn(rad: number): void;
  /** Set the markers' highlight (the chosen place). */
  setPlace(id: "eq" | "mid" | "pole"): void;
  /** The globe (the globe model) or the flat disc (monopole, plane). */
  setKind(kind: "globe" | "disc"): void;
  dispose(): void;
}

export function createGlobeInset(colours: { fill: string; line: string; marker: string; chosen: string }): GlobeInset {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 2, 0.1, 20);
  camera.position.set(0, 0.6, 4.4);
  camera.lookAt(0, 0, 0);
  const root = new THREE.Group();
  scene.add(root);
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(colours.fill) }));
  root.add(sphere);
  // the graticule: a line every 30 degrees each way
  const pts: number[] = [];
  const R = 1.004;
  for (let lat = -60; lat <= 60; lat += 30) {
    const la = (lat * Math.PI) / 180;
    for (let k = 0; k < 72; k++) {
      const a = (k / 72) * 2 * Math.PI, b = ((k + 1) / 72) * 2 * Math.PI;
      pts.push(R * Math.cos(la) * Math.cos(a), R * Math.sin(la), R * Math.cos(la) * Math.sin(a), R * Math.cos(la) * Math.cos(b), R * Math.sin(la), R * Math.cos(la) * Math.sin(b));
    }
  }
  for (let lon = 0; lon < 360; lon += 30) {
    const lo = (lon * Math.PI) / 180;
    for (let k = 0; k < 36; k++) {
      const a = (-90 + (k / 36) * 180) * (Math.PI / 180), b = (-90 + ((k + 1) / 36) * 180) * (Math.PI / 180);
      pts.push(R * Math.cos(a) * Math.cos(lo), R * Math.sin(a), R * Math.cos(a) * Math.sin(lo), R * Math.cos(b) * Math.cos(lo), R * Math.sin(b), R * Math.cos(b) * Math.sin(lo));
    }
  }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: new THREE.Color(colours.line), transparent: true, opacity: 0.55 }));
  root.add(lines);
  // the spin axis
  const axis = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -1.35, 0), new THREE.Vector3(0, 1.35, 0)]), new THREE.LineBasicMaterial({ color: new THREE.Color(colours.line), transparent: true, opacity: 0.6 }));
  root.add(axis);
  // three people: the equator, 45 degrees and the pole, all on the same meridian
  const places: { id: "eq" | "mid" | "pole"; lat: number }[] = [{ id: "eq", lat: 0 }, { id: "mid", lat: 45 }, { id: "pole", lat: 90 }];
  const markers = new Map<string, THREE.Mesh>();
  for (const pl of places) {
    const la = (pl.lat * Math.PI) / 180;
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(colours.marker) }));
    m.position.set(Math.cos(la) * 1.0, Math.sin(la), 0).multiplyScalar(1.03);
    root.add(m);
    markers.set(pl.id, m);
  }
  // the flat disc: seen from above at a tilt, with the 45 degree ring, the equator ring and the rim; it turns about its own centre
  const discRoot = new THREE.Group();
  discRoot.rotation.x = -Math.PI / 2 + 0.55;
  const discSpin = new THREE.Group();
  discRoot.add(discSpin);
  discSpin.add(new THREE.Mesh(new THREE.CircleGeometry(1.15, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color("#4a2f1c"), side: THREE.DoubleSide })));
  const ringPts = (r: number): THREE.Vector3[] => { const v: THREE.Vector3[] = []; for (let k = 0; k <= 72; k++) { const a = (k / 72) * 2 * Math.PI; v.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0.002)); } return v; };
  for (const r of [0.29, 0.58, 1.15]) discSpin.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(ringPts(r)), new THREE.LineBasicMaterial({ color: new THREE.Color("#E39A68"), transparent: true, opacity: 0.8 })));
  const discDot = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(colours.marker) }));
  discDot.position.set(0.58, 0, 0.05);
  discSpin.add(discDot);
  discRoot.visible = false;
  scene.add(discRoot);
  let kind: "globe" | "disc" = "globe";
  const chosen = new THREE.Color(colours.chosen), plain = new THREE.Color(colours.marker);
  return {
    scene,
    camera,
    setTurn(rad: number): void {
      root.rotation.y = rad;
      discSpin.rotation.z = rad;
    },
    setKind(k): void {
      kind = k;
      root.visible = k === "globe";
      discRoot.visible = k === "disc";
      void kind;
    },
    setPlace(id): void {
      for (const [k, m] of markers) {
        (m.material as THREE.MeshBasicMaterial).color.copy(k === id ? chosen : plain);
        m.scale.setScalar(k === id ? 1.35 : 1);
      }
    },
    dispose(): void {
      sphere.geometry.dispose();
      (sphere.material as THREE.Material).dispose();
      lg.dispose();
      (lines.material as THREE.Material).dispose();
      axis.geometry.dispose();
      (axis.material as THREE.Material).dispose();
      discSpin.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); if (m.material) (m.material as THREE.Material).dispose(); });
      for (const m of markers.values()) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    },
  };
}
