// Demo 9, "Why don't we fly off?": the spin, the arrows, gravity with height and the throw (src/core/flyoff.ts). Every check that can be made two ways is made two ways:
// the formulas against vector geometry, the Coriolis drift against a three-dimensional rotating-frame integration and against an inertial-frame integration under central gravity.
import { describe, expect, it } from "vitest";
import {
  EARTH, EARTH_MEAN_RADIUS_M, EARTH_OMEGA, MARKED_HEIGHTS_M, STANDARD_GRAVITY, angularRate, arrowLengthsPx, averageAcceleration, criticalAngularRate, criticalDayS, criticalSpinMultiple, dayLengthS,
  equatorSpeedMs, gravityAtHeight, gravityFractionAtHeight, groundSpeedMs, kmhToMs, lighterByKg, liftOffHalfWidthDeg, liftsOff, magnifierFactor, msToKmh, oneInEquatorShare, planetFrom, spinMultiple,
  spinPush, spinState, surfaceGravity, throwLandingByAngularMomentum, throwPositionEarthFrame, turnAccelerationMs2, verticalThrow, weightShare,
  type Planet,
} from "../src/core/flyoff";

const DEG = Math.PI / 180;
// the numbers typed in again here, from the source pages, so the core is compared with something that does not share its constants
const SIDEREAL_DAY = 86164.0905; // globe.sidereal
const A = 6378137; // NASA Earth Fact Sheet 6378.137 km
const GM = 3.986004418e14; // WGS 84 (NGA.STND.0036); NASA's 0.39860e6 km^3/s^2 agrees to 1.1e-5
const OMEGA = (2 * Math.PI) / SIDEREAL_DAY;

describe("the Earth's numbers (section 1 of the brief)", () => {
  it("the spin is 7.29212e-5 rad/s; a point on the equator moves at 465 m/s = 1,674 km/h", () => {
    expect(EARTH_OMEGA).toBeCloseTo(7.29212e-5, 10);
    expect(equatorSpeedMs(EARTH, EARTH_OMEGA)).toBeCloseTo(OMEGA * A, 9);
    expect(equatorSpeedMs(EARTH, EARTH_OMEGA)).toBeCloseTo(465.1, 1);
    expect(msToKmh(equatorSpeedMs(EARTH, EARTH_OMEGA))).toBeCloseTo(1674.4, 0);
    expect(groundSpeedMs(EARTH, EARTH_OMEGA, 45)).toBeCloseTo(465.1 * Math.SQRT1_2, 1);
    expect(groundSpeedMs(EARTH, EARTH_OMEGA, 90)).toBeCloseTo(0, 8);
  });
  it("the outward push at the equator is 0.0339 m/s^2: 0.346 % of gravity, about 1/289 of your weight; a 100 kg person reads 0.35 kg lighter", () => {
    const g = GM / (A * A);
    expect(surfaceGravity(EARTH)).toBeCloseTo(g, 12);
    expect(g).toBeCloseTo(9.798, 3);
    const eq = spinPush(EARTH, EARTH_OMEGA, 0);
    expect(eq.outward).toBeCloseTo(OMEGA * OMEGA * A, 14);
    expect(eq.outward).toBeCloseTo(0.0339, 4);
    expect(eq.up).toBeCloseTo(eq.outward, 14);
    expect(eq.towardEquator).toBe(0);
    expect(weightShare(EARTH, EARTH_OMEGA, 0)).toBeCloseTo(0.003461, 5);
    expect(oneInEquatorShare(EARTH, EARTH_OMEGA)).toBeCloseTo(288.9, 0);
    expect(lighterByKg(100, EARTH, EARTH_OMEGA, 0)).toBeCloseTo(0.346, 3);
  });
  it("at 45 degrees the push is cos(45) of the equator's, the upward part cos^2(45) = half, and the part along the ground sin cos = half; nothing at the poles", () => {
    const eq = spinPush(EARTH, EARTH_OMEGA, 0).outward, p45 = spinPush(EARTH, EARTH_OMEGA, 45);
    expect(p45.outward / eq).toBeCloseTo(Math.SQRT1_2, 12);
    expect(p45.up / eq).toBeCloseTo(0.5, 12);
    expect(p45.towardEquator / eq).toBeCloseTo(0.5, 12);
    expect(Math.hypot(p45.up, p45.towardEquator)).toBeCloseTo(p45.outward, 14);
    for (const lat of [90, -90]) expect(spinPush(EARTH, EARTH_OMEGA, lat).outward).toBeCloseTo(0, 14);
    expect(spinPush(EARTH, EARTH_OMEGA, -30)).toEqual(spinPush(EARTH, EARTH_OMEGA, 30)); // symmetric about the equator
  });
  it("the same share by vector geometry: the radial part of (the push vector) over g, at five latitudes", () => {
    for (const lat of [0, 20, 45, 70, 89]) {
      const la = lat * DEG, r: [number, number, number] = [Math.cos(la), Math.sin(la), 0]; // unit radius vector, spin axis +y
      const rho: [number, number, number] = [A * Math.cos(la), 0, 0]; // from the axis to the point, in the plane: x only
      const push: [number, number, number] = [OMEGA * OMEGA * rho[0], 0, 0];
      const radial = push[0] * r[0] + push[1] * r[1] + push[2] * r[2];
      expect(radial / (GM / (A * A)), `${lat}`).toBeCloseTo(weightShare(EARTH, EARTH_OMEGA, lat), 14);
    }
  });
  it("one turn per sidereal day: the day length and angular rate invert each other", () => {
    expect(dayLengthS(angularRate(SIDEREAL_DAY))).toBeCloseTo(SIDEREAL_DAY, 8);
    expect(spinMultiple(EARTH_OMEGA)).toBe(1);
    expect(spinMultiple(angularRate(SIDEREAL_DAY / 5))).toBeCloseTo(5, 12);
  });
});

