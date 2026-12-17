// Tests for "Lock the Moon's face to a place" (Demo 3, round 4): the flat-model what-if in core/moon.ts. Pure maths, no Horizons data needed: the claims are
// geometric identities (the face points from the Moon at the chosen ground point; an observer standing there sees the flat rule's own tilt and a face-on face;
// the face offset equals the angle at the Moon between the lock place and the observer) and the far-side share formula.
import { describe, expect, it } from "vitest";
import type { LatLon } from "../contracts/core";
import { subsolarPoint } from "./astro";
import { DEFAULT_FLAT_PARAMS } from "./flat";
import { DEG, discPoint, fromDiscPoint, norm180 } from "./geo";
import { farSideShare, flatMoonLockAxesAt, flatMoonPosition, flatMoonView, flatMoonViewFor, moonGroundPoint } from "./moon";

const LONDON: LatLon = { lat: 51.50722, lon: -0.1275 };
const HERVEY: LatLon = { lat: -25.29, lon: 152.84 };
const QUITO: LatLon = { lat: -0.22, lon: -78.5125 };
const CALGARY: LatLon = { lat: 51.0475, lon: -114.0625 };
const EPOCHS = [Date.UTC(2026, 11, 24, 18, 0, 0), Date.UTC(2026, 11, 25, 2, 0, 0), Date.UTC(2027, 0, 3, 11, 30, 0)];
const P = { ...DEFAULT_FLAT_PARAMS };
const dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const len = (a: readonly number[]) => Math.hypot(a[0]!, a[1]!, a[2]!);

