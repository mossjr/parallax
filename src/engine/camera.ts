import * as THREE from "three";
import { clamp01, damp, discLinePoint, easeInOutCubic, flightDistance, greatCirclePoint, lerp, normaliseLon, arcRadians, planFlight, routeProgress, shortestDelta, smoothstep, type LatLon } from "./flight";
import { morphFrame, morphRadius, type MorphFrame } from "./morph";

// The camera (ARCHITECTURE 5.2 to 5.5). Outside: a place-centred orbit that works for every morph value. Observer: handled by the stage's
// own render path; this class only eases the look direction. Flights and the dive are tweens of the same few numbers, never snaps.

export type CamMode = "title" | "outside" | "observer" | "transition";
const DEG = Math.PI / 180;
export const ARRIVAL_DISTANCE = 0.55;
export const ARRIVAL_PITCH = 38 * DEG;
export const OBSERVER_DISTANCE = 0.02;
const D_MIN = 0.12;
const OUTSIDE_FOV = 40;

interface Pose {
  D: number;
  yaw: number;
  pitch: number;
  fov: number;
}

interface Flight {
  from: LatLon;
  to: LatLon;
  fromPose: Pose;
  toYaw: number;
  toPitch: number;
  plan: ReturnType<typeof planFlight>;
  t: number;
  done?: () => void;
}

interface Dive {
  into: boolean;
  from: Pose;
  to: Pose;
  t: number;
  dur: number;
  done?: () => void;
}

export class CameraController {
  readonly camera = new THREE.PerspectiveCamera(OUTSIDE_FOV, 1, 0.001, 60);
  mode: CamMode = "outside";
  motion: "full" | "reduced" = "full";

  focus: LatLon = { lat: -25.2882, lon: 152.8531 };
  D = 3;
  yaw = 180; // degrees. Which side of the place the camera sits on: 180 = south of it, looking north.
  pitch = ARRIVAL_PITCH; // radians from vertical: 0 looks straight down at the place, PI/2 is level with it.
  fov = OUTSIDE_FOV;

  /** Observer look, eased toward the store's target. */
  look = { az: 0, alt: 25, fov: 70 };
  /** 0 to 1 over the last 150 ms of arriving in observer view: the stage fades the local ground in with it. */
  groundFade = 0;

  /** Title mode: yaw rate in degrees per second and the hero shape. */
  titleHero: "globe" | "disc" = "globe";
  titleRate = 2.2;
  /** Multiplies the camera distance while the model morphs (the shape change stays in frame). Set by the stage. */
  pullback = 1;

  private yawT = 180;
  private pitchT = ARRIVAL_PITCH;
  private lastMorph = 0;
  /** While the model changes shape from outside, the distance follows the shape's size so the whole of it stays in frame. */
  private reframeTo: number | null = null;
  private logDT = Math.log(3);
  private flight: Flight | null = null;
  private dive: Dive | null = null;
  private frame: MorphFrame = { position: { x: 0, y: 0, z: 0 }, east: { x: 0, y: 0, z: 0 }, north: { x: 0, y: 0, z: 0 }, up: { x: 0, y: 0, z: 0 } };
  private up = new THREE.Vector3();
  private north = new THREE.Vector3();
  private east = new THREE.Vector3();
  private h = new THREE.Vector3();
  private dir = new THREE.Vector3();
  private sUp = new THREE.Vector3();
  private target = new THREE.Vector3();
  private clock = 0;

  get isMoving(): boolean {
    return this.flight !== null || this.dive !== null;
  }
  get pose(): Pose {
    return { D: this.D, yaw: this.yaw, pitch: this.pitch, fov: this.fov };
  }

  /** Largest sensible distance for a morph value: the whole model fits the 40 degree lens. */
  farDistance(morph: number, fov = OUTSIDE_FOV): number {
    return (morphRadius(morph) / Math.tan((fov * DEG) / 2)) * 1.12;
  }

