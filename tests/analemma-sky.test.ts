// The analemma beyond the figure (src/core/analemma-sky.ts and analemma.ts): the figure's physics against independent routes, today's dot, the readouts, the outside view and the sources behind them.
// Independent routes: a closed-form altitude from the equation of time and the declination (no sidereal time, no right ascension), the published extremes of the equation of time and the obliquity, and the figure's own geometry (one crossing, two lobes).
import { describe, expect, it } from "vitest";
import { analemmaEpochs, analemmaKeyDates, analemmaPoints, clockHours, eotSentence } from "../src/core/analemma";
import { analemmaReadouts, analemmaToday, clockYearDoy, isBelowHorizon, localMeanOffsetH, subsolarAnalemma } from "../src/core/analemma-sky";
import { pointAt } from "../src/core/analemma";
import { sunAltAz, sunFull } from "../src/core/astro";
import { norm180 } from "../src/core/geo";
import { ANALEMMA_CLAIMS, ANALEMMA_SOURCES, anEntryId } from "../src/core/analemma-sources";
import { CLAIMS, SOURCE_ENTRIES } from "../src/core/sources";

const HB = { lat: -25.29, lon: 152.85, off: 10 }; // Hervey Bay, Australian Eastern Standard Time, fixed
const LON = { lat: 51.5, lon: -0.13, off: 0 };
const HOBART = { lat: -42.88, lon: 147.33, off: 10 };
const D = Math.PI / 180;
const HOUR = 3_600_000;
const YEAR = 2026;

const daysIn = (y: number): number => (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1)) / 86_400_000;
/** The Sun on day-of-year `d` (1 = 1 January) at `h` o'clock on a fixed-offset clock. */
const dayAt = (p: { lat: number; lon: number }, off: number, year: number, d: number, h: number) =>
  pointAt({ lat: p.lat, lon: p.lon }, { doy: d - 1, epochMs: Date.UTC(year, 0, d) + (h - off) * HOUR });
/** Altitude by the textbook formula from a declination and an hour angle (west positive), degrees. */
const altFormula = (latDeg: number, decDeg: number, hourAngleDeg: number): number =>
  Math.asin(Math.sin(latDeg * D) * Math.sin(decDeg * D) + Math.cos(latDeg * D) * Math.cos(decDeg * D) * Math.cos(hourAngleDeg * D)) / D;
const monthOf = (epochMs: number, off: number): number => new Date(epochMs + off * HOUR).getUTCMonth();

