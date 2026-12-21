import { describe, expect, it } from "vitest";
import { DEFAULT_FLAT_PARAMS, flatDomeHeight } from "../src/core/flat";
import { discPoint, surfaceFrame, EARTH_RADIUS_KM } from "../src/core/geo";
import {
  DISC_SCALE_PRESETS,
  clampMatchLat,
  discPointK,
  discScaleReadout,
  domeHeightScene,
  equatorRingOnDiscKm,
  flatK,
  lightRadiusScene,
  matchLatForScale,
  matchScale,
  surfaceFrameK,
} from "../src/core/disc-scale";
import * as flights from "../src/core/flights";

const R = EARTH_RADIUS_KM;

describe("shared disc scale: k = 1 is today's map, bit for bit", () => {
  it("flatK of the stock parameters is exactly 1, and of the pole is exactly 1", () => {
    expect(flatK(DEFAULT_FLAT_PARAMS)).toBe(1);
    expect(matchScale(90)).toBe(1);
    expect(flatK({ matchLatDeg: 90 })).toBe(1);
  });
  it("discPointK(k = 1) equals discPoint, and surfaceFrameK(k = 1) equals surfaceFrame(t = 1)", () => {
    for (const [lat, lon] of [[51.5, -0.1], [-24.9, 152.4], [0, 0], [-60, 179], [89, 10]] as const) {
      expect(discPointK(lat, lon, 1)).toEqual([...discPoint(lat, lon)]);
      const a = surfaceFrameK(lat, lon, 1);
      const b = surfaceFrame(lat, lon, 1);
      for (const key of ["origin", "east", "north", "up"] as const) for (let i = 0; i < 3; i++) expect(a[key][i]).toBeCloseTo(b[key][i]!, 12);
    }
  });
  it("the dome height at k = 1 is flat.ts's", () => {
    for (const rho of [0, 0.5, 1.5, 3, Math.PI]) expect(domeHeightScene(rho, DEFAULT_FLAT_PARAMS)).toBe(flatDomeHeight(rho, DEFAULT_FLAT_PARAMS));
  });
  it("the lit circle at k = 1 is 14,153 km", () => {
    expect(lightRadiusScene(DEFAULT_FLAT_PARAMS) * R).toBeCloseTo(14153, 6);
  });
  it("flights.ts re-exports the same functions (the move kept every import working)", () => {
    expect(flights.matchScale).toBe(matchScale);
    expect(flights.matchLatForScale).toBe(matchLatForScale);
  });
});

describe("shared disc scale: invariants at k = 2/pi (equator) and other latitudes", () => {
  it("the equator ring on the disc is the globe's 40,030 km at the equator match, 62,875 km at the pole", () => {
    expect(equatorRingOnDiscKm(2 / Math.PI)).toBeCloseTo(2 * Math.PI * R, 6);
    expect(equatorRingOnDiscKm(1)).toBeCloseTo(62879, 0);
    expect(discScaleReadout(0).discRadiusKm).toBeCloseTo(12742.0176, 3);
    expect(discScaleReadout(90).discRadiusKm).toBeCloseTo(20015.1, 1);
  });
  it("presets: k = 1, 0.9003, 0.6366, 0.3001", () => {
    const ks = DISC_SCALE_PRESETS.map((p) => matchScale(p.matchLatDeg));
    expect(ks[0]).toBe(1);
    expect(ks[1]).toBeCloseTo(0.90032, 4);
    expect(ks[2]).toBeCloseTo(2 / Math.PI, 12);
    expect(ks[3]).toBeCloseTo(0.30011, 4);
  });
  it("the inverse round-trips on the range and refuses outside it", () => {
    for (const lat of [90, 60, 45, 0, -45, -75]) expect(matchLatForScale(matchScale(lat))!).toBeCloseTo(lat, 6);
    expect(matchLatForScale(0.05)).toBeNull();
  });
  it("east-west factor is 1 at the matching latitude and north-south is k", () => {
    const r = discScaleReadout(45, { lat: 45, lon: 0 });
    expect(r.eastWestFactorAt!).toBeCloseTo(1, 12);
    expect(r.northSouthFactor).toBeCloseTo(matchScale(45), 12);
    expect(discScaleReadout(90, { lat: 90, lon: 0 }).eastWestFactorAt).toBe(1);
    expect(discScaleReadout(0, { lat: 90, lon: 0 }).eastWestFactorAt).toBeCloseTo(2 / Math.PI, 12); // the pole: the limit is k
  });
  it("the lit circle rescales with k: 9,010 km at the equator scale gives a 12 hour day at the equator; the unscaled km would give no night", () => {
    const k = 2 / Math.PI;
    const chordQuarterTurn = Math.SQRT2 * k * (Math.PI / 2) * R; // sun and place on the equator ring, a quarter turn apart
    expect(14153 * k).toBeCloseTo(chordQuarterTurn, -1);
    // the largest chord between two points of that ring is its diameter, 2 R = 12,742 km, below 14,153: with the km kept, the equator never has night
    expect(2 * k * (Math.PI / 2) * R).toBeLessThan(14153);
  });
  it("the dome's rim moves with k", () => {
    const p = { ...DEFAULT_FLAT_PARAMS, matchLatDeg: 0 };
    const k = matchScale(0);
    expect(domeHeightScene(Math.PI * k, p)).toBeCloseTo(0, 12);
    expect(domeHeightScene(0, p) * R).toBeCloseTo(DEFAULT_FLAT_PARAMS.starApexHeightKm, 9);
    expect(flatK({ ...p, discK: 0.8 })).toBe(0.8);
  });
  it("clampMatchLat", () => {
    expect(clampMatchLat(-80)).toBe(-75);
    expect(clampMatchLat(100)).toBe(90);
    expect(clampMatchLat(NaN)).toBe(0); // the shared default, the Equator (D58)
    expect(clampMatchLat("x")).toBe(0);
  });
});