  /** The model is switching while the viewer looks at it from outside: ease to the framing that shows the whole of the new shape. */
  reframe(targetMorph: number): void {
    this.reframeTo = targetMorph;
    this.pitchT = this.overviewPitch(targetMorph);
  }

  /** Where an outside fly-to settles: nearly the whole model in frame with the pin on it, so the viewer sees where they are before they zoom in. */
  private outsideArrival(): number {
    return Math.max(ARRIVAL_DISTANCE, this.farDistance(this.lastMorph) * 0.9);
  }

  /** Default tilt for a zoom level and morph: head-on when close, an overview angle when far. */
  overviewPitch(morph: number): number {
    return lerp(0.3, 1.0, morph);
  }

  // ---- commands

  jumpTo(place: LatLon, D = ARRIVAL_DISTANCE, pitch = ARRIVAL_PITCH): void {
    this.flight = null;
    this.focus = { lat: place.lat, lon: normaliseLon(place.lon) };
    this.D = D;
    this.logDT = Math.log(D);
    this.yaw = this.yawT = 180;
    this.pitch = this.pitchT = pitch;
  }

  /** Ease out, travel the great circle, ease in. Starts from wherever the camera is now, even mid-flight. */
  flyTo(place: LatLon): Promise<void> {
    return new Promise((resolve) => {
      const to = { lat: place.lat, lon: normaliseLon(place.lon) };
      if (this.mode === "observer") {
        this.focus = to; // there is no earth to fly over: the sky simply moves to the new place
        resolve();
        return;
      }
      const wasFlying = this.flight;
      wasFlying?.done?.();
      if (this.motion === "reduced") {
        this.jumpTo(to, this.outsideArrival(), this.overviewPitch(this.lastMorph));
        resolve();
        return;
      }
      const arc = arcRadians(this.focus, to);
      const plan = planFlight(arc, this.D, this.outsideArrival());
      this.flight = { from: { ...this.focus }, to, fromPose: this.pose, toYaw: 180, toPitch: this.overviewPitch(this.lastMorph), plan, t: 0, done: resolve };
      this.mode = this.mode === "title" ? "title" : "transition";
    });
  }

  /** Drop to the pin (outside to observer). */
  diveIn(lookAz: number, lookFov: number): Promise<void> {
    return new Promise((resolve) => {
      const to: Pose = { D: OBSERVER_DISTANCE, yaw: lookAz + 180, pitch: Math.PI / 2 - 0.02, fov: lookFov };
      if (this.motion === "reduced") {
        this.enterObserver();
        resolve();
        return;
      }
      this.flight = null;
      this.mode = "transition";
      this.dive = { into: true, from: this.pose, to, t: 0, dur: 0.9, done: resolve };
    });
  }

  /** Back up from the pin (observer to outside). */
  diveOut(): Promise<void> {
    return new Promise((resolve) => {
      // back to the whole-model view (the same framing a fly-to settles in), not to wherever the camera happened to be before the dive in
      const to: Pose = { D: this.outsideArrival(), yaw: 180, pitch: this.overviewPitch(this.lastMorph), fov: OUTSIDE_FOV };
      this.groundFade = 0;
      this.look.fov = this.look.fov;
      const from: Pose = { D: OBSERVER_DISTANCE, yaw: this.look.az + 180, pitch: Math.PI / 2 - 0.02, fov: this.look.fov };
      if (this.motion === "reduced") {
        this.applyPose(to);
        this.mode = "outside";
        resolve();
        return;
      }
      this.applyPose(from);
      this.mode = "transition";
      this.dive = { into: false, from, to, t: 0, dur: 0.9, done: resolve };
    });
  }

  private enterObserver(): void {
    this.dive = null;
    this.mode = "observer";
    this.groundFade = 0;
  }

  private applyPose(p: Pose): void {
    this.D = p.D;
    this.yaw = this.yawT = p.yaw;
    this.pitch = this.pitchT = p.pitch;
    this.fov = p.fov;
    this.logDT = Math.log(Math.max(p.D, D_MIN));
  }