describe("the equation of time and the declination", () => {
  const daily = Array.from({ length: 365 }, (_, i) => dayAt({ lat: 0, lon: 0 }, 0, YEAR, i + 1, 12));
  it("the equation of time peaks at about +16.4 min in early November and bottoms at about -14.2 min in mid February", () => {
    const hi = daily.reduce((a, b) => (b.eotMin > a.eotMin ? b : a)), lo = daily.reduce((a, b) => (b.eotMin < a.eotMin ? b : a));
    expect(hi.eotMin).toBeCloseTo(16.4, 0);
    expect(hi.doy + 1).toBeGreaterThanOrEqual(300); // 27 October to 8 November
    expect(hi.doy + 1).toBeLessThanOrEqual(313);
    expect(lo.eotMin).toBeCloseTo(-14.2, 0);
    expect(lo.doy + 1).toBeGreaterThanOrEqual(38);
    expect(lo.doy + 1).toBeLessThanOrEqual(51);
  });
  it("it is zero four times a year, near 15 April, 13 June, 1 September and 25 December", () => {
    const zeros: number[] = [];
    for (let i = 1; i < daily.length; i++) if (daily[i - 1]!.eotMin * daily[i]!.eotMin < 0) zeros.push(daily[i]!.doy + 1);
    expect(zeros).toHaveLength(4);
    [105, 164, 244, 359].forEach((d, i) => expect(Math.abs(zeros[i]! - d), `zero ${i}`).toBeLessThanOrEqual(2));
  });
  it("the key dates carry the month names on any clock: March equinox, June solstice, September equinox, December solstice, with the solstices at +-23.44 degrees and the equinoxes within half a degree of zero", () => {
    for (const p of [HB, LON, HOBART, { lat: 0, lon: 170, off: 13 }, { lat: 40, lon: -120, off: -8 }]) {
      const k = analemmaKeyDates(YEAR, p.off, 12);
      expect(k.map((x) => x.name), `${p.lon}`).toEqual(["March equinox", "June solstice", "September equinox", "December solstice"]);
      expect(k.map((x) => x.month)).toEqual(["March", "June", "September", "December"]);
      expect(Math.abs(sunFull(k[0]!.epochMs).decDeg)).toBeLessThan(0.5);
      expect(Math.abs(sunFull(k[2]!.epochMs).decDeg)).toBeLessThan(0.5);
      expect(sunFull(k[1]!.epochMs).decDeg).toBeCloseTo(23.44, 2);
      expect(sunFull(k[3]!.epochMs).decDeg).toBeCloseTo(-23.44, 2);
      for (const x of k) expect(clockHours(x.epochMs, p.off)).toBeCloseTo(12, 9);
    }
    // the March equinox of 2026 was on 20 March at about 14:46 UTC: 21 March by an eastern Australian clock, 20 March in London
    expect(analemmaKeyDates(YEAR, 10, 12)[0]!.doy + 1).toBe(80);
    expect(analemmaKeyDates(YEAR, 0, 12)[0]!.doy + 1).toBe(79);
  });
  it("in (equation of time, declination) the figure crosses itself exactly once, near 9 degrees north and a minute early, and the southern lobe is the wider", () => {
    const seg = (i: number) => { const a = daily[i]!, b = daily[(i + 1) % 365]!; return [a.eotMin, a.declDeg, b.eotMin, b.declDeg] as const; };
    const hits: [number, number][] = [];
    for (let i = 0; i < 365; i++) for (let j = i + 2; j < 365; j++) {
      if (i === 0 && j === 364) continue;
      const [a, b, c, e] = seg(i), [f, g, h, k] = seg(j), den = (c - a) * (k - g) - (e - b) * (h - f);
      if (!den) continue;
      const t = ((f - a) * (k - g) - (g - b) * (h - f)) / den, u = ((f - a) * (e - b) - (g - b) * (c - a)) / den;
      if (t >= 0 && t < 1 && u >= 0 && u < 1) hits.push([a + t * (c - a), b + t * (e - b)]);
    }
    expect(hits).toHaveLength(1);
    expect(hits[0]![1]).toBeGreaterThan(7);
    expect(hits[0]![1]).toBeLessThan(11);
    expect(Math.abs(hits[0]![0])).toBeLessThan(2);
    const upper = daily.filter((x) => x.declDeg > hits[0]![1]), lower = daily.filter((x) => x.declDeg < hits[0]![1]);
    const spread = (a: typeof daily) => Math.max(...a.map((x) => x.eotMin)) - Math.min(...a.map((x) => x.eotMin));
    expect(spread(lower)).toBeGreaterThan(28);
    expect(spread(upper)).toBeLessThan(14);
  });
  it("the figure closes: 31 December is within a degree of 1 January in the sky (the angle between the two directions, so a Sun near the zenith does not count its wild azimuth)", () => {
    for (const p of [HB, LON, HOBART]) {
      const a = dayAt(p, p.off, YEAR, 1, 12), b = dayAt(p, p.off, YEAR, 365, 12);
      const cosSep = Math.sin(a.altDeg * D) * Math.sin(b.altDeg * D) + Math.cos(a.altDeg * D) * Math.cos(b.altDeg * D) * Math.cos((a.azDeg - b.azDeg) * D);
      expect(Math.acos(Math.min(1, cosSep)) / D, `${p.lat}`).toBeLessThan(1);
    }
  });
});