describe("the critical day: the slider that lifts things off", () => {
  it("is 2 pi sqrt(a^3 / GM) = 5,069 s = 84.5 minutes, 17.0 times faster than today", () => {
    expect(criticalDayS(EARTH)).toBeCloseTo(2 * Math.PI * Math.sqrt(A ** 3 / GM), 6);
    expect(criticalDayS(EARTH) / 60).toBeCloseTo(84.49, 1);
    expect(criticalSpinMultiple(EARTH)).toBeCloseTo(16.997, 2);
    expect(criticalAngularRate(EARTH) * A).toBeCloseTo(Math.sqrt(GM / A), 9); // the speed of a circular orbit at the surface, 7.9 km/s
    expect(Math.sqrt(GM / A) / 1000).toBeCloseTo(7.905, 2);
  });
  it("at that rate the upward push equals gravity at the equator exactly; below it nothing lifts, above it the equator lifts first", () => {
    const wc = criticalAngularRate(EARTH);
    expect(spinPush(EARTH, wc, 0).up).toBeCloseTo(surfaceGravity(EARTH), 12);
    expect(liftsOff(EARTH, wc, 0)).toBe(true);
    expect(liftsOff(EARTH, wc * 0.999, 0)).toBe(false);
    expect(liftOffHalfWidthDeg(EARTH, wc * 0.999)).toBeNull();
    expect(liftOffHalfWidthDeg(EARTH, wc)).toBeNull(); // not past it: the equator only just touches
    expect(liftOffHalfWidthDeg(EARTH, wc * 1.001)).toBeCloseTo(Math.acos(1 / 1.001) / DEG, 10);
  });
  it("past it the band that lifts is |lat| < acos(wc / w): 48.2 degrees at 1.5x, 60 degrees at 2x, 84.3 at 10x; the poles never lift; the band widens with the spin", () => {
    const wc = criticalAngularRate(EARTH);
    expect(liftOffHalfWidthDeg(EARTH, 1.5 * wc)).toBeCloseTo(48.19, 2);
    expect(liftOffHalfWidthDeg(EARTH, 2 * wc)).toBeCloseTo(60, 10);
    expect(liftOffHalfWidthDeg(EARTH, 10 * wc)).toBeCloseTo(84.26, 2);
    let prev = 0;
    for (const m of [1.01, 1.1, 1.5, 2, 5, 20, 100]) {
      const w = liftOffHalfWidthDeg(EARTH, m * wc)!;
      expect(w).toBeGreaterThan(prev);
      expect(w).toBeLessThan(90);
      prev = w;
      expect(liftsOff(EARTH, m * wc, 90)).toBe(false);
      expect(liftsOff(EARTH, m * wc, -90)).toBe(false);
    }
  });
  it("the band agrees with the latitude-by-latitude test (the equator first, then the others in order of latitude) at 3x the critical rate", () => {
    const w = 3 * criticalAngularRate(EARTH), half = liftOffHalfWidthDeg(EARTH, w)!;
    for (let lat = -90; lat <= 90; lat += 0.5) expect(liftsOff(EARTH, w, lat), `${lat}`).toBe(Math.abs(lat) < half - 1e-9 || Math.abs(Math.abs(lat) - half) < 1e-9);
  });
  it("sliders: twice the mass makes the critical spin sqrt(2) times faster; half the radius 2 sqrt(2) times; the tests use Earth-sized planets with those multiples", () => {
    const base = criticalAngularRate(EARTH);
    expect(criticalAngularRate(planetFrom(2, 1)) / base).toBeCloseTo(Math.SQRT2, 12);
    expect(criticalAngularRate(planetFrom(1, 0.5)) / base).toBeCloseTo(2 * Math.SQRT2, 12);
    expect(criticalDayS(planetFrom(2, 1)) / criticalDayS(EARTH)).toBeCloseTo(1 / Math.SQRT2, 12);
    const light: Planet = planetFrom(0.1, 1);
    expect(surfaceGravity(light) / surfaceGravity(EARTH)).toBeCloseTo(0.1, 12);
    expect(weightShare(light, EARTH_OMEGA, 0) / weightShare(EARTH, EARTH_OMEGA, 0)).toBeCloseTo(10, 10); // a weaker planet turning at today's rate loses ten times the share
  });
  it("spinState: at the equator the net hold-down falls to zero at the critical rate and the object is flagged lifting; at the pole it is unchanged at any rate", () => {
    const wc = criticalAngularRate(EARTH);
    expect(spinState(EARTH, wc, 0).netDown).toBeCloseTo(0, 12);
    expect(spinState(EARTH, 0.5 * wc, 0).share).toBeCloseTo(0.25, 12);
    expect(spinState(EARTH, 7 * wc, 90).netDown).toBeCloseTo(surfaceGravity(EARTH), 12);
    expect(spinState(EARTH, 2 * wc, 0).lifts).toBe(true);
  });
});

