import * as THREE from "three";
import { clamp01, damp, discLinePoint, easeInOutCubic, flightDistance, greatCirclePoint, lerp, normaliseLon, arcRadians, planFlight, routeProgress, shortestDelta, smoothstep, type LatLon } from "./flight";
import { mapModelRadius, morphFrame, morphRadius, type MorphFrame, type V3 } from "./morph";
import { LENS_DEFAULT_DEG, RECTILINEAR_MAX_DEG, centrePxPerDeg, clampHFov, vFovFromHFov } from "../core/lens";

// The camera (ARCHITECTURE 5.2 to 5.5). Outside: a place-centred orbit that works for every morph value. Observer: handled by the stage's
// own render path; this class only eases the look direction. Flights and the dive are tweens of the same few numbers, never snaps.

export type CamMode = "title" | "outside" | "observer" | "transition";
const DEG = Math.PI / 180;
export const ARRIVAL_DISTANCE = 0.55;
export const ARRIVAL_PITCH = 38 * DEG;
export const OBSERVER_DISTANCE = 0.02;
const D_MIN = 0.12;
const OUTSIDE_FOV = 40; // the title screen's own lens; the Outside view uses the viewer's lens (look.fov, horizontal), capped at the widest flat-perspective value

interface Pose {
  D: number;
  /** Orientation of the camera in the pin's own frame (x east, y up, z north): its +z axis points from the target to the camera, +y is screen up. */
  q: THREE.Quaternion;
  fov: number;
}

interface Flight {
  from: LatLon;
  to: LatLon;
  fromPose: Pose;
  toQ: THREE.Quaternion;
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

const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
/** Turns the umbrella's frame toward the map's own as the surface flattens (renormalised: a straight blend of two unit vectors is not one). */
function blendFrame(f: MorphFrame, m: { east: V3; north: V3; up: V3 }, t: number): void {
  for (const k of ["east", "north", "up"] as const) {
    const a = f[k];
    const b = m[k];
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    const z = a.z + (b.z - a.z) * t;
    const l = Math.hypot(x, y, z) || 1;
    a.x = x / l;
    a.y = y / l;
    a.z = z / l;
  }
}

const _z = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _r = new THREE.Quaternion();
const AX = new THREE.Vector3(1, 0, 0);
const AY = new THREE.Vector3(0, 1, 0);
const AZ = new THREE.Vector3(0, 0, 1);

/**
 * The camera's orientation for "sit this far round from north, this far down from straight above the pin" in the pin's frame.
 * yaw 180 puts the camera south of the pin looking north; pitch 0 looks straight down at it, PI/2 is level with it.
 */
export function quatFromYawPitch(yawDeg: number, pitch: number, out = new THREE.Quaternion()): THREE.Quaternion {
  const y = yawDeg * DEG;
  const sp = Math.sin(pitch);
  const cp = Math.cos(pitch);
  _z.set(sp * Math.sin(y), cp, sp * Math.cos(y)); // camera direction
  _y.set(-cp * Math.sin(y), sp, -cp * Math.cos(y)); // screen up
  _x.crossVectors(_y, _z);
  _m.makeBasis(_x, _y, _z);
  return out.setFromRotationMatrix(_m).normalize();
}

/** Turns the camera about its own axes (a trackball): there is no up to lose, so it cannot flip or lock at a pole. */
export function orbitQuat(q: THREE.Quaternion, aroundUp: number, aroundRight: number, roll: number): THREE.Quaternion {
  if (aroundUp !== 0) q.multiply(_r.setFromAxisAngle(AY, aroundUp));
  if (aroundRight !== 0) q.multiply(_r.setFromAxisAngle(AX, aroundRight));
  if (roll !== 0) q.multiply(_r.setFromAxisAngle(AZ, roll));
  return q.normalize();
}

export class CameraController {
  readonly camera = new THREE.PerspectiveCamera(OUTSIDE_FOV, 1, 0.001, 60);
  mode: CamMode = "outside";
  motion: "full" | "reduced" = "full";