describe("the figure in the observer's sky", () => {
  it("INDEPENDENT ROUTE: with the clock at local mean noon the hour angle is the equation of time over 4, and the textbook altitude formula reproduces every point to 0.02 degrees in five places", () => {
    for (const p of [HB, LON, HOBART, { lat: 5, lon: 100, off: 0 }, { lat: 65, lon: 25, off: 0 }]) {
      const off = localMeanOffsetH(p.lon);
      for (const x of analemmaPoints(p.lat, p.lon, off, YEAR, 4, 12)) expect(Math.abs(x.altDeg - altFormula(p.lat, x.declDeg, x.eotMin / 4)), `${p.lat} ${x.doy}`).toBeLessThan(0.02);
    }
  });
  it("the figure's height range at local mean noon is 90 - |lat - dec| at the solstices (London 15.1 to 61.9 degrees, Hobart 23.7 to 70.6), to 0.1 degree", () => {
    const range = (p: { lat: number; lon: number }) => { const a = analemmaPoints(p.lat, p.lon, localMeanOffsetH(p.lon), YEAR, 1, 12).map((x) => x.altDeg); return [Math.min(...a), Math.max(...a)]; };
    const [lo, hi] = range(LON);
    expect(lo).toBeCloseTo(90 - 51.5 - 23.44, 1);
    expect(hi).toBeCloseTo(90 - 51.5 + 23.44, 1);
    const [hlo, hhi] = range(HOBART);
    expect(hlo).toBeCloseTo(90 - 42.88 - 23.44, 1);
    expect(hhi).toBeCloseTo(90 - 42.88 + 23.44, 1);
  });
  it("lower in the sky at high latitude, and 46.9 degrees tall at noon wherever the Sun stays off the zenith (twice the obliquity)", () => {
    const h = (lat: number) => { const a = analemmaPoints(lat, 0, 0, YEAR, 1, 12).map((x) => x.altDeg); return [Math.min(...a), Math.max(...a)] as const; };
    expect(h(51.5)[1]).toBeLessThan(h(25)[1]);
    expect(h(-43)[1]).toBeLessThan(h(-25)[1]);
    // (30 degrees and beyond: the Sun never reaches the zenith)
    for (const lat of [51.5, 40, -43, 30]) expect(h(lat)[1] - h(lat)[0]).toBeCloseTo(46.88, 0);
  });
  it("inverted in the south: at noon the northern observer faces south and the Sun is highest in June; the southern observer faces north and it is highest in December", () => {
    const north = analemmaPoints(LON.lat, LON.lon, localMeanOffsetH(LON.lon), YEAR, 1, 12), south = analemmaPoints(HOBART.lat, HOBART.lon, localMeanOffsetH(HOBART.lon), YEAR, 1, 12);
    for (const x of north) expect(Math.abs(x.azDeg - 180)).toBeLessThan(12);
    for (const x of south) expect(Math.abs(norm180(x.azDeg))).toBeLessThan(12);
    const top = (a: typeof north) => a.reduce((m, x) => (x.altDeg > m.altDeg ? x : m));
    expect(monthOf(top(north).epochMs, 0)).toBe(5);
    expect(monthOf(top(south).epochMs, 0)).toBe(11);
  });
  it("the figure tilts with the time of day: morning and afternoon lean opposite ways and noon stands upright, in both hemispheres (principal axis of the dots in the sky)", () => {
    const tilt = (lat: number, lon: number, off: number, h: number): number => {
      const p = analemmaPoints(lat, lon, off, YEAR, 2, h), cosAlt = Math.cos((p.reduce((s, x) => s + x.altDeg, 0) / p.length) * D);
      const ref = p[0]!.azDeg, xs = p.map((x) => norm180(x.azDeg - ref) * cosAlt), ys = p.map((x) => x.altDeg);
      const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
      let sxx = 0, syy = 0, sxy = 0;
      xs.forEach((x, i) => { const dx = x - mx, dy = ys[i]! - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; });
      const ang = (0.5 * Math.atan2(2 * sxy, sxx - syy)) / D;
      return ang > 0 ? ang - 90 : ang + 90; // lean from vertical, degrees
    };
    for (const [lat, lon] of [[LON.lat, 0], [HOBART.lat, 147.33], [-25.29, 152.85], [30, 0]] as const) {
      const off = localMeanOffsetH(lon);
      const am = tilt(lat, lon, off, 9), pm = tilt(lat, lon, off, 15), noon = tilt(lat, lon, off, 12);
      expect(Math.sign(am), `${lat} am`).toBe(-Math.sign(pm));
      expect(Math.abs(am), `${lat} am size`).toBeGreaterThan(8);
      expect(Math.abs(noon), `${lat} noon`).toBeLessThan(Math.abs(am));
    }
  });
  it("below-horizon dots: the rule is -0.833 degrees; at a high latitude near midnight the summer dots are above and the winter dots below; London at 4:30 has both, at midnight none is above", () => {
    expect(isBelowHorizon(-0.834)).toBe(true);
    expect(isBelowHorizon(-0.832)).toBe(false);
    expect(isBelowHorizon(10)).toBe(false);
    const m = analemmaPoints(80, 0, 0, YEAR, 4, 0);
    const june = m.filter((x) => monthOf(x.epochMs, 0) >= 4 && monthOf(x.epochMs, 0) <= 7), dec = m.filter((x) => monthOf(x.epochMs, 0) === 11 || monthOf(x.epochMs, 0) <= 0);
    expect(june.every((x) => !isBelowHorizon(x.altDeg))).toBe(true);
    expect(dec.every((x) => isBelowHorizon(x.altDeg))).toBe(true);
    const l = analemmaPoints(LON.lat, 0, 0, YEAR, 4, 4.5);
    expect(l.some((x) => isBelowHorizon(x.altDeg))).toBe(true);
    expect(l.some((x) => !isBelowHorizon(x.altDeg))).toBe(true);
    expect(analemmaPoints(LON.lat, 0, 0, YEAR, 4, 0).every((x) => isBelowHorizon(x.altDeg))).toBe(true);
  });
  it("the same clock time to the millisecond for whole, half and negative offsets, with exact spacing: no daylight-saving jump (a fixed offset)", () => {
    for (const off of [10, 0, -8, 5.5, 13, -3.5]) for (const h of [0, 6.25, 12, 18.5, 23.75]) {
      const p = analemmaPoints(10, 20, off, YEAR, 4, h);
      for (const x of p) expect(Math.abs(clockHours(x.epochMs, off) - h), `${off} ${h}`).toBeLessThan(1e-9);
      for (let i = 1; i < p.length; i++) expect(p[i]!.epochMs - p[i - 1]!.epochMs).toBe(4 * 86400000);
    }
    expect(analemmaEpochs(YEAR, 10, 12).length).toBe(92);
    expect(daysIn(2028)).toBe(366);
  });
  it("local mean time: the offset is the longitude over 15; the calendar day on the clock", () => {
    expect(localMeanOffsetH(152.85)).toBeCloseTo(10.19, 2);
    expect(clockYearDoy(Date.UTC(2026, 0, 31, 14, 30), 10)).toEqual({ year: 2026, doy: 31 }); // 31 Jan 14:30 UTC is 1 Feb 00:30 at +10: day 32, 0-based 31
    expect(clockYearDoy(Date.UTC(2026, 11, 31, 20), 10)).toEqual({ year: 2027, doy: 0 });
    expect(clockYearDoy(Date.UTC(2026, 11, 22, 1, 30), 10)).toEqual({ year: 2026, doy: 355 });
  });
});