describe("the arrows drawn to scale", () => {
  it("the push arrow is in the ratio of the two accelerations: 300 px of gravity gives 1.04 px of push at the Earth's equator", () => {
    const a = arrowLengthsPx(surfaceGravity(EARTH), spinPush(EARTH, EARTH_OMEGA, 0).up, 300);
    expect(a.gravityPx).toBe(300);
    expect(a.ratio).toBeCloseTo(weightShare(EARTH, EARTH_OMEGA, 0), 14);
    expect(a.pushPx).toBeCloseTo(300 * a.ratio, 12);
    expect(a.pushPx).toBeCloseTo(1.04, 2);
    expect(arrowLengthsPx(10, 0, 200).pushPx).toBe(0);
    expect(arrowLengthsPx(0, 5, 200).ratio).toBe(0); // no gravity: no ratio to draw
  });
  it("two arrows at two latitudes keep their ratio under any gravity length (the scale is one scale)", () => {
    const g = surfaceGravity(EARTH);
    const eq = arrowLengthsPx(g, spinPush(EARTH, EARTH_OMEGA, 0).outward, 250), mid = arrowLengthsPx(g, spinPush(EARTH, EARTH_OMEGA, 45).outward, 250);
    expect(mid.pushPx / eq.pushPx).toBeCloseTo(Math.SQRT1_2, 12);
    const eq2 = arrowLengthsPx(g, spinPush(EARTH, EARTH_OMEGA, 0).outward, 80);
    expect(eq2.pushPx / eq.pushPx).toBeCloseTo(80 / 250, 12);
  });
  it("the magnifier brings a hair-thin arrow up to a visible length and says by how much; a long enough arrow is left alone", () => {
    expect(magnifierFactor(1.04, 24)).toBeCloseTo(23.08, 1);
    expect(magnifierFactor(30, 24)).toBe(1);
    expect(magnifierFactor(0, 24)).toBe(1);
    expect(1.04 * magnifierFactor(1.04, 24)).toBeCloseTo(24, 10);
  });
});

