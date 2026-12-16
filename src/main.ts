import * as THREE from "three";
import { Earth } from "./scene/Earth";

// Scratch preview of the earth morph while the architecture is being settled. Replaced by the real shell.
const canvas = document.getElementById("stage") as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setClearColor(0x05070c);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 100);
const earth = new Earth();
scene.add(earth.group);

const q = new URLSearchParams(location.search);
const morph = Number(q.get("morph") ?? 0);
earth.setMorph(morph);
if (q.get("sun")) earth.setSun(true, new THREE.Vector3(1, 0.3, 0.6), new THREE.Vector2(1.2, 0.8), 1.6);

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();

let t = 0;
renderer.setAnimationLoop((now) => {
  t = now / 1000;
  const m = q.get("anim") ? 0.5 - 0.5 * Math.cos(t * 0.6) : morph;
  earth.setMorph(m);
  const dist = 3.4 + m * 4.6;
  const a = q.get("still") ? 0.6 : t * 0.15;
  camera.position.set(Math.sin(a) * dist, dist * (0.35 + 0.55 * m), Math.cos(a) * dist);
  camera.lookAt(0, 0, 0);
  renderer.render(scene, camera);
});