  focus: LatLon = { lat: -25.2882, lon: 152.8531 };
  D = 3;
  /** Title orbit only: degrees round the pin, and the tilt. Outside view uses the quaternion. */
  yaw = 180;
  pitch = ARRIVAL_PITCH;
  /** The outside orientation now, and the one it is easing toward. */
  readonly q = quatFromYawPitch(180, ARRIVAL_PITCH);
  private qT = quatFromYawPitch(180, ARRIVAL_PITCH);
  fov = OUTSIDE_FOV;

  /** Observer look, eased toward the store's target. */
  /** fov here is the HORIZONTAL field of view of the lens (round 2, item 14), eased toward the store's value. */
  look = { az: 0, alt: 25, fov: LENS_DEFAULT_DEG };
  /** Canvas size in CSS pixels, set by the stage (drag speed and the aspect-dependent lens maths need it). */
  viewWidth = 1440;
  private lastFrameFov = 0;
  /** 0 to 1 over the last 150 ms of arriving in observer view: the stage fades the local ground in with it. */
  groundFade = 0;

  /** Title mode: yaw rate in degrees per second and the hero shape. */
  titleHero: "globe" | "disc" = "globe";
  titleRate = 2.2;
  /** Multiplies the camera distance while the model morphs (the shape change stays in frame). Set by the stage. */
  pullback = 1;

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
  private dir = new THREE.Vector3();
  private sUp = new THREE.Vector3();
  private target = new THREE.Vector3();
  private clock = 0;

  get isMoving(): boolean {
    return this.flight !== null || this.dive !== null;
  }
  get pose(): Pose {
    return { D: this.D, q: this.q.clone(), fov: this.fov };
  }

  /** The camera's vertical angle for a horizontal lens value, at the picture's shape now. Flat perspective only, so capped at 104.25 degrees. */
  private vOf(hDeg: number): number {
    return vFovFromHFov(Math.min(clampHFov(hDeg), RECTILINEAR_MAX_DEG), this.camera.aspect);
  }
  /** The vertical field of view the Outside camera uses now: the viewer's lens. */
  outsideVFov(): number {
    return this.vOf(this.look.fov);
  }
  /** The angle the whole model has to fit inside: the smaller of the picture's two angles (so a tall phone screen frames by width). */
  private frameFov(): number {
    return Math.min(this.outsideVFov(), Math.min(clampHFov(this.look.fov), RECTILINEAR_MAX_DEG));
  }

  /** Demo 3, "Show true scale": while set, the outside camera looks at this target from this distance (the viewer's own distance state is left alone, so clearing it restores the view exactly). */
  override: { target: THREE.Vector3; distance: number; blend: number } | null = null;

  /** Demo 4: the disc's scale, set by the stage every frame. A smaller disc lets the camera come in so the picture stays the size it was. */
  discScale = 1;
  private lastDiscScale = 1;
  /** 6.11.5: the picture of the flat map showing when it is not one disc (centre and radius at the scale now), set by the stage; null is the disc. */
  mapBox: { cx: number; cz: number; radius: number } | null = null;
  private lastBox: { cx: number; cz: number; radius: number } | null = null;
  /** Where the map moves a ground point at this morph, away from the umbrella's own position (the stage's CPU twin of the shader's offset); null for the disc. */
  mapShift: ((lat: number, lon: number, t: number, out: { x: number; z: number }) => void) | null = null;
  private shiftOut = { x: 0, z: 0 };
  /** The map's own east, north and up at a place (its `frame`, at morph 1); null for the disc. The camera turns to it as the surface flattens, so north stays up on a rectangle. */
  mapFrame: ((lat: number, lon: number, out: { east: V3; north: V3; up: V3 }) => void) | null = null;
  private mapFrameOut = { east: { x: 0, y: 0, z: 0 }, north: { x: 0, y: 0, z: 0 }, up: { x: 0, y: 0, z: 0 } };