describe("flat Moon with the face locked to a place", () => {
  it("the locked face axis points from the Moon straight at the chosen ground point, and lunar north is perpendicular to it", () => {
    for (const t of EPOCHS) {
      for (const lock of [LONDON, HERVEY, QUITO, CALGARY]) {
        const ax = flatMoonLockAxesAt(lock, t, P);
        const M = flatMoonPosition(t, P);
        const L = discPoint(lock.lat, lock.lon);
        const toL = [L[0] - M[0], L[1] - M[1], L[2] - M[2]];
        const n = len(toL);
        expect(dot(ax.face, [toL[0]! / n, toL[1]! / n, toL[2]! / n])).toBeCloseTo(1, 10);
        expect(len(ax.face)).toBeCloseTo(1, 10);
        expect(len(ax.north)).toBeCloseTo(1, 10);
        expect(dot(ax.face, ax.north)).toBeCloseTo(0, 10);
      }
    }
  });

  it("an observer standing at the lock place sees the face head-on, with the same tilt, size and phase the flat rule gives them unlocked", () => {
    for (const t of EPOCHS) {
      for (const lock of [LONDON, HERVEY, QUITO, CALGARY]) {
        const own = flatMoonView(lock, t, P);
        const locked = flatMoonView(lock, t, P, lock);
        expect(locked.faceOffsetDeg).toBeLessThan(1e-4);
        expect(norm180(locked.rollDeg - own.rollDeg)).toBeCloseTo(0, 6);
        expect(locked.angularDiameterDeg).toBeCloseTo(own.angularDiameterDeg, 10);
        expect(locked.illuminatedFraction).toBeCloseTo(own.illuminatedFraction, 10);
        expect(locked.altDeg).toBeCloseTo(own.altDeg, 10);
        expect(locked.azDeg).toBeCloseTo(own.azDeg, 10);
      }
    }
  });

  it("the face offset any observer sees is the angle at the Moon between the lock place and that observer", () => {
    for (const t of EPOCHS) {
      const M = flatMoonPosition(t, P);
      for (const lock of [LONDON, HERVEY]) {
        for (const obs of [LONDON, HERVEY, QUITO, CALGARY, { lat: -60, lon: 20 }, { lat: 10, lon: 100 }]) {
          const v = flatMoonView(obs, t, P, lock);
          const L = discPoint(lock.lat, lock.lon);
          const O = discPoint(obs.lat, obs.lon);
          const a = [L[0] - M[0], L[1] - M[1], L[2] - M[2]];
          const b = [O[0] - M[0], O[1] - M[1], O[2] - M[2]];
          const expected = Math.acos(Math.max(-1, Math.min(1, dot(a, b) / (len(a) * len(b))))) / DEG;
          expect(v.faceOffsetDeg).toBeCloseTo(expected, 4); // acos near 0 loses digits; 1e-4 degrees is far finer than anything drawn
        }
      }
    }
  });

  it("moving away from the lock place, on the side away from the Moon's foot, the face turns away more and more (offset and far-side share both rise)", () => {
    const t = EPOCHS[0]!;
    const g = moonGroundPoint(t);
    const foot = discPoint(g.lat, g.lon);
    const lockPt = discPoint(LONDON.lat, LONDON.lon);
    // a ray from the lock place straight away from the point under the Moon, in the disc plane
    let dx = lockPt[0] - foot[0];
    let dz = lockPt[2] - foot[2];
    const d = Math.hypot(dx, dz);
    dx /= d;
    dz /= d;
    let prevOff = -1;
    let prevShare = -1;
    for (const s of [0, 0.1, 0.2, 0.4, 0.6, 0.8, 1.0]) {
      const pt = fromDiscPoint([lockPt[0] + dx * s, 0, lockPt[2] + dz * s]);
      if (!pt) break; // off the rim of the disc
      const v = flatMoonView(pt, t, P, LONDON);
      expect(v.faceOffsetDeg).toBeGreaterThanOrEqual(prevOff - 1e-9);
      const share = farSideShare(v.faceOffsetDeg);
      expect(share).toBeGreaterThanOrEqual(prevShare - 1e-12);
      prevOff = v.faceOffsetDeg;
      prevShare = share;
    }
    expect(prevOff).toBeGreaterThan(5);
  });

  it("is independent of the observer: the lock place never changes what an observer's own unlocked view is, and a null lock is the unlocked view", () => {
    const t = EPOCHS[1]!;
    for (const obs of [LONDON, HERVEY, QUITO]) {
      const a = flatMoonView(obs, t, P);
      const b = flatMoonView(obs, t, P, null);
      expect(b).toEqual(a);
      const c = flatMoonViewFor(obs, moonGroundPoint(t), subsolarPoint(t), P);
      expect(c).toEqual(a);
    }
    // moving the lock changes what other places see, and only that
    const withLondon = flatMoonView(QUITO, t, P, LONDON);
    const withHervey = flatMoonView(QUITO, t, P, HERVEY);
    expect(withLondon.angularDiameterDeg).toBeCloseTo(withHervey.angularDiameterDeg, 12);
    expect(withLondon.faceOffsetDeg).not.toBeCloseTo(withHervey.faceOffsetDeg, 3);
  });

  it("the far-side share of the disc is 0 face-on, 50% edge-on, 100% when the face points away, and is the share of the disc by area", () => {
    expect(farSideShare(0)).toBeCloseTo(0, 12);
    expect(farSideShare(90)).toBeCloseTo(0.5, 12);
    expect(farSideShare(180)).toBeCloseTo(1, 12);
    // numeric check of the area claim: a unit sphere, near side = points with z' > 0 in the body frame, viewed along +z; count the disc by sampling
    for (const off of [20, 60, 90, 130, 170]) {
      const th = off * DEG;
      const face = [Math.sin(th), 0, Math.cos(th)];
      let far = 0;
      let total = 0;
      const N = 400;
      for (let i = 0; i < N; i++) {
        for (let j = 0; j < N; j++) {
          const x = ((i + 0.5) / N) * 2 - 1;
          const y = ((j + 0.5) / N) * 2 - 1;
          const r2 = x * x + y * y;
          if (r2 > 1) continue;
          const z = Math.sqrt(1 - r2); // the visible hemisphere's surface point toward the viewer
          total++;
          if (x * face[0]! + y * face[1]! + z * face[2]! < 0) far++;
        }
      }
      expect(far / total).toBeCloseTo(farSideShare(off), 2);
    }
  });
});