  setTitle(hero: "globe" | "disc"): void {
    this.titleHero = hero;
    this.mode = "title";
    this.flight = null;
    this.dive = null;
    this.focus = { lat: 90, lon: 0 };
  }

  setOutside(): void {
    if (this.mode === "title") {
      this.mode = "outside";
      this.fov = OUTSIDE_FOV;
    }
  }

  // ---- input

  drag(dx: number, dy: number, lookTarget: { az: number; alt: number; fov: number }): { az: number; alt: number } | null {
    if (this.mode === "observer") {
      const k = lookTarget.fov / 900; // degrees per pixel scales with the lens, so the sky follows the cursor
      return { az: (((lookTarget.az - dx * k) % 360) + 360) % 360, alt: Math.max(-10, Math.min(90, lookTarget.alt + dy * k)) };
    }
    if (this.mode !== "outside") return null;
    const s = 0.2 + Math.min(1, this.D / 3) * 0.3;
    this.yawT -= dx * s;
    this.pitchT = Math.max(0.05, Math.min(1.5, this.pitchT - dy * 0.004));
    return null;
  }

  wheel(delta: number, lookTarget: { fov: number }): number | null {
    if (this.mode === "observer") return Math.max(20, Math.min(100, lookTarget.fov * Math.exp(delta * 0.0012)));
    if (this.mode !== "outside") return null;
    this.logDT += delta * 0.0013;
    return null;
  }

  // ---- per frame

  update(dt: number, morph: number, lookTarget: { az: number; alt: number; fov: number }): void {
    this.clock += dt;
    const reduced = this.motion === "reduced";
    const far = this.farDistance(morph);
    this.lastMorph = morph;

    if (this.mode === "title") {
      const hero = this.titleHero === "disc";
      const rate = reduced ? 0 : this.titleRate;
      this.yaw += rate * dt;
      const breathe = 0.5 + 0.5 * Math.sin(this.clock * 0.18);
      const elev = reduced ? (hero ? 28 : 15) * DEG : hero ? (24 + 8 * breathe) * DEG : (12 + 6 * breathe) * DEG;
      this.pitch = Math.PI / 2 - elev;
      this.fov = 35;
      this.D = this.farDistance(morph, 35) * (1.0 + 0.2 * morph);
      this.logDT = Math.log(this.D);
      this.yawT = this.yaw;
    } else if (this.flight) {
      this.stepFlight(dt, morph);
    } else if (this.dive) {
      this.stepDive(dt);
    } else if (this.mode === "outside") {
      const maxD = far * 1.1;
      if (this.reframeTo !== null) {
        this.logDT = Math.log(Math.max(D_MIN, this.farDistance(morph) * 0.9));
        if (Math.abs(morph - this.reframeTo) < 1e-3) this.reframeTo = null;
      }
      this.logDT = Math.max(Math.log(D_MIN), Math.min(Math.log(maxD), this.logDT));
      this.D = reduced ? Math.exp(this.logDT) : Math.exp(damp(Math.log(this.D), this.logDT, 10, dt));
      this.yaw = reduced ? this.yawT : damp(this.yaw, this.yawT, 11, dt);
      this.pitch = reduced ? this.pitchT : damp(this.pitch, this.pitchT, 11, dt);
      this.fov = damp(this.fov, OUTSIDE_FOV, 8, dt);
    }

    // observer look eases toward the store, shortest way round
    const k = reduced ? 1 : 1 - Math.exp(-12 * dt);
    this.look.az = (this.look.az + shortestDelta(this.look.az, lookTarget.az) * k + 360) % 360;
    this.look.alt += (lookTarget.alt - this.look.alt) * k;
    this.look.fov += (lookTarget.fov - this.look.fov) * k;
    if (this.mode === "observer") this.groundFade = Math.min(1, this.groundFade + dt / 0.15);

    if (this.mode !== "observer") this.applyOutside(morph);
  }