  private modelRadius(morph: number, disc: number, box: { cx: number; cz: number; radius: number } | null): number {
    const r = morphRadius(morph, 48, disc);
    return box ? mapModelRadius(morph, r, box) : r;
  }

  /** Largest sensible distance for a morph value: the whole model fits the lens. */
  farDistance(morph: number, fov = this.frameFov()): number {
    return (this.modelRadius(morph, this.discScale, this.mapBox) / Math.tan((fov * DEG) / 2)) * 1.12;
  }

  /** The model is switching while the viewer looks at it from outside: ease to the framing that shows the whole of the new shape. */
  reframe(targetMorph: number): void {
    this.reframeTo = targetMorph;
    quatFromYawPitch(180, this.overviewPitch(targetMorph), this.qT);
  }

  /** Where an outside fly-to settles: nearly the whole model in frame with the pin on it, so the viewer sees where they are before they zoom in. */
  private outsideArrival(): number {
    return Math.max(ARRIVAL_DISTANCE, this.farDistance(this.lastMorph) * 0.9, this.framed);
  }

  /**
   * A demo has something outside the model (Demo 3's Moon) that must stay in frame. `reach` is the distance from the model's
   * middle to the far edge of what must be seen; 0 hands the framing back to the model alone. The viewer's orientation is kept.
   */
  frameDistance(reach: number): void {
    if (reach <= 0) {
      this.framedReach = 0;
      return;
    }
    this.framedReach = reach;
    if (this.mode === "outside") {
      this.logDT = Math.log(this.framed);
      if (this.motion === "reduced") this.D = this.framed;
    }
  }
  private framedReach = 0;
  /** Distance that keeps `framedReach` in frame with the lens as it is now (0 when no demo asked). */
  private get framed(): number {
    return this.framedReach > 0 ? (this.framedReach / Math.tan((this.frameFov() * DEG) / 2)) * 1.12 : 0;
  }

  /** Default tilt for a zoom level and morph: head-on when close, an overview angle when far. */
  overviewPitch(morph: number): number {
    return lerp(0.3, 1.0, morph);
  }

  /** The default Outside framing: the pin head-on, south of it looking north, the whole model in frame. Eases there from any angle. */
  resetOutside(): void {
    if (this.mode !== "outside") return;
    this.reframeTo = null;
    quatFromYawPitch(180, this.overviewPitch(this.lastMorph), this.qT);
    this.logDT = Math.log(this.outsideArrival());
    if (this.motion === "reduced") {
      this.q.copy(this.qT);
      this.D = this.outsideArrival();
    }
  }

  // ---- commands

