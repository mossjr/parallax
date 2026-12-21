// Demo 8 physics (src/core/cyclone.ts): the Coriolis parameter, the inertial period, the turning of a free flow, the spin of a storm by hemisphere, gradient-wind balance and the two frames.
// Every check follows an INDEPENDENT route: a frictionless particle is moved on a great circle in the space frame (exact geometry, no Coriolis formula in it), carried into the
// Earth's frame, and its turning rate read off; a parcel drawn toward a low is integrated step by step on a tangent plane and its circulation read off. None of it uses the formulas under test.
import { describe, expect, it } from "vitest";
import {
  OMEGA_RAD_S, SIDEREAL_DAY_S, TC_MIN_DISTANCE_SOURCES, TC_MIN_LATITUDE_DEG, TC_MIN_LATITUDE_FROM_SOURCES_DEG, canFormAt, coriolisAcceleration, coriolisF, cycloneSpin, earthToSpace, gradientWindMs,
  groundSpeedMs, headingRateOnGround, inertialPeriodHours, inertialRadiusKm, kmToLatDeg, rossbyNumber, spaceToEarth, spinSign, turnSense, velocityEarthToSpace, velocitySpaceToEarth, type V3,
} from "../src/core/cyclone";
import { DEG, EARTH_RADIUS_KM } from "../src/core/geo";

const R = EARTH_RADIUS_KM * 1000;
const LATS = [-80, -60, -30, -10, 10, 30, 60, 80];

describe("the numbers", () => {
  it("Omega is one turn per sidereal day: 7.2921158e-5 rad/s (the textbook 7.292115e-5)", () => {
    expect(OMEGA_RAD_S * SIDEREAL_DAY_S).toBeCloseTo(2 * Math.PI, 12);
    expect(OMEGA_RAD_S).toBeCloseTo(7.292115e-5, 10);
  });
  it("f = 2 Omega sin(latitude): zero at the equator, odd in latitude, 1.458e-4 at the poles, 1.0e-4 at 43.3 degrees", () => {
    expect(coriolisF(0)).toBe(0);
    expect(coriolisF(90)).toBeCloseTo(1.4584e-4, 8);
    expect(coriolisF(-90)).toBeCloseTo(-1.4584e-4, 8);
    for (const lat of LATS) expect(coriolisF(-lat)).toBeCloseTo(-coriolisF(lat), 18);
    expect(coriolisF(43.3)).toBeCloseTo(1.0e-4, 6);
    expect(coriolisF(30)).toBeCloseTo(OMEGA_RAD_S, 15); // 2 Omega sin 30 = Omega
  });
  it("the inertial period is half a sidereal day over |sin(latitude)|: about 12 h / sin(latitude), 11.97 h at a pole, 23.9 h at 30 degrees, infinite on the equator", () => {
    expect(inertialPeriodHours(90)).toBeCloseTo(SIDEREAL_DAY_S / 2 / 3600, 9);
    expect(inertialPeriodHours(90)).toBeCloseTo(11.967, 3);
    expect(inertialPeriodHours(30)).toBeCloseTo(23.934, 3);
    expect(inertialPeriodHours(-30)).toBeCloseTo(inertialPeriodHours(30), 12);
    expect(inertialPeriodHours(0)).toBe(Infinity);
    for (const lat of LATS) expect(inertialPeriodHours(lat) * Math.abs(Math.sin(lat * DEG))).toBeCloseTo(11.967, 3);
    for (const lat of LATS) expect(inertialPeriodHours(lat) / (12 / Math.abs(Math.sin(lat * DEG)))).toBeGreaterThan(0.9972); // within 0.3 % of the "12 h / sin" shorthand
  });
  it("the inertial radius V / |f|: 10 m/s at 30 degrees is 137 km; infinite on the equator; the sign of the speed does not matter", () => {
    expect(inertialRadiusKm(10, 30)).toBeCloseTo(10 / OMEGA_RAD_S / 1000, 9);
    expect(inertialRadiusKm(10, 30)).toBeCloseTo(137.1, 0);
    expect(inertialRadiusKm(-10, 30)).toBe(inertialRadiusKm(10, 30));
    expect(inertialRadiusKm(10, 0)).toBe(Infinity);
  });
  it("the ground itself moves east at Omega R cos(latitude): 464.6 m/s on the equator on the app's sphere (465.1 with the equatorial radius), 0 at a pole", () => {
    expect(groundSpeedMs(0)).toBeCloseTo(464.58, 1);
    expect(OMEGA_RAD_S * 6378137).toBeCloseTo(465.1, 1);
    expect(groundSpeedMs(90)).toBeCloseTo(0, 6);
    expect(groundSpeedMs(60)).toBeCloseTo(groundSpeedMs(0) / 2, 6);
  });
  it("Rossby number V / (f r): small for a big slow storm, large near the equator", () => {
    expect(rossbyNumber(10, 500, 30)).toBeCloseTo(10 / (coriolisF(30) * 500e3), 9);
    expect(rossbyNumber(10, 500, 30)).toBeLessThan(0.3);
    expect(rossbyNumber(10, 500, 0)).toBe(Infinity);
    expect(rossbyNumber(10, 500, 1)).toBeGreaterThan(rossbyNumber(10, 500, 30));
  });
});

