// Demo 7's Mariana Trench cross-section: the cited profile file, its parser, and the maths on it. The oracle reads the same file with its own arithmetic (metres on the sphere, degrees).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SCALE_CLAIMS } from "../src/core/scale-sources";
import { sourceById } from "../src/core/sources";
import { KM_PER_DEG_LAT, TRENCH_CITED_DEPTH_M, parseTrenchProfile, trenchDeepestSample, trenchDepthAtKm, trenchKmDepth, trenchWallSlopesDeg } from "../src/core/trench";

const raw = JSON.parse(readFileSync(new URL("../public/data/trench-gebco2020.json", import.meta.url), "utf8")) as { points: [number, number][]; sourceIds: string[] };
const profile = parseTrenchProfile(raw);
const R = 6371.0088;
const claimOf = (id: string) => SCALE_CLAIMS.find((c) => c.id === id)!;

describe("the profile file", () => {
  it("has 112 points from 10.20 N to 12.50 N along 142.592 E, increasing, every value a whole number of metres below the surface of the grid's cell", () => {
    expect(profile.points).toHaveLength(112);
    expect(profile.points[0]!.latDeg).toBe(10.2);
    expect(profile.points[111]!.latDeg).toBe(12.5);
    expect(profile.longitudeDeg).toBe(142.592);
    for (const p of profile.points) expect(Number.isInteger(p.elevationM)).toBe(true);
  });
  it("is spaced 0.01 degree (1.1 km) from 10.97 to 11.77 N and 0.05 degree (5.6 km) outside it, except the two joins (10.95 to 10.97 is 0.02, 11.77 to 11.80 is 0.03)", () => {
    const lats = profile.points.map((p) => p.latDeg);
    for (let i = 1; i < lats.length; i++) {
      const a = lats[i - 1]!;
      const c = lats[i]!;
      const step = Math.round((c - a) * 100) / 100;
      const want = a >= 10.97 - 1e-9 && c <= 11.77 + 1e-9 ? 0.01 : a === 10.95 ? 0.02 : a === 11.77 ? 0.03 : 0.05;
      expect(step, `${a} to ${c}`).toBe(want);
    }
  });
  it("its sources are registered, with the grid's DOI on the page and the terms page", () => {
    for (const id of raw.sourceIds) expect(sourceById(id), id).toBeDefined();
    expect(claimOf("scale.trench.doi").quote).toContain("doi:10.5285/a29c5465-b138-234d-e053-6c86abc040b9");
    expect(claimOf("scale.trench.doi").sourceIds).toEqual(["gebco-2020", "bodc-gebco-2020"]);
    expect(claimOf("scale.trench.terms").quote).toMatch(/public domain/);
    expect(claimOf("scale.trench.record").value).toBe(TRENCH_CITED_DEPTH_M);
  });
  it("four samples were read again from the public service on 2026-12-18 and matched: 10.97 N 6,371 m, 11.37 N 10,927 m, 11.77 N 4,330 m, 12.5 N 3,906 m", () => {
    const at = (lat: number) => profile.points.find((p) => p.latDeg === lat)!.elevationM;
    expect([at(10.97), at(11.37), at(11.77), at(12.5)]).toEqual([-6371, -10927, -4330, -3906]);
  });
});

describe("the maths", () => {
  it("a degree of latitude is 111.195 km on the demo's sphere, and the Deep is at 0 km", () => {
    expect(KM_PER_DEG_LAT).toBeCloseTo((2 * Math.PI * R) / 360, 9);
    const pts = trenchKmDepth(profile);
    const deep = pts.find((p) => Math.abs(p[0]) < 1e-9)!;
    expect(deep[1]).toBe(10927);
    expect(pts[0]![0]).toBeCloseTo((10.2 - 11.37) * 111.195, 2);
  });
  it("the grid's lowest sample is 10,927 m, 8 m above NOAA's 10,935 m, inside NOAA's plus or minus 6 m only if the cell is allowed its width; Methods lists the two figures", () => {
    const [km, d] = trenchDeepestSample(profile);
    expect(km).toBeCloseTo(0, 9);
    expect(d).toBe(10927);
    expect(TRENCH_CITED_DEPTH_M - d).toBe(8);
  });
  it("depth between samples is linear, equals the sample at a sample, and is null outside the profile", () => {
    const pts = profile.points;
    const km = (lat: number) => (lat - 11.37) * ((2 * Math.PI * R) / 360);
    expect(trenchDepthAtKm(profile, km(11.05))).toBeCloseTo(-pts.find((p) => p.latDeg === 11.05)!.elevationM, 6);
    const a = pts.find((p) => p.latDeg === 11.06)!.elevationM;
    const c = pts.find((p) => p.latDeg === 11.07)!.elevationM;
    expect(trenchDepthAtKm(profile, km(11.065))).toBeCloseTo(-(a + c) / 2, 6);
    expect(trenchDepthAtKm(profile, -1000)).toBeNull();
    expect(trenchDepthAtKm(profile, 1000)).toBeNull();
    expect(trenchDepthAtKm(profile, NaN)).toBeNull();
  });
  it("the wall slopes (Aditya's 5.8 and 8.4 degrees) are computed from the profile: the mean slope from the Deep to 44.5 km, south then north, at true distance", () => {
    const [s, n] = trenchWallSlopesDeg(profile);
    expect(s).toBeCloseTo(5.8, 1);
    expect(n).toBeCloseTo(8.4, 1);
    // oracle: the same interpolation done on latitude, in degrees
    const dLat = 44.5 / ((2 * Math.PI * R) / 360);
    const interp = (lat: number): number => {
      const pts = profile.points;
      for (let i = 1; i < pts.length; i++) if (lat <= pts[i]!.latDeg) return -(pts[i - 1]!.elevationM + ((pts[i]!.elevationM - pts[i - 1]!.elevationM) * (lat - pts[i - 1]!.latDeg)) / (pts[i]!.latDeg - pts[i - 1]!.latDeg));
      throw new Error("outside");
    };
    const deep = interp(11.37);
    expect((Math.atan((deep - interp(11.37 - dLat)) / 44_500) * 180) / Math.PI).toBeCloseTo(s, 6);
    expect((Math.atan((deep - interp(11.37 + dLat)) / 44_500) * 180) / Math.PI).toBeCloseTo(n, 6);
  });
});

describe("parseTrenchProfile refuses what is not a profile", () => {
  const ok = { points: [[1, -1], [2, -2]], longitudeDeg: 1, deepLatitudeDeg: 1, sourceIds: ["gebco-2020"] };
  it("accepts a minimal one", () => expect(parseTrenchProfile(ok).points).toHaveLength(2));
  it.each([
    ["null", null],
    ["one point", { ...ok, points: [[1, -1]] }],
    ["unsorted", { ...ok, points: [[2, -1], [1, -2]] }],
    ["a text value", { ...ok, points: [[1, "x"], [2, -2]] }],
    ["no source", { ...ok, sourceIds: [] }],
    ["no longitude", { ...ok, longitudeDeg: undefined }],
  ])("%s", (_n, v) => expect(() => parseTrenchProfile(v)).toThrow());
});