  private stepFlight(dt: number, morph: number): void {
    const f = this.flight!;
    f.t = clamp01(f.t + dt / f.plan.duration);
    const u = f.t;
    const route = morph >= 0.5 ? discLinePoint(f.from, f.to, routeProgress(u)) : greatCirclePoint(f.from, f.to, routeProgress(u));
    this.focus = route;
    const e = easeInOutCubic(clamp01((u - 0.2) / 0.8));
    this.D = flightDistance(f.plan, u);
    this.logDT = Math.log(Math.max(D_MIN, this.D));
    this.yaw = this.yawT = f.fromPose.yaw + shortestDelta(f.fromPose.yaw, f.toYaw) * e;
    this.pitch = this.pitchT = lerp(f.fromPose.pitch, f.toPitch, e);
    this.fov = lerp(f.fromPose.fov, OUTSIDE_FOV, e);
    if (u >= 1) {
      this.focus = { ...f.to };
      this.flight = null;
      if (this.mode === "transition") this.mode = "outside";
      f.done?.();
    }
  }

  private stepDive(dt: number): void {
    const d = this.dive!;
    d.t = clamp01(d.t + dt / d.dur);
    const e = easeInOutCubic(d.t);
    // the distance falls geometrically (a straight lerp would spend all its time far away)
    this.D = Math.exp(lerp(Math.log(d.from.D), Math.log(d.to.D), e));
    this.yaw = this.yawT = d.from.yaw + shortestDelta(d.from.yaw, d.to.yaw) * e;
    this.pitch = this.pitchT = lerp(d.from.pitch, d.to.pitch, e);
    this.fov = lerp(d.from.fov, d.to.fov, e);
    if (d.t >= 1) {
      this.dive = null;
      if (d.into) this.enterObserver();
      else {
        this.mode = "outside";
        this.logDT = Math.log(Math.max(D_MIN, this.D));
      }
      d.done?.();
    }
  }

  private applyOutside(morph: number): void {
    const f = morphFrame(this.focus.lat, this.focus.lon, morph, this.frame);
    const up = this.up.set(f.up.x, f.up.y, f.up.z);
    const north = this.north.set(f.north.x, f.north.y, f.north.z);
    const east = this.east.set(f.east.x, f.east.y, f.east.z);
    const yaw = this.yaw * DEG;
    const p = Math.max(0, Math.min(1.55, this.pitch));
    const h = this.h.copy(north).multiplyScalar(Math.cos(yaw)).addScaledVector(east, Math.sin(yaw));
    const dir = this.dir.copy(up).multiplyScalar(Math.cos(p)).addScaledVector(h, Math.sin(p)).normalize();
    const sUp = this.sUp.copy(up).multiplyScalar(Math.sin(p)).addScaledVector(h, -Math.cos(p)).normalize();
    // close: look at the pin. far: look at the middle of the model (ARCHITECTURE 5.2)
    const w = 1 - smoothstep(0.8, 2.5, this.D);
    const target = this.target.set(f.position.x * w, f.position.y * w, f.position.z * w);
    // arriving at the pin: tilt the aim up to the observer's look altitude, so the dive ends exactly where observer view begins
    const lift = (1 - smoothstep(0.04, 0.35, this.D)) * Math.tan(Math.max(0, Math.min(80, this.look.alt)) * DEG) * this.D;
    if (lift > 0) target.addScaledVector(up, lift);
    const cam = this.camera;
    cam.position.copy(target).addScaledVector(dir, this.D * this.pullback);
    cam.up.copy(sUp);
    cam.lookAt(target);
    cam.near = Math.max(0.001, Math.min(0.1, 0.05 * this.D));
    cam.far = this.D * this.pullback + 12;
    if (Math.abs(cam.fov - this.fov) > 0.005) cam.fov = this.fov;
    cam.updateProjectionMatrix();
  }
}