describe("the rule near the equator and the two cited distances", () => {
  it("nothing forms within the band: canFormAt, spin 'none' and sign 0 inside it, the hemisphere's sign outside", () => {
    expect(TC_MIN_LATITUDE_DEG).toBe(5);
    for (const lat of [0, 1, 4.99, -4.99, -2]) { expect(canFormAt(lat), String(lat)).toBe(false); expect(cycloneSpin(lat)).toBe("none"); expect(spinSign(lat)).toBe(0); }
    for (const lat of [5, 5.01, 26, 90]) { expect(canFormAt(lat), String(lat)).toBe(true); expect(cycloneSpin(lat)).toBe("counter-clockwise"); expect(spinSign(lat)).toBe(1); }
    for (const lat of [-5, -17, -28.5, -90]) { expect(canFormAt(lat), String(lat)).toBe(true); expect(cycloneSpin(lat)).toBe("clockwise"); expect(spinSign(lat)).toBe(-1); }
    expect(canFormAt(NaN)).toBe(false);
    expect(canFormAt(91)).toBe(false);
    expect(cycloneSpin(NaN)).toBe("none");
    expect(cycloneSpin(3, 2)).toBe("counter-clockwise"); // the band is a parameter
  });
  it("the two sources' distances as latitude: NOAA's 300 miles is 4.34 degrees, the Bureau's 500 km is 4.50; the app's 5 degrees is the rounding up of both", () => {
    expect(TC_MIN_DISTANCE_SOURCES).toEqual({ noaaMiles: 300, bomKm: 500 });
    expect(TC_MIN_LATITUDE_FROM_SOURCES_DEG.noaa).toBeCloseTo(4.342, 2);
    expect(TC_MIN_LATITUDE_FROM_SOURCES_DEG.bom).toBeCloseTo(4.496, 2);
    expect(kmToLatDeg(EARTH_RADIUS_KM * DEG)).toBeCloseTo(1, 12);
    expect(TC_MIN_LATITUDE_DEG).toBeGreaterThanOrEqual(Math.max(TC_MIN_LATITUDE_FROM_SOURCES_DEG.noaa, TC_MIN_LATITUDE_FROM_SOURCES_DEG.bom));
    expect(TC_MIN_LATITUDE_DEG - Math.max(TC_MIN_LATITUDE_FROM_SOURCES_DEG.noaa, TC_MIN_LATITUDE_FROM_SOURCES_DEG.bom)).toBeLessThan(0.7);
  });
  it("a free flow turns right in the north, left in the south, not at all on the equator", () => {
    expect([turnSense(40), turnSense(-40), turnSense(0)]).toEqual(["right", "left", "none"]);
  });
});