describe("today's dot and the readouts", () => {
  const now = Date.UTC(2026, 11, 22, 1, 30); // 11:30 on 22 December at +10
  it("today's dot is the Sun now: its altitude and azimuth are sunAltAz at that instant, its day and clock time come from it, and the figure drawn for that clock time passes through it", () => {
    const t = analemmaToday(HB.lat, HB.lon, HB.off, now);
    const s = sunAltAz({ lat: HB.lat, lon: HB.lon }, now);
    expect(t.altDeg).toBe(s.altDeg);
    expect(t.azDeg).toBe(s.azDeg);
    expect(t.clockH).toBe(11.5);
    expect(t.doy).toBe(355);
    expect(t.year).toBe(2026);
    const fig = analemmaPoints(HB.lat, HB.lon, HB.off, 2026, 1, t.clockH).find((x) => x.doy === 355)!;
    expect(fig.epochMs).toBe(now);
    expect(fig.altDeg).toBe(t.altDeg);
  });
  it("the sentence: 'Sun 14 min behind the clock' in mid February, 'ahead of' in early November, 'on the clock' near zero", () => {
    expect(eotSentence(-14.2)).toBe("Sun 14 min behind the clock");
    expect(eotSentence(16.4)).toBe("Sun 16 min ahead of the clock");
    expect(eotSentence(0.3)).toBe("Sun on the clock");
    expect(analemmaReadouts(LON.lat, LON.lon, LON.off, Date.UTC(2026, 1, 11, 12)).eotNowText).toBe("Sun 14 min behind the clock");
    expect(analemmaReadouts(LON.lat, LON.lon, LON.off, Date.UTC(2026, 10, 3, 12)).eotNowText).toBe("Sun 16 min ahead of the clock");
  });
  it("the readouts: today's declination and equation of time, the figure's height range at this clock time, and the year's extremes", () => {
    const r = analemmaReadouts(HB.lat, HB.lon, HB.off, now);
    expect(r.declNowDeg).toBeCloseTo(-23.44, 2);
    expect(r.eotNowMin).toBeCloseTo(1.65, 1);
    expect(r.maxDeclDeg).toBeCloseTo(23.44, 2);
    expect(r.minDeclDeg).toBeCloseTo(-23.44, 2);
    expect(r.eotMax.min).toBeCloseTo(16.4, 0);
    expect(r.eotMin.min).toBeCloseTo(-14.2, 0);
    const dense = analemmaPoints(HB.lat, HB.lon, HB.off, 2026, 1, 11.5).map((x) => x.altDeg);
    expect(r.minAltDeg).toBe(Math.min(...dense));
    expect(r.maxAltDeg).toBe(Math.max(...dense));
    expect(r.spanDeg).toBeCloseTo(r.maxAltDeg - r.minAltDeg, 12);
    expect(analemmaReadouts(HB.lat, HB.lon, HB.off, Date.UTC(2026, 11, 21, 21, 30)).maxAltDeg).toBeLessThan(r.maxAltDeg); // 07:30 local: a lower figure
  });
  it("is light: the 92-point figure, the key dates and the readouts (365 suns) take well under 150 ms", () => {
    const t0 = performance.now();
    analemmaPoints(HB.lat, HB.lon, HB.off, 2026);
    analemmaKeyDates(2026, HB.off, 12);
    analemmaReadouts(HB.lat, HB.lon, HB.off, now);
    expect(performance.now() - t0).toBeLessThan(150);
  });
});

