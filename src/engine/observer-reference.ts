// Moon face "Reference: Observer" (ARCHITECTURE 6.11.10, D72). The outside camera rides with the observer: the pin stays at the same spot on the screen and the observer's local up stays
// the same way up, so while the observer travels (the A to B drift, or any change of place) the Earth, the disc or the map moves and turns underneath them.
//
// The whole idea is one rigid transform. F is the observer's full frame (position, east, north, up) on the model, the map and the disc scale as drawn now: stage.surfaceFrame. When the
// reference is switched on the frame is kept (F0). After the camera has been placed as usual, it is moved by T = F * F0^-1: a viewer looking at the world through T(camera) sees
// the point F0 would have shown exactly where F0 showed it, so the pin (at F) is where it was (at F0), with the same up and north. On the globe T is a turn about the Earth's centre; on a flat
// map it is a slide and a turn about the vertical. Pure maths (no WebGL), so the test can pin the pin's screen position and up vector to 1e-9.
//
// A JUMP of the observer (a place picked from a preset, a map's disc crossing, the rectangle's seam) is not followed instantly: the transform eases from where it was to the new one over
// 0.6 s, so the model turns underneath the observer instead of snapping. A drift moves a few kilometres a frame, far below the jump threshold, and is followed exactly.
//
// Switching off eases the transform back to nothing over half a second (instantly in reduced motion), as the Star trails reference does. In the observer's own (inside) view there is
// nothing to do: the transform is dropped and the next outside view starts from a fresh anchor, so it begins exactly as the Earth reference does.
import * as THREE from "three";
import type { MorphFrame } from "./morph";

/** A frame as a matrix: x = east, y = up, z = -north (right-handed, the pin's own basis), origin at the observer. */
export function frameMatrix(f: MorphFrame, out: THREE.Matrix4 = new THREE.Matrix4()): THREE.Matrix4 {
  out.makeBasis(new THREE.Vector3(f.east.x, f.east.y, f.east.z), new THREE.Vector3(f.up.x, f.up.y, f.up.z), new THREE.Vector3(-f.north.x, -f.north.y, -f.north.z));
  out.setPosition(f.position.x, f.position.y, f.position.z);
  return out;
}

export const OBSERVER_REFERENCE_EASE_SECONDS = 0.5;
/** Seconds a jump of the observer takes to turn the model underneath them. */
export const OBSERVER_REFERENCE_JUMP_SECONDS = 0.6;
/** A frame-to-frame move of the observer beyond this (scene units of position, or radians of up) is a jump, not travel: about 640 km, or 5.7 degrees. */
export const OBSERVER_REFERENCE_JUMP = 0.1;

/**
 * Travel that is still travel, per second (the same sum as above: scene units of position plus radians of up). A drift at the fastest trip speed (10 s, the Moon face's
 * Time to travel) moves the observer thousands of kilometres a second at the peak of its ease; on a slow frame that is more than OBSERVER_REFERENCE_JUMP in one step
 * and was mistaken for a jump (the pin slid up to 23 px and the up turned for about a second: MR-1). The test for a jump allows this much for the time the frame took.
 */
export const OBSERVER_REFERENCE_TRAVEL_PER_SECOND = 2;
/** A frame that took longer than this is counted as this long (a stall is not a licence to swallow a real jump). */
const TRAVEL_DT_CAP = 0.25;

const smooth = (w: number): number => w * w * (3 - 2 * w);