/* ------------------------------------------------------------------ independent route 1: a flow on the sphere, integrated as vectors in the Earth's frame */
/** The location of a point at (lat, lon) as a vector in metres. */
const pointAt = (latDeg: number, lonDeg = 0): V3 => [R * Math.cos(latDeg * DEG) * Math.cos(lonDeg * DEG), R * Math.cos(latDeg * DEG) * Math.sin(lonDeg * DEG), R * Math.sin(latDeg * DEG)];
const lenOf = (v: V3): number => Math.hypot(v[0], v[1], v[2]);
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crossV = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const wrapPi = (d: number): number => ((d + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;

type S6 = [number, number, number, number, number, number];
/**
 * A frictionless flow on the sphere, followed in the Earth's frame as vectors: the acceleration is the tangential part of -2 Omega x v (a pure vector cross product, no latitude in it),
 * plus the curvature that keeps it on the sphere. (The centrifugal pull is left out as the standard treatment does: on the real, slightly flattened Earth it is cancelled by the shape.)
 */
function flowOnSphere(latDeg: number, u: number, v: number) {
  const p0 = pointAt(latDeg);
  const north0: V3 = [-Math.sin(latDeg * DEG), 0, Math.cos(latDeg * DEG)];
  const vel0: V3 = [v * north0[0], u + v * north0[1], v * north0[2]]; // u east (+y at longitude 0), v north
  const d = (s: S6): S6 => {
    const p: V3 = [s[0], s[1], s[2]], vv: V3 = [s[3], s[4], s[5]];
    const c = crossV([0, 0, OMEGA_RAD_S], vv);
    const cor: V3 = [-2 * c[0], -2 * c[1], -2 * c[2]];
    const pn = lenOf(p);
    const radial = dot(cor, p) / (pn * pn); // remove the part of the force that is not along the surface
    const curv = dot(vv, vv) / (pn * pn); // the sphere's curvature: v^2 / R toward the centre
    return [vv[0], vv[1], vv[2], cor[0] - radial * p[0] - curv * p[0], cor[1] - radial * p[1] - curv * p[1], cor[2] - radial * p[2] - curv * p[2]];
  };
  const add = (s: S6, k: S6, h: number): S6 => s.map((x, i) => x + h * k[i]!) as S6;
  /** Heading (counter-clockwise from local east) and eastward speed after `seconds` (negative: backwards), in steps of at most 10 s. */
  const after = (seconds: number) => {
    let s: S6 = [p0[0], p0[1], p0[2], vel0[0], vel0[1], vel0[2]];
    const n = Math.max(1, Math.ceil(Math.abs(seconds) / 10)), dt = seconds / n;
    for (let i = 0; i < n; i++) {
      const k1 = d(s), k2 = d(add(s, k1, dt / 2)), k3 = d(add(s, k2, dt / 2)), k4 = d(add(s, k3, dt));
      s = s.map((x, j) => x + (dt / 6) * (k1[j]! + 2 * k2[j]! + 2 * k3[j]! + k4[j]!)) as S6;
    }
    const p: V3 = [s[0], s[1], s[2]], vv: V3 = [s[3], s[4], s[5]];
    const lat = Math.asin(p[2] / lenOf(p)), lon = Math.atan2(p[1], p[0]);
    const east: V3 = [-Math.sin(lon), Math.cos(lon), 0];
    const north: V3 = [-Math.sin(lat) * Math.cos(lon), -Math.sin(lat) * Math.sin(lon), Math.cos(lat)];
    return { heading: Math.atan2(dot(vv, north), dot(vv, east)), u: dot(vv, east), v: dot(vv, north), lat: lat / DEG };
  };
  return { after };
}

describe("a frictionless flow seen from the ground turns at -(f + u tan(latitude) / R): vector integration in the Earth's frame, with no latitude formula in the integrator", () => {
  const CASES: [number, number, number][] = [];
  for (const lat of LATS) for (const [u, v] of [[10, 0], [0, 10], [25, 15], [-30, 5], [50, -50], [0.5, 0.2]] as [number, number][]) CASES.push([lat, u, v]);
  for (const [lat, u, v] of CASES) {
    it(`latitude ${lat}, flow ${u} east ${v} north: heading rate matches (right in the north, left in the south)`, () => {
      const g = flowOnSphere(lat, u, v);
      const dt = 60; // s, central difference of the heading
      const a = g.after(-dt), b = g.after(dt);
      const measured = wrapPi(b.heading - a.heading) / (2 * dt);
      const want = headingRateOnGround(lat, u);
      expect(Math.abs(measured - want), `${lat} ${u} ${v}: ${measured} vs ${want}`).toBeLessThan(Math.abs(want) * 3e-3 + 1e-9);
      expect(Math.sign(measured)).toBe(lat > 0 ? -1 : 1); // clockwise from above in the north (a right turn), counter-clockwise in the south
    });
  }
  it("at small scale the turn is just -f: a slow flow turns a quarter of the way round in a quarter of the inertial period", () => {
    for (const lat of [15, 45, -45, 75]) {
      const g = flowOnSphere(lat, 1, 0);
      const T = inertialPeriodHours(lat) * 3600;
      const d = wrapPi(g.after(T / 4).heading - g.after(0).heading);
      expect(Math.abs(Math.abs(d) - Math.PI / 2), `lat ${lat}`).toBeLessThan(0.02);
      expect(Math.sign(d)).toBe(lat > 0 ? -1 : 1);
    }
  });
  it("the Coriolis acceleration is perpendicular to the flow, right of it in the north and left in the south, with horizontal size f V for an eastward flow", () => {
    for (const lat of [-60, -20, 20, 60]) {
      const phi = lat * DEG;
      const north: V3 = [-Math.sin(phi), 0, Math.cos(phi)];
      const v: V3 = [0, 10, 0]; // east at longitude 0
      const a = coriolisAcceleration(v);
      expect(dot(a, v)).toBeCloseTo(0, 14);
      expect(dot(a, north)).toBeCloseTo(-coriolisF(lat) * 10, 12); // south (right) of an eastward flow in the north: negative north component; positive in the south
      expect(Math.sign(dot(a, north))).toBe(lat > 0 ? -1 : 1);
    }
  });
});

describe("the two frames", () => {
  it("earthToSpace and spaceToEarth are inverses; a quarter day turns +x onto +y (east is counter-clockwise from above)", () => {
    const p: V3 = [3, -4, 5];
    for (const t of [0, 1234.5, SIDEREAL_DAY_S / 4, SIDEREAL_DAY_S, 3e5]) {
      const back = spaceToEarth(earthToSpace(p, t), t);
      for (let i = 0; i < 3; i++) expect(back[i]).toBeCloseTo(p[i]!, 9);
    }
    const q = earthToSpace([1, 0, 0], SIDEREAL_DAY_S / 4);
    expect(q[0]).toBeCloseTo(0, 12);
    expect(q[1]).toBeCloseTo(1, 12);
    expect(earthToSpace([1, 2, 3], SIDEREAL_DAY_S)[0]).toBeCloseTo(1, 9); // a whole sidereal day brings it back
  });
  it("velocities: a point fixed to the Earth is at rest in the Earth's frame and moves at Omega x p in space; and the two transformations are inverses", () => {
    for (const lat of [0, 30, -50, 89]) {
      const ps = earthToSpace(pointAt(lat), 5000);
      const vSpace = crossV([0, 0, OMEGA_RAD_S], ps);
      const vEarth = velocitySpaceToEarth(vSpace, ps, 5000);
      expect(lenOf(vEarth)).toBeCloseTo(0, 9);
      expect(lenOf(vSpace)).toBeCloseTo(groundSpeedMs(lat), 6);
      const flow: V3 = [3, -7, 2];
      const there = velocityEarthToSpace(flow, ps, 5000);
      const back = velocitySpaceToEarth(there, ps, 5000);
      for (let i = 0; i < 3; i++) expect(back[i]).toBeCloseTo(flow[i]!, 9);
    }
  });
  it("air at rest in space looks, from the ground, like a wind blowing WEST at the ground's own speed (the idea behind the 'Space' and 'Earth' views)", () => {
    const wind = velocitySpaceToEarth([0, 0, 0], pointAt(0), 0);
    expect(wind[1]).toBeCloseTo(-groundSpeedMs(0), 6); // at the equator, longitude 0: east is +y, so west is -y
    expect(wind[0]).toBeCloseTo(0, 9);
  });
});

/* ------------------------------------------------------------------ independent route 2: a parcel drawn toward a low, integrated step by step */
type S4 = [number, number, number, number];
/** A parcel on a tangent plane pulled toward the origin with acceleration G and turned by f, integrated with RK4: its angular momentum about the centre after `hours`. */
function circulation(f: number, G: number, r0: number, hours: number): number {
  const d = (s: S4): S4 => {
    const r = Math.hypot(s[0], s[1]);
    return [s[2], s[3], -G * (s[0] / r) + f * s[3], -G * (s[1] / r) - f * s[2]];
  };
  const add = (s: S4, k: S4, h: number): S4 => [s[0] + h * k[0], s[1] + h * k[1], s[2] + h * k[2], s[3] + h * k[3]];
  let s: S4 = [r0, 0, 0, 0];
  const dt = 20, n = Math.round((hours * 3600) / dt);
  for (let i = 0; i < n; i++) {
    const k1 = d(s), k2 = d(add(s, k1, dt / 2)), k3 = d(add(s, k2, dt / 2)), k4 = d(add(s, k3, dt));
    s = [0, 1, 2, 3].map((j) => s[j]! + (dt / 6) * (k1[j]! + 2 * k2[j]! + 2 * k3[j]! + k4[j]!)) as S4;
  }
  return s[0] * s[3] - s[1] * s[2];
}

describe("air drawn toward a low circulates counter-clockwise north, clockwise south, and not at all on the equator (a step-by-step integration)", () => {
  it("angular momentum about the centre has the sign of f; zero for f = 0 (the parcel just falls in a straight line)", () => {
    const G = 3e-4, r0 = 300e3;
    for (const lat of [10, 17, 26, 45, 70]) {
      expect(circulation(coriolisF(lat), G, r0, 1), `lat ${lat}`).toBeGreaterThan(0); // counter-clockwise
      expect(circulation(coriolisF(-lat), G, r0, 1), `lat ${-lat}`).toBeLessThan(0); // clockwise
    }
    expect(Math.abs(circulation(0, G, r0, 1))).toBeLessThan(1e-3 * Math.abs(circulation(coriolisF(26), G, r0, 1)));
    expect(cycloneSpin(26)).toBe("counter-clockwise");
    expect(cycloneSpin(-17)).toBe("clockwise");
  });
  it("mirror symmetry: flipping the hemisphere flips the circulation exactly; and the weaker f, the weaker the spin (so little near the equator)", () => {
    const G = 3e-4, r0 = 300e3;
    expect(circulation(coriolisF(-30), G, r0, 1)).toBeCloseTo(-circulation(coriolisF(30), G, r0, 1), 3);
    const a = Math.abs(circulation(coriolisF(2), G, r0, 1)), b = Math.abs(circulation(coriolisF(10), G, r0, 1)), c = Math.abs(circulation(coriolisF(40), G, r0, 1));
    expect(a).toBeLessThan(b);
    expect(b).toBeLessThan(c);
  });
});

describe("gradient-wind balance V^2 / r + f V = G", () => {
  it("the cyclonic root satisfies the balance; it is cyclostrophic sqrt(r G) with no rotation; rotation slows it for the same G; undefined without a low", () => {
    for (const lat of [10, 17, 26, 45, -17, -28]) {
      for (const [G, r] of [[1e-3, 50], [3e-3, 100], [1e-4, 400]] as [number, number][]) {
        const V = gradientWindMs(G, r, lat)!;
        expect(V).toBeGreaterThan(0);
        const rm = r * 1000;
        expect(V * V / rm + Math.abs(coriolisF(lat)) * V).toBeCloseTo(G, 12);
        expect(V).toBeLessThan(Math.sqrt(rm * G)); // the Coriolis term takes some of the pressure gradient
      }
    }
    expect(gradientWindMs(2e-3, 100, 0)).toBeCloseTo(Math.sqrt(100e3 * 2e-3), 9);
    expect(gradientWindMs(0, 100, 20)).toBeNull();
    expect(gradientWindMs(-1e-3, 100, 20)).toBeNull();
    expect(gradientWindMs(1e-3, 0, 20)).toBeNull();
    expect(gradientWindMs(1e-3, 100, 17)).toBeCloseTo(gradientWindMs(1e-3, 100, -17)!, 12);
  });
});