describe("the globe analemma of the subsolar point (the outside view)", () => {
  it("92 points; the latitude is the declination, the longitude is -15 (UT - 12) minus the equation of time over 4 (closed form from the same two numbers)", () => {
    for (const ut of [0, 6, 12, 18, 23.5]) {
      const p = subsolarAnalemma(2026, 4, ut);
      expect(p).toHaveLength(92);
      for (const x of p) {
        const s = sunFull(x.epochMs);
        expect(x.lat).toBeCloseTo(s.decDeg, 9);
        expect(Math.abs(norm180(x.lon - (-15 * (ut - 12) - s.equationOfTimeMin / 4))), `${ut} ${x.doy}`).toBeLessThan(0.005);
      }
    }
  });
  it("the figure 8 on the ground: 46.9 degrees tall, about 7.7 degrees wide (the equation of time's range over 4), centred on the UT meridian", () => {
    const p = subsolarAnalemma(2026, 1, 12);
    const lats = p.map((x) => x.lat), lons = p.map((x) => x.lon);
    expect(Math.max(...lats) - Math.min(...lats)).toBeCloseTo(46.88, 1);
    expect(Math.max(...lons) - Math.min(...lons)).toBeCloseTo((16.4 + 14.2) / 4, 1);
    expect(Math.max(...lons)).toBeCloseTo(14.2 / 4, 1); // behind the clock in February: the subsolar point is east of the mean sun's meridian
    expect(Math.min(...lons)).toBeCloseTo(-16.4 / 4, 1);
  });
});

describe("the sources behind the figure", () => {
  const claim = (id: string) => ANALEMMA_CLAIMS.find((c) => c.id === id)!;
  const daily = Array.from({ length: 365 }, (_, i) => dayAt({ lat: 0, lon: 0 }, 0, YEAR, i + 1, 12));
  it("every claim is in the register with a Methods entry, a locator and a quote under 25 words, and none uses a judging word", () => {
    expect(ANALEMMA_SOURCES.map((s) => s.id)).toEqual(["an-wiki-eot"]);
    for (const c of ANALEMMA_CLAIMS) {
      expect(CLAIMS.some((x) => x.id === c.id), c.id).toBe(true);
      expect(SOURCE_ENTRIES[anEntryId(c.id)], c.id).toBeDefined();
      expect(c.locator, c.id).toBeTruthy();
      if (c.quote) expect(c.quote.split(/\s+/).length, c.id).toBeLessThan(25);
    }
    expect(JSON.stringify(ANALEMMA_CLAIMS.map((c) => c.text))).not.toMatch(/\b(impossible|fake|hoax|wrong|proves?)\b/i);
  });
  it("the computed extremes sit between the two published pairs (prose 16 min 33 s / 14 min 6 s, table 16 min 25 s / 14 min 15 s), and the declination is the NASA obliquity", () => {
    const hi = Math.max(...daily.map((x) => x.eotMin)), lo = Math.min(...daily.map((x) => x.eotMin));
    expect(hi).toBeGreaterThan(16 + 25 / 60 - 0.1);
    expect(hi).toBeLessThan(16 + 33 / 60 + 0.1);
    expect(lo).toBeLessThan(-(14 + 6 / 60) + 0.1);
    expect(lo).toBeGreaterThan(-(14 + 15 / 60) - 0.1);
    expect(Math.abs(hi - claim("analemma.eot.fast").value!)).toBeLessThan(0.2);
    expect(Math.abs(lo - claim("analemma.eot.slow").value!)).toBeLessThan(0.2);
    expect(Math.max(...daily.map((x) => x.declDeg))).toBeCloseTo(claim("analemma.obliquity").value!, 2);
  });
});