export class ObserverReference {
  private on = false;
  private anchorInv: THREE.Matrix4 | null = null;
  /** 1 while the transform applies in full, easing to 0 after switching off. */
  private w = 0;
  private readonly last = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };
  private readonly out = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };
  private readonly fm = new THREE.Matrix4();
  private readonly prevPos = new THREE.Vector3();
  private readonly prevUp = new THREE.Vector3();
  private readonly nowPos = new THREE.Vector3();
  private readonly nowUp = new THREE.Vector3();
  private havePrev = false;
  private jump = 1; // 0..1, how far the ease from the pre-jump transform has gone (1 = none running)
  private readonly from = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };
  private readonly now = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };
  private readonly t = new THREE.Matrix4();
  private readonly scale = new THREE.Vector3();
  private static readonly IDENTITY_Q = new THREE.Quaternion();

  get active(): boolean {
    return this.on || this.w > 0;
  }
  /** Switched on (the stage then keeps the camera where it is when the observer's place changes, instead of flying to the new place). */
  get isOn(): boolean {
    return this.on;
  }

  set(on: boolean): void {
    if (on === this.on) return;
    this.on = on;
    if (on) {
      this.anchorInv = null; // anchored at the next outside frame, from the observer's frame as drawn then
      this.havePrev = false;
      this.jump = 1;
      this.w = 1;
    } else if (this.anchorInv === null) this.w = 0; // nothing was applied yet: nothing to ease out
  }

  /**
   * One frame. `frame` is the observer's frame now (null when the view is not the outside one). Returns the move to apply to the camera, x -> quat * x + pos
   * (camera.position <- quat * position + pos; camera.quaternion <- quat * camera.quaternion), or null when there is none.
   */
  step(frame: MorphFrame | null, dt: number, reduced: boolean): { pos: THREE.Vector3; quat: THREE.Quaternion } | null {
    if (frame === null) {
      this.anchorInv = null;
      this.havePrev = false;
      this.w = 0;
      return null;
    }
    if (this.on) {
      frameMatrix(frame, this.fm);
      if (this.anchorInv === null) this.anchorInv = this.fm.clone().invert();
      this.t.multiplyMatrices(this.fm, this.anchorInv);
      this.t.decompose(this.now.pos, this.now.quat, this.scale);
      this.nowPos.set(frame.position.x, frame.position.y, frame.position.z);
      this.nowUp.set(frame.up.x, frame.up.y, frame.up.z);
      if (this.havePrev && this.nowPos.distanceTo(this.prevPos) + Math.acos(Math.max(-1, Math.min(1, this.nowUp.dot(this.prevUp)))) > OBSERVER_REFERENCE_JUMP + OBSERVER_REFERENCE_TRAVEL_PER_SECOND * Math.min(Math.max(dt, 0), TRAVEL_DT_CAP)) {
        // a jump: ease from the transform being applied (the pre-jump one, or the middle of an ease already running) to the new one
        this.from.pos.copy(this.out.pos);
        this.from.quat.copy(this.out.quat);
        this.jump = reduced ? 1 : 0;
      }
      this.prevPos.copy(this.nowPos);
      this.prevUp.copy(this.nowUp);
      this.havePrev = true;
      if (this.jump < 1) {
        this.jump = reduced ? 1 : Math.min(1, this.jump + dt / OBSERVER_REFERENCE_JUMP_SECONDS);
        const e = smooth(this.jump);
        this.out.pos.copy(this.from.pos).lerp(this.now.pos, e);
        this.out.quat.copy(this.from.quat).slerp(this.now.quat, e);
      } else {
        this.out.pos.copy(this.now.pos);
        this.out.quat.copy(this.now.quat);
      }
      this.last.pos.copy(this.out.pos);
      this.last.quat.copy(this.out.quat);
      this.w = 1;
      return this.out;
    }
    if (this.w <= 0) return null;
    this.w = reduced ? 0 : Math.max(0, this.w - dt / OBSERVER_REFERENCE_EASE_SECONDS);
    if (this.w === 0) {
      this.anchorInv = null;
      return null;
    }
    const e = smooth(this.w);
    this.out.pos.copy(this.last.pos).multiplyScalar(e);
    this.out.quat.copy(ObserverReference.IDENTITY_Q).slerp(this.last.quat, e);
    return this.out;
  }
}
