import * as THREE from "three";
import { DEG, discFrame, globeFrame, greatCircleKm, globePoint, globeToLatLon, normaliseLon, type Frame } from "../geo/projection";
import { damp, easeInOutCubic, flyDistance, planFly, clamp01 } from "../geo/ease";
import { pickDisc, pickGlobe, type LatLon } from "../geo/pick";
import { GLOBE_RADIUS, type Earth } from "./Earth";

// The one camera. Two ways of looking:
//   outside:  orbit the place on the model (globe or disc), zoom from "very close" to "the whole model".
//   observer: stand at the place and look at the sky, by compass azimuth (clockwise from north) and altitude.
// Both models are solved separately and blended by the earth's morph value, so switching model mid-flight is continuous.

export type MotionMode = "full" | "reduced";

const v3 = (v: { x: number; y: number; z: number }) => new THREE.Vector3(v.x, v.y, v.z);
const lerpV = (a: THREE.Vector3, b: THREE.Vector3, t: number) => a.clone().lerp(b, t);

/** Zoom 0..1 to camera distance in globe radii, and back. */
export const zoomToDistance = (z: number): number => 1.1 + z * z * 4.6 + z * 0.4;
export function distanceToZoom(d: number): number {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (zoomToDistance(mid) < d) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

interface Fly {
  from: LatLon;
  to: LatLon;
  fromZoom: number;
  toZoom: number;
  elapsed: number;
  duration: number;
  plan: ReturnType<typeof planFly>;
  done?: () => void;
}

export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.0004, 400);
  motion: MotionMode = "full";

  // where we look
  focus: LatLon = { lat: -25.29, lon: 152.85 };
  yaw = 180; // degrees: which side of the place the camera sits on (180 = south of it, looking north)
  pitchUser = 0; // radians added to the model's default tilt
  zoom = 0.45;

  // observer
  look = { az: 0, alt: 25 };
  observerFov = 70;
  eyeHeight = 0.0016;

  /** 0 = outside, 1 = observer; animated. */
  private viewBlend = 0;
  private viewTarget = 0;
  /** Slow automatic orbit for the title screen (degrees per second of yaw). 0 = off. */
  autoOrbit = 0;

  private zoomT = this.zoom;
  private yawT = this.yaw;
  private pitchT = this.pitchUser;
  private fly: Fly | null = null;

  constructor(private earth: Earth) {}

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  get isFlying(): boolean {
    return this.fly !== null;
  }
  get inObserver(): boolean {
    return this.viewBlend > 0.5;
  }

  setView(view: "outside" | "observer"): void {
    this.viewTarget = view === "observer" ? 1 : 0;
    if (this.motion === "reduced") this.viewBlend = this.viewTarget;
  }

  /** Jump without animation (used on first load and for reduced motion). */
  jumpTo(lat: number, lon: number, zoom?: number): void {
    this.fly = null;
    this.focus = { lat, lon };
    if (zoom !== undefined) this.zoom = this.zoomT = zoom;
  }

  /** Ease out, travel the great circle, ease in. Resolves when it arrives. */
  flyTo(lat: number, lon: number, endZoom = 0.2): Promise<void> {
    return new Promise((resolve) => {
      const km = greatCircleKm(this.focus.lat, this.focus.lon, lat, lon);
      const fromZoom = this.zoom;
      const plan = planFly(km, zoomToDistance(fromZoom), zoomToDistance(endZoom));
      const duration = this.motion === "reduced" ? 0.01 : plan.duration;
      this.fly = { from: { ...this.focus }, to: { lat, lon: normaliseLon(lon) }, fromZoom, toZoom: endZoom, elapsed: 0, duration, plan, done: resolve };
      this.zoomT = endZoom;
    });
  }

  lookAt(az: number, alt: number): void {
    this.look = { az: ((az % 360) + 360) % 360, alt: Math.max(-10, Math.min(90, alt)) };
  }

  // ---- input (called by the pointer layer)

  drag(dx: number, dy: number): void {
    if (this.viewBlend > 0.5) {
      const k = this.observerFov / 900;
      this.look.az = (((this.look.az - dx * k) % 360) + 360) % 360;
      this.look.alt = Math.max(-10, Math.min(90, this.look.alt + dy * k));
    } else {
      const s = 0.25 + this.zoomT * 0.35;
      this.yawT -= dx * s;
      this.pitchT = Math.max(-0.5, Math.min(1.1, this.pitchT - dy * 0.004));
    }
  }

  wheel(delta: number): void {
    if (this.viewBlend > 0.5) this.observerFov = Math.max(25, Math.min(100, this.observerFov * Math.exp(delta * 0.0012)));
    else this.zoomT = clamp01(this.zoomT + delta * 0.0007);
  }

  // ---- picking

  /** Which lat/lon is under a screen point (-1..1 each axis)? Null in observer view, mid-morph or off the model. */
  pick(ndcX: number, ndcY: number): LatLon | null {
    if (this.viewBlend > 0.05) return null;
    const m = this.earth.morph;
    if (m > 0.02 && m < 0.98) return null;
    const o = this.camera.position;
    const d = new THREE.Vector3(ndcX, ndcY, 0.5).unproject(this.camera).sub(o).normalize();
    return m <= 0.02 ? pickGlobe(o, d, GLOBE_RADIUS) : pickDisc(o, d, GLOBE_RADIUS);
  }

  // ---- per frame

  update(dt: number): void {
    const reduced = this.motion === "reduced";
    if (this.fly) {
      const f = this.fly;
      f.elapsed += dt;
      const t = clamp01(f.elapsed / f.duration);
      const e = easeInOutCubic(t);
      // slerp along the great circle between the two places
      const a = globePoint(f.from.lat, f.from.lon, 1);
      const b = globePoint(f.to.lat, f.to.lon, 1);
      const dot = Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z));
      const om = Math.acos(dot);
      const so = Math.sin(om);
      const wa = so < 1e-6 ? 1 - e : Math.sin((1 - e) * om) / so;
      const wb = so < 1e-6 ? e : Math.sin(e * om) / so;
      const p = { x: a.x * wa + b.x * wb, y: a.y * wa + b.y * wb, z: a.z * wa + b.z * wb };
      this.focus = globeToLatLon(p);
      this.zoom = this.zoomT = distanceToZoom(flyDistance(f.plan, t));
      if (t >= 1) {
        this.focus = { ...f.to };
        this.zoom = f.toZoom;
        this.fly = null;
        f.done?.();
      }
    } else {
      this.zoom = reduced ? this.zoomT : damp(this.zoom, this.zoomT, 7, dt);
    }
    if (this.autoOrbit && !reduced) this.yawT += this.autoOrbit * dt;
    this.yaw = reduced ? this.yawT : damp(this.yaw, this.yawT, 9, dt);
    this.pitchUser = reduced ? this.pitchT : damp(this.pitchUser, this.pitchT, 9, dt);
    this.viewBlend = reduced ? this.viewTarget : damp(this.viewBlend, this.viewTarget, 3.2, dt);
    if (Math.abs(this.viewBlend - this.viewTarget) < 0.002) this.viewBlend = this.viewTarget;
    this.applyPose();
  }

  private applyPose(): void {
    const m = this.earth.morph;
    const { lat, lon } = this.focus;
    const gF: Frame = globeFrame(lat, lon, GLOBE_RADIUS);
    const dF: Frame = discFrame(lat, lon, GLOBE_RADIUS);

    // ---- outside pose for each model
    const outside = (f: Frame, isDisc: boolean) => {
      const up = v3(f.up);
      const north = v3(f.north);
      const east = v3(f.east);
      const yaw = this.yaw * DEG;
      const p = Math.max(-0.6, Math.min(1.45, (isDisc ? 0.85 : 0.12) + this.pitchUser));
      const h = north.clone().multiplyScalar(Math.cos(yaw)).addScaledVector(east, Math.sin(yaw));
      const dir = up.clone().multiplyScalar(Math.cos(p)).addScaledVector(h, Math.sin(p)).normalize();
      const screenUp = up.clone().multiplyScalar(Math.sin(p)).addScaledVector(h, -Math.cos(p)).normalize();
      const dist = zoomToDistance(this.zoom);
      if (!isDisc) return { pos: dir.clone().multiplyScalar(dist), target: new THREE.Vector3(), up: screenUp };
      const place = v3(f.position);
      const near = 1 - clamp01((this.zoom - 0.3) / 0.55); // close: look at the place; far: look at the middle of the disc
      const target = place.clone().multiplyScalar(near * near);
      return { pos: target.clone().addScaledVector(dir, dist * 1.1), target, up: screenUp };
    };
    const og = outside(gF, false);
    const od = outside(dF, true);
    const outPos = lerpV(og.pos, od.pos, m);
    const outTarget = lerpV(og.target, od.target, m);
    const outUp = lerpV(og.up, od.up, m).normalize();

    // ---- observer pose for each model
    const observer = (f: Frame) => {
      const up = v3(f.up);
      const az = this.look.az * DEG;
      const alt = this.look.alt * DEG;
      const h = v3(f.north).multiplyScalar(Math.cos(az)).addScaledVector(v3(f.east), Math.sin(az));
      const dir = h.clone().multiplyScalar(Math.cos(alt)).addScaledVector(up, Math.sin(alt)).normalize();
      // screen-up stays perpendicular to the look direction even when looking straight up (where plain "up" would be degenerate)
      const screenUp = up.clone().multiplyScalar(Math.cos(alt)).addScaledVector(h, -Math.sin(alt)).normalize();
      const pos = v3(f.position).addScaledVector(up, this.eyeHeight);
      return { pos, target: pos.clone().add(dir), up: screenUp };
    };
    const ig = observer(gF);
    const id = observer(dF);
    const obsPos = lerpV(ig.pos, id.pos, m);
    const obsTarget = lerpV(ig.target, id.target, m);
    const obsUp = lerpV(ig.up, id.up, m).normalize();

    const e = easeInOutCubic(this.viewBlend);
    const pos = lerpV(outPos, obsPos, e);
    const target = lerpV(outTarget, obsTarget, e);
    const up = lerpV(outUp, obsUp, e).normalize();
    const cam = this.camera;
    cam.position.copy(pos);
    cam.up.copy(up);
    cam.lookAt(target);
    const fov = 40 + (this.observerFov - 40) * e;
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  }
}