describe("gravity with height", () => {
  const R = EARTH_MEAN_RADIUS_M;
  it("97 % of the surface value at 100 km and 88 % at the ISS (402.3 km, NASA's figure), by the inverse-square law and by Newton's law directly", () => {
    expect(gravityFractionAtHeight(R, MARKED_HEIGHTS_M.karmanLine)).toBeCloseTo(0.9693, 4);
    expect(gravityFractionAtHeight(R, MARKED_HEIGHTS_M.iss)).toBeCloseTo(0.8847, 4);
    for (const h of [100_000, 402_300]) {
      const direct = (GM / ((R + h) * (R + h))) / (GM / (R * R)); // GM cancels: a second route to the same ratio
      expect(gravityFractionAtHeight(R, h)).toBeCloseTo(direct, 14);
      expect(gravityAtHeight(STANDARD_GRAVITY, R, h) / STANDARD_GRAVITY).toBeCloseTo(direct, 14);
    }
    expect(gravityAtHeight(9.8, R, 0)).toBe(9.8);
  });
  it("it falls by 2 h / R for small heights, by a quarter at one radius up, and falls monotonically", () => {
    expect(1 - gravityFractionAtHeight(R, 1000)).toBeCloseTo((2 * 1000) / R, 6);
    expect(gravityFractionAtHeight(R, R)).toBeCloseTo(0.25, 14);
    let prev = 2;
    for (let h = 0; h <= 1e6; h += 5e4) { const f = gravityFractionAtHeight(R, h); expect(f).toBeLessThan(prev); prev = f; }
  });
});