  jumpTo(place: LatLon, D = ARRIVAL_DISTANCE, pitch = ARRIVAL_PITCH): void {
    this.flight = null;
    this.focus = { lat: place.lat, lon: normaliseLon(place.lon) };
    this.D = D;
    this.logDT = Math.log(D);
    this.yaw = 180;
    this.pitch = pitch;
    quatFromYawPitch(180, pitch, this.q);
    this.qT.copy(this.q);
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
      this.flight = { from: { ...this.focus }, to, fromPose: this.pose, toQ: quatFromYawPitch(180, this.overviewPitch(this.lastMorph)), plan, t: 0, done: resolve };
      this.mode = this.mode === "title" ? "title" : "transition";
    });
  }

  /** Drop to the pin (outside to observer). */
  diveIn(lookAz: number, lookFov: number): Promise<void> {
    return new Promise((resolve) => {
      const to: Pose = { D: OBSERVER_DISTANCE, q: quatFromYawPitch(lookAz + 180, Math.PI / 2 - 0.02), fov: this.vOf(lookFov) };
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

  /** Back up from the pin (observer to outside). Always arrives at the default overview, never at an angle left over from before. */
  diveOut(): Promise<void> {
    return new Promise((resolve) => {
      const to: Pose = { D: this.outsideArrival(), q: quatFromYawPitch(180, this.overviewPitch(this.lastMorph)), fov: this.outsideVFov() };
      this.groundFade = 0;
      const from: Pose = { D: OBSERVER_DISTANCE, q: quatFromYawPitch(this.look.az + 180, Math.PI / 2 - 0.02), fov: this.vOf(this.look.fov) };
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
    this.q.copy(p.q);
    this.qT.copy(p.q);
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
      this.fov = this.outsideVFov();
    }
  }

  // ---- input

  drag(dx: number, dy: number, lookTarget: { az: number; alt: number; fov: number }, roll = false): { az: number; alt: number } | null {
    if (this.mode === "observer") {
      const k = 1 / centrePxPerDeg(lookTarget.fov, this.viewWidth); // degrees per pixel at the centre of the picture, so the sky follows the cursor on every lens
      return { az: (((lookTarget.az - dx * k) % 360) + 360) % 360, alt: Math.max(-10, Math.min(90, lookTarget.alt + dy * k)) };
    }
    if (this.mode !== "outside") return null;
    // a trackball: the surface follows the cursor, with no limit on tilt and no flip at the poles
    const k = (0.2 + Math.min(1, this.D / 3) * 0.3) * DEG;
    if (roll) orbitQuat(this.qT, 0, 0, dx * 0.01);
    else orbitQuat(this.qT, -dx * k, -dy * k, 0);
    this.reframeTo = null;
    return null;
  }

  wheel(delta: number, lookTarget: { fov: number }): number | null {
    if (this.mode === "observer") return clampHFov(lookTarget.fov * Math.exp(delta * 0.0012));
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

    // a change of lens (or of the picture's shape) keeps the model the same size on screen: the camera moves in or out to match
    const ff = this.frameFov();
    if (this.lastFrameFov > 0 && Math.abs(ff - this.lastFrameFov) > 1e-6 && this.mode === "outside" && !this.flight && !this.dive) {
      const k = Math.tan((this.lastFrameFov * DEG) / 2) / Math.tan((ff * DEG) / 2);
      this.D *= k;
      this.logDT += Math.log(k);
    }
    this.lastFrameFov = ff;
    const b = this.mapBox;
    const lb = this.lastBox;
    const boxMoved = (b === null) !== (lb === null) || (b !== null && lb !== null && (Math.abs(b.radius - lb.radius) > 1e-6 || Math.abs(b.cx - lb.cx) > 1e-6 || Math.abs(b.cz - lb.cz) > 1e-6));
    if (Math.abs(this.discScale - this.lastDiscScale) > 1e-6 || boxMoved) {
      // the disc (or the map) was rescaled while viewed from outside: the camera follows so the model stays the same size on screen (the same way a change of lens does)
      // (a demo that frames itself, like Flight paths, says its own target when the scale or the map changes: that is set absolutely, so it is not scaled again here)
      if (this.mode === "outside" && !this.flight && !this.dive && morph > 0.5 && this.framedReach === 0) {
        const r = this.modelRadius(morph, this.discScale, b) / this.modelRadius(morph, this.lastDiscScale, lb);
        this.D *= r;
        this.logDT += Math.log(r);
      }
      this.lastDiscScale = this.discScale;
      this.lastBox = b ? { ...b } : null;
    }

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
      quatFromYawPitch(this.yaw, this.pitch, this.q);
      this.qT.copy(this.q);
    } else if (this.flight) {
      this.stepFlight(dt, morph);
    } else if (this.dive) {
      this.stepDive(dt);
    } else if (this.mode === "outside") {
      const maxD = Math.max(far * 2.6, this.framed * 1.6); // room to back right out and see the whole model small, with the sky around it
      if (this.reframeTo !== null) {
        this.logDT = Math.log(Math.max(D_MIN, this.farDistance(morph) * 0.9, this.framed));
        if (Math.abs(morph - this.reframeTo) < 1e-3) this.reframeTo = null;
      }
      this.logDT = Math.max(Math.log(D_MIN), Math.min(Math.log(maxD), this.logDT));
      this.D = reduced ? Math.exp(this.logDT) : Math.exp(damp(Math.log(this.D), this.logDT, 10, dt));
      if (reduced) this.q.copy(this.qT);
      else this.q.slerp(this.qT, 1 - Math.exp(-11 * dt)).normalize();
      this.fov = this.outsideVFov(); // set, not eased: the distance moves with it, so the model keeps its size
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
    this.q.copy(f.fromPose.q).slerp(f.toQ, e).normalize();
    this.qT.copy(this.q);
    this.fov = lerp(f.fromPose.fov, this.outsideVFov(), e);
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
    this.q.copy(d.from.q).slerp(d.to.q, e).normalize();
    this.qT.copy(this.q);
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
    const f = morphFrame(this.focus.lat, this.focus.lon, morph, this.frame, this.discScale);
    if (this.mapFrame && morph > 0) {
      this.mapFrame(this.focus.lat, this.focus.lon, this.mapFrameOut);
      blendFrame(f, this.mapFrameOut, morph);
    }
    const up = this.up.set(f.up.x, f.up.y, f.up.z);
    const north = this.north.set(f.north.x, f.north.y, f.north.z);
    const east = this.east.set(f.east.x, f.east.y, f.east.z);
    // the orientation is stored in the pin's frame (x east, y up, z north); turn its two axes into scene directions
    const zl = _z.copy(AZ).applyQuaternion(this.q);
    const yl = _y.copy(AY).applyQuaternion(this.q);
    const dir = this.dir.set(0, 0, 0).addScaledVector(east, zl.x).addScaledVector(up, zl.y).addScaledVector(north, zl.z).normalize();
    const sUp = this.sUp.set(0, 0, 0).addScaledVector(east, yl.x).addScaledVector(up, yl.y).addScaledVector(north, yl.z).normalize();
    // close: look at the pin. far: look at the middle of the model (ARCHITECTURE 5.2)
    const w = 1 - smoothstep(0.8, 2.5, this.D);
    const target = this.target.set(f.position.x * w, f.position.y * w, f.position.z * w);
    if (this.mapShift && morph > 0) {
      // another flat map: the focus place is where the map puts it, and the middle of the model is the middle of the map's picture
      this.mapShift(this.focus.lat, this.focus.lon, morph, this.shiftOut);
      target.x += this.shiftOut.x * w;
      target.z += this.shiftOut.z * w;
      if (this.mapBox) {
        target.x += this.mapBox.cx * (1 - w) * morph;
        target.z += this.mapBox.cz * (1 - w) * morph;
      }
    }
    // arriving at the pin: tilt the aim up to the observer's look altitude, so the dive ends exactly where observer view begins
    const lift = (1 - smoothstep(0.04, 0.35, this.D)) * Math.tan(Math.max(0, Math.min(80, this.look.alt)) * DEG) * this.D;
    if (lift > 0) target.addScaledVector(up, lift);
    const cam = this.camera;
    const ov = this.override;
    const b = ov ? Math.max(0, Math.min(1, ov.blend)) : 0;
    if (ov && b > 0) target.lerp(ov.target, b);
    const natural = this.D * this.pullback;
    const dist = ov && b > 0 ? Math.exp((1 - b) * Math.log(natural) + b * Math.log(ov.distance)) : natural;
    cam.position.copy(target).addScaledVector(dir, dist);
    cam.up.copy(sUp);
    cam.lookAt(target);
    cam.near = Math.max(0.001, Math.min(0.1, 0.05 * (ov && b > 0 ? dist / this.pullback : this.D)));
    cam.far = dist + 12 + 80 * b;
    if (Math.abs(cam.fov - this.fov) > 0.005) cam.fov = this.fov;
    cam.updateProjectionMatrix();
  }
}
