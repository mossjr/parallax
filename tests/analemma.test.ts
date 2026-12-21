import { describe, expect, it } from "vitest";
import { analemmaEpochs, analemmaKeyDates, analemmaPoints, analemmaSummary, clockHours, eotSentence, standardOffsetHours } from "../src/core/analemma";
import { sunAltAz } from "../src/core/astro";

const YEAR = 2026;

describe("analemma core", () => {
  it("samples one year every 4 days from 1 January at one fixed clock time (92 points in a 365-day year)", () => {
    const eps = analemmaEpochs(YEAR, 10, 14.5, 4);
    expect(eps).toHaveLength(92);
    expect(eps[0]!.doy).toBe(0);
    expect(eps[91]!.doy).toBe(364);
    for (const e of eps) expect(clockHours(e.epochMs, 10)).toBeCloseTo(14.5, 9);
    expect(analemmaEpochs(2024, 0, 12, 4)).toHaveLength(92); // leap year: 366 days, 0..364 step 4 (the 366th day is not a sample)
    expect(analemmaEpochs(YEAR, 0, 12, 1)).toHaveLength(365);
  });

  it("uses the zone's standard time, so a daylight-saving change makes no jump", () => {
    expect(standardOffsetHours("Australia/Brisbane", YEAR)).toBe(10);
    expect(standardOffsetHours("Australia/Sydney", YEAR)).toBe(10); // DST in January, standard in July: the smaller one
    expect(standardOffsetHours("Europe/London", YEAR)).toBe(0);
    expect(standardOffsetHours("America/New_York", YEAR)).toBe(-5);
    expect(standardOffsetHours("Asia/Kolkata", YEAR)).toBe(5.5);
    expect(standardOffsetHours("UTC", YEAR)).toBe(0);
  });

  it("the equation of time peaks at about +16.4 min in early November and bottoms at about -14.2 min in mid February (apparent minus mean)", () => {
    const pts = analemmaPoints(51.5, -0.12, 0, YEAR, 1, 12);
    const s = analemmaSummary(pts);
    expect(s.eotMax.min).toBeGreaterThan(16.0);
    expect(s.eotMax.min).toBeLessThan(16.8);
    expect(s.eotMax.doy).toBeGreaterThanOrEqual(302); // 1 November is doy 304
    expect(s.eotMax.doy).toBeLessThanOrEqual(309);
    expect(s.eotMin.min).toBeGreaterThan(-14.6);
    expect(s.eotMin.min).toBeLessThan(-13.8);
    expect(s.eotMin.doy).toBeGreaterThanOrEqual(39);
    expect(s.eotMin.doy).toBeLessThanOrEqual(43);
    // the smaller extremes: about +3.6 in mid May, about -6.5 in late July
    const may = pts.filter((p) => p.doy >= 125 && p.doy <= 145);
    expect(Math.max(...may.map((p) => p.eotMin))).toBeGreaterThan(3.3);
    expect(Math.max(...may.map((p) => p.eotMin))).toBeLessThan(3.9);
    const jul = pts.filter((p) => p.doy >= 200 && p.doy <= 220);
    expect(Math.min(...jul.map((p) => p.eotMin))).toBeGreaterThan(-6.9);
    expect(Math.min(...jul.map((p) => p.eotMin))).toBeLessThan(-6.2);
  });

  it("the declination runs +-23.44 degrees", () => {
    const s = analemmaSummary(analemmaPoints(0, 0, 0, YEAR, 1, 12));
    expect(s.maxDeclDeg).toBeCloseTo(23.44, 1);
    expect(s.minDeclDeg).toBeCloseTo(-23.44, 1);
  });

  it("the track in the (equation of time, declination) plane is a figure 8: it crosses itself exactly once", () => {
    const pts = analemmaPoints(0, 0, 0, YEAR, 1, 12);
    const n = pts.length;
    const seg = (i: number): number[] => {
      const a = pts[i]!;
      const b = pts[(i + 1) % n]!;
      return [a.eotMin, a.declDeg, b.eotMin, b.declDeg];
    };
    const d = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const cross = (a: number[], b: number[]): boolean => {
      const d1 = d(a[0]!, a[1]!, a[2]!, a[3]!, b[0]!, b[1]!);
      const d2 = d(a[0]!, a[1]!, a[2]!, a[3]!, b[2]!, b[3]!);
      const d3 = d(b[0]!, b[1]!, b[2]!, b[3]!, a[0]!, a[1]!);
      const d4 = d(b[0]!, b[1]!, b[2]!, b[3]!, a[2]!, a[3]!);
      return d1 * d2 < 0 && d3 * d4 < 0;
    };
    let crossings = 0;
    for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) if (!(i === 0 && j === n - 1) && cross(seg(i), seg(j))) crossings++;
    expect(crossings).toBe(1);
  });

  it("the figure's height range is the declination range (46.9 degrees) at London's noon, and the Sun is in the north at noon in Hervey Bay", () => {
    const london = analemmaPoints(51.5, -0.12, 0, YEAR, 1, 12);
    const sl = analemmaSummary(london);
    expect(sl.spanDeg).toBeGreaterThan(46.0);
    expect(sl.spanDeg).toBeLessThan(47.5);
    expect(sl.maxAltDeg).toBeCloseTo(90 - 51.5 + 23.44, 0);
    expect(sl.minAltDeg).toBeCloseTo(90 - 51.5 - 23.44, 0);
    for (const p of london) expect(Math.abs(p.azDeg - 180)).toBeLessThan(25); // facing south at noon (mean noon is within 16 min of the Sun's noon)
    const hb = analemmaPoints(-25.3, 152.85, 10, YEAR, 1, 12);
    const sh = analemmaSummary(hb);
    expect(sh.maxAltDeg).toBeGreaterThan(85); // the Sun is nearly overhead around the December solstice
    expect(sh.minAltDeg).toBeCloseTo(90 - 25.3 - 23.44, 0);
    const north = hb.filter((p) => p.azDeg < 90 || p.azDeg > 270).length;
    expect(north).toBeGreaterThan(250);
  });

  it("agrees with the Sun's own altitude and azimuth at the same instant", () => {
    const pts = analemmaPoints(-25.3, 152.85, 10, YEAR, 4, 15.25);
    for (const p of [pts[0]!, pts[30]!, pts[60]!, pts[91]!]) {
      const a = sunAltAz({ lat: -25.3, lon: 152.85 }, p.epochMs);
      expect(p.altDeg).toBeCloseTo(a.altDeg, 9);
      expect(p.azDeg).toBeCloseTo(a.azDeg, 9);
    }
  });

  it("finds the equinoxes and solstices by name", () => {
    const k = analemmaKeyDates(YEAR, 0, 12);
    expect(k.map((x) => x.name)).toEqual(["March equinox", "June solstice", "September equinox", "December solstice"]);
    expect(k.map((x) => x.kind)).toEqual(["equinox", "solstice", "equinox", "solstice"]);
    expect(k[0]!.doy).toBeGreaterThanOrEqual(77);
    expect(k[0]!.doy).toBeLessThanOrEqual(80);
    expect(k[1]!.doy).toBeGreaterThanOrEqual(170);
    expect(k[1]!.doy).toBeLessThanOrEqual(172);
    expect(k[2]!.doy).toBeGreaterThanOrEqual(264);
    expect(k[2]!.doy).toBeLessThanOrEqual(266);
    expect(k[3]!.doy).toBeGreaterThanOrEqual(354);
    expect(k[3]!.doy).toBeLessThanOrEqual(356);
  });

  it("words the equation of time", () => {
    expect(eotSentence(-14.2)).toBe("Sun 14 min behind the clock");
    expect(eotSentence(16.4)).toBe("Sun 16 min ahead of the clock");
    expect(eotSentence(0.2)).toBe("Sun on the clock");
  });
});