describe("moving with the Earth: the throw", () => {
  const g = GM / (A * A) - OMEGA * OMEGA * A; // the effective gravity a thrower at the equator feels: the spin's push is already in it
  it("thrown at 10 m/s at the equator a ball is in the air 2.04 s, rises 5.1 m and lands 1.04 mm west of where it left (4/3 omega v0^3 / g^2)", () => {
    const t = verticalThrow(10, g, OMEGA, 0);
    expect(t.flightTimeS).toBeCloseTo(2.0, 1);
    expect(t.apexM).toBeCloseTo(5.1, 1);
    expect(t.landingEastM).toBeCloseTo(-(4 / 3) * OMEGA * 1000 / (g * g), 12);
    expect(t.landingEastM * 1000).toBeCloseTo(-1.0, 1);
    expect(t.landingEastM).toBeLessThan(0);
    expect(t.driftOverApex).toBeLessThan(3e-4);
  });
  it("the drift is zero at the poles and cos(latitude) of the equator's elsewhere", () => {
    const eq = verticalThrow(10, g, OMEGA, 0).landingEastM;
    expect(verticalThrow(10, g, OMEGA, 90).landingEastM).toBeCloseTo(0, 14);
    expect(verticalThrow(10, g, OMEGA, 60).landingEastM / eq).toBeCloseTo(0.5, 12);
    expect(verticalThrow(10, g, OMEGA, -60).landingEastM).toBe(verticalThrow(10, g, OMEGA, 60).landingEastM);
  });
  it("the Earth-frame path ends where the closed form says, and starts at the origin", () => {
    const t = verticalThrow(25, 9.8, OMEGA, 40);
    const end = throwPositionEarthFrame(25, 9.8, OMEGA, 40, t.flightTimeS);
    expect(end.upM).toBeCloseTo(0, 10);
    expect(end.eastM).toBeCloseTo(t.landingEastM, 12);
    expect(throwPositionEarthFrame(25, 9.8, OMEGA, 40, 0)).toEqual({ eastM: -0, upM: 0 });
  });
  it("route 2, the inertial argument: conservation of angular momentum gives the same landing to 0.1 % at five latitudes and three speeds", () => {
    for (const lat of [0, 30, 45, 60, 80]) for (const v0 of [5, 10, 30]) {
      const gl = 9.8, a = verticalThrow(v0, gl, OMEGA, lat).landingEastM, b = throwLandingByAngularMomentum(v0, gl, OMEGA, lat, A);
      expect(Math.abs(b / a - 1), `${lat} ${v0}`).toBeLessThan(1e-3);
    }
  });
  /** Route 3: a full three-dimensional integration in the rotating frame, local east-north-up axes, Coriolis acceleration -2 Omega x v with the spin vector Omega = w (cos lat north + sin lat up). RK4. */
  function rotatingFrameLanding(v0: number, gl: number, omega: number, latDeg: number, dt: number): number {
    const la = latDeg * DEG, Om: [number, number, number] = [0, omega * Math.cos(la), omega * Math.sin(la)]; // (east, north, up)
    const acc = (v: [number, number, number]): [number, number, number] => [
      -2 * (Om[1] * v[2] - Om[2] * v[1]), -2 * (Om[2] * v[0] - Om[0] * v[2]), -gl - 2 * (Om[0] * v[1] - Om[1] * v[0]),
    ];
    let p: [number, number, number] = [0, 0, 0], v: [number, number, number] = [0, 0, v0];
    for (let i = 0; i < 100_000; i++) {
      const k1v = acc(v), k1p = v;
      const v2: [number, number, number] = [v[0] + 0.5 * dt * k1v[0], v[1] + 0.5 * dt * k1v[1], v[2] + 0.5 * dt * k1v[2]], k2v = acc(v2);
      const v3: [number, number, number] = [v[0] + 0.5 * dt * k2v[0], v[1] + 0.5 * dt * k2v[1], v[2] + 0.5 * dt * k2v[2]], k3v = acc(v3);
      const v4: [number, number, number] = [v[0] + dt * k3v[0], v[1] + dt * k3v[1], v[2] + dt * k3v[2]], k4v = acc(v4);
      const nv: [number, number, number] = [0, 1, 2].map((j) => v[j]! + (dt / 6) * (k1v[j]! + 2 * k2v[j]! + 2 * k3v[j]! + k4v[j]!)) as [number, number, number];
      const np: [number, number, number] = [0, 1, 2].map((j) => p[j]! + (dt / 6) * (k1p[j]! + 2 * v2[j]! + 2 * v3[j]! + v4[j]!)) as [number, number, number];
      if (np[2] < 0) { // landed: interpolate the east position at up = 0
        const f = p[2]! / (p[2]! - np[2]);
        return p[0]! + f * (np[0] - p[0]!);
      }
      p = np; v = nv;
    }
    throw new Error("no landing");
  }
  it("route 3, a full 3-D rotating-frame integration (exact Coriolis, no first-order shortcut) agrees to 0.05 % at 0, 45 and 80 degrees", () => {
    for (const lat of [0, 45, 80]) {
      const closed = verticalThrow(10, 9.8, OMEGA, lat).landingEastM, num = rotatingFrameLanding(10, 9.8, OMEGA, lat, 1e-3);
      expect(Math.abs(num / closed - 1), `${lat}`).toBeLessThan(5e-4);
    }
  });
  it("the north-south drift of a vertical throw is second order in the spin: far below the east-west one", () => {
    // checked through the same integrator: the north component stays under 5e-4 of the east at 45 degrees
    const la = 45 * DEG, Om: [number, number, number] = [0, OMEGA * Math.cos(la), OMEGA * Math.sin(la)];
    let p: [number, number, number] = [0, 0, 0], v: [number, number, number] = [0, 0, 10];
    const dt = 1e-3;
    for (let i = 0; i < 2000; i++) {
      const a: [number, number, number] = [-2 * (Om[1] * v[2] - Om[2] * v[1]), -2 * (Om[2] * v[0] - Om[0] * v[2]), -9.8 - 2 * (Om[0] * v[1] - Om[1] * v[0])];
      v = [v[0] + a[0] * dt, v[1] + a[1] * dt, v[2] + a[2] * dt];
      p = [p[0] + v[0] * dt, p[1] + v[1] * dt, p[2] + v[2] * dt];
    }
    expect(Math.abs(p[1])).toBeLessThan(5e-4 * Math.abs(p[0])); // about 1e-4 of it: of order omega * flight time
  });
  /** Route 4, frame consistency: the same throw in the INERTIAL frame, at the equator, under central gravity GM/r^2 (no centrifugal term, no Coriolis): the ball is launched with the ground's speed plus v0 up.
   *  Where it lands, measured against the ground that has turned meanwhile, must be the rotating-frame answer. */
  function inertialEquatorialLanding(v0: number, dt: number): { eastM: number; flightS: number } {
    const R = A, w = OMEGA;
    let x = R, y = 0, vx = v0, vy = w * R; // x radial (up), y along the ground's motion (east); launch at t = 0 from (R, 0)
    const accel = (px: number, py: number): [number, number] => { const r = Math.hypot(px, py), k = -GM / (r * r * r); return [k * px, k * py]; };
    let t = 0;
    for (let i = 0; i < 100_000; i++) {
      const [a1x, a1y] = accel(x, y);
      const [a2x, a2y] = accel(x + 0.5 * dt * vx, y + 0.5 * dt * vy);
      const mx = vx + 0.5 * dt * a1x, my = vy + 0.5 * dt * a1y;
      const [a3x, a3y] = accel(x + 0.5 * dt * mx, y + 0.5 * dt * my);
      const m2x = vx + 0.5 * dt * a2x, m2y = vy + 0.5 * dt * a2y;
      const [a4x, a4y] = accel(x + dt * m2x, y + dt * m2y);
      const m3x = vx + dt * a3x, m3y = vy + dt * a3y;
      const nx = x + (dt / 6) * (vx + 2 * mx + 2 * m2x + m3x), ny = y + (dt / 6) * (vy + 2 * my + 2 * m2y + m3y);
      const nvx = vx + (dt / 6) * (a1x + 2 * a2x + 2 * a3x + a4x), nvy = vy + (dt / 6) * (a1y + 2 * a2y + 2 * a3y + a4y);
      const tn = t + dt;
      if (Math.hypot(nx, ny) < R && i > 0) { // crossed the ground: interpolate by radius
        const r0 = Math.hypot(x, y), r1 = Math.hypot(nx, ny), f = (r0 - R) / (r0 - r1), tl = t + f * dt;
        const ang = Math.atan2(y + f * (ny - y), x + f * (nx - x));
        return { eastM: R * (ang - w * tl), flightS: tl };
      }
      x = nx; y = ny; vx = nvx; vy = nvy; t = tn;
    }
    throw new Error("no landing");
  }
  it("route 4, frame consistency: the throw integrated in the inertial frame (central gravity only) lands where the Earth-frame formula says, 1.0 mm west, after the same 2.04 s", () => {
    const geff = GM / (A * A) - OMEGA * OMEGA * A;
    const inertial = inertialEquatorialLanding(10, 1e-3), earth = verticalThrow(10, geff, OMEGA, 0);
    expect(inertial.flightS).toBeCloseTo(earth.flightTimeS, 3);
    expect(inertial.eastM).toBeLessThan(0);
    expect(Math.abs(inertial.eastM / earth.landingEastM - 1)).toBeLessThan(5e-3);
  });
  it("an aircraft cabin at 900 km/h and the ground at 1,674 km/h are the same case: a drink poured in the cabin and a ball thrown on the ground both have the same horizontal speed as what holds them", () => {
    // in a frame that moves with the holder a vertical throw has no horizontal speed; the check is the arithmetic the page prints
    expect(kmhToMs(900)).toBeCloseTo(250, 9);
    expect(msToKmh(equatorSpeedMs(EARTH, EARTH_OMEGA))).toBeGreaterThan(900);
  });
});

describe("we feel changes of speed: the turn's acceleration against a car's", () => {
  it("the turn's acceleration at the equator is the same 0.0339 m/s^2 as the outward push; a car going 0 to 100 km/h in 9.3 s averages 2.99 m/s^2, 88 times more", () => {
    expect(turnAccelerationMs2(EARTH, EARTH_OMEGA, 0)).toBeCloseTo(spinPush(EARTH, EARTH_OMEGA, 0).outward, 14);
    const car = averageAcceleration(kmhToMs(100), 9.3);
    expect(car).toBeCloseTo(2.987, 3);
    expect(car / turnAccelerationMs2(EARTH, EARTH_OMEGA, 0)).toBeCloseTo(88.1, 0);
  });
});
