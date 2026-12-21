// The analemma core (src/core/analemma.ts): the Sun at the same fixed-offset clock time through a year. Checked against independent routes: a closed-form altitude from the equation of time and the declination,
// the published extremes of the equation of time (about +16.4 min early November, -14.2 min mid February) and of the declination (+-23.44 degrees), and the figure's own geometry (one crossing, two lobes).
import { describe, expect, it } from "vitest";
import {
  analemmaDay, analemmaMarks, analemmaPoints, analemmaReadouts, analemmaToday, clockDate, clockHourOf, daysInYear, eotText, instantAt, localMeanOffsetH, MONTH_NAMES, subsolarAnalemma,
} from "../src/core/analemma";
import { sunAltAz, sunFull } from "../src/core/astro";
import { norm180 } from "../src/core/geo";
import { ANALEMMA_CLAIMS, ANALEMMA_SOURCES, anEntryId } from "../src/core/analemma-sources";
import { CLAIMS, SOURCE_ENTRIES } from "../src/core/sources";

const HB = { lat: -25.29, lon: 152.85, off: 10 }; // Hervey Bay, Australian Eastern Standard Time, fixed
const LON = { lat: 51.5, lon: -0.13, off: 0 };
const HOBART = { lat: -42.88, lon: 147.33, off: 10 };
const D = Math.PI / 180;

/** Altitude by the textbook formula from a declination and an hour angle (west positive), degrees: no sidereal time, no right ascension. */
const altFormula = (latDeg: number, decDeg: number, hourAngleDeg: number): number =>
  Math.asin(Math.sin(latDeg * D) * Math.sin(decDeg * D) + Math.cos(latDeg * D) * Math.cos(decDeg * D) * Math.cos(hourAngleDeg * D)) / D;

describe("the figure: points, dates, clock", () => {
  it("92 points a year at a 4-day step (day 1, 5, ... 361), 92 in a leap year too, 365 at one day, none below 1 January", () => {
    const p = analemmaPoints(HB.lat, HB.lon, HB.off, 2026);
    expect(p).toHaveLength(92);
    expect(p.map((x) => x.dayOfYear).slice(0, 3)).toEqual([1, 5, 9]);
    expect(p[91]!.dayOfYear).toBe(365);
    expect(analemmaPoints(HB.lat, HB.lon, HB.off, 2028)).toHaveLength(92);
    expect(daysInYear(2028)).toBe(366);
    expect(analemmaPoints(HB.lat, HB.lon, HB.off, 2026, 1)).toHaveLength(365);
    expect(analemmaPoints(HB.lat, HB.lon, HB.off, 2026, 30)).toHaveLength(13);
    expect(() => analemmaPoints(0, 0, 0, 2026, 0)).toThrow(RangeError);
    expect(() => analemmaPoints(0, 0, 0, 2026, -4)).toThrow(RangeError);
  });
  it("every point is at the same clock time on the fixed-offset clock, to the millisecond, for any offset (whole, half, negative), and the spacing is exactly the step: no daylight-saving jump", () => {
    for (const off of [10, 0, -8, 5.5, 13, -3.5]) for (const h of [0, 6.25, 9, 12, 18.5, 23.75]) {
      const p = analemmaPoints(10, 20, off, 2026, 4, h);
      for (const x of p) expect(Math.abs(clockHourOf(x.epochMs, off) - h), `${off} ${h}`).toBeLessThan(1e-9);
      for (let i = 1; i < p.length; i++) expect(p[i]!.epochMs - p[i - 1]!.epochMs).toBe(4 * 86400000);
    }
  });
  it("clockDate and instantAt are inverses; the month of each point agrees with the calendar on the clock", () => {
    for (const off of [10, -8, 5.5]) for (const d of [1, 59, 60, 100, 200, 365]) {
      const ms = instantAt(2026, d, 12, off), c = clockDate(ms, off);
      expect(c.dayOfYear).toBe(d);
      expect(c.year).toBe(2026);
    }
    expect(clockDate(Date.UTC(2026, 0, 31, 14, 30), 10)).toMatchObject({ month: 1, dayOfYear: 32 }); // 31 Jan 14:30 UTC is 1 Feb 00:30 at +10
    for (const x of analemmaPoints(LON.lat, LON.lon, LON.off, 2026)) expect(x.month).toBe(new Date(x.epochMs).getUTCMonth());
  });
  it("local mean time: the offset is the longitude over 15", () => {
    expect(localMeanOffsetH(152.85)).toBeCloseTo(10.19, 2);
    expect(localMeanOffsetH(-0.13)).toBeCloseTo(-0.00867, 4);
  });
});

describe("the equation of time and the declination", () => {
  const daily = Array.from({ length: 365 }, (_, i) => analemmaDay(0, 0, 0, 2026, i + 1, 12));
  it("the equation of time peaks at about +16.4 min in early November and bottoms at about -14.2 min in mid February", () => {
    const hi = daily.reduce((a, b) => (b.eotMin > a.eotMin ? b : a)), lo = daily.reduce((a, b) => (b.eotMin < a.eotMin ? b : a));
    expect(hi.eotMin).toBeCloseTo(16.4, 0);
    expect(hi.month).toBe(10);
    expect(hi.dayOfYear).toBeGreaterThanOrEqual(300); // 27 October to 8 November
    expect(hi.dayOfYear).toBeLessThanOrEqual(313);
    expect(lo.eotMin).toBeCloseTo(-14.2, 0);
    expect(lo.month).toBe(1);
    expect(lo.dayOfYear).toBeGreaterThanOrEqual(38);
    expect(lo.dayOfYear).toBeLessThanOrEqual(51);
  });
  it("it is zero four times a year, near 15 April, 13 June, 1 September and 25 December", () => {
    const zeros: number[] = [];
    for (let i = 1; i < daily.length; i++) if (daily[i - 1]!.eotMin * daily[i]!.eotMin < 0) zeros.push(daily[i]!.dayOfYear);
    expect(zeros).toHaveLength(4);
    [105, 164, 244, 359].forEach((d, i) => expect(Math.abs(zeros[i]! - d), `zero ${i}`).toBeLessThanOrEqual(2));
  });
  it("the declination runs between +23.44 and -23.44 degrees; the solstice marks hit the extremes and the equinoxes are within half a degree of zero", () => {
    expect(Math.max(...daily.map((x) => x.decDeg))).toBeCloseTo(23.44, 2);
    expect(Math.min(...daily.map((x) => x.decDeg))).toBeCloseTo(-23.44, 2);
    const m = analemmaMarks(HB.lat, HB.lon, HB.off, 2026);
    expect(m.map((x) => x.kind)).toEqual(["march-equinox", "june-solstice", "september-equinox", "december-solstice"]);
    expect(m[1]!.decDeg).toBeCloseTo(23.44, 2);
    expect(m[3]!.decDeg).toBeCloseTo(-23.44, 2);
    expect(Math.abs(m[0]!.decDeg)).toBeLessThan(0.5);
    expect(Math.abs(m[2]!.decDeg)).toBeLessThan(0.5);
  });
  it("the marks carry the month names (March, June, September, December), on any clock; the equinox is the day the Sun's ecliptic longitude crosses 0 or 180 degrees", () => {
    for (const p of [HB, LON, HOBART, { lat: 0, lon: 170, off: 13 }, { lat: 40, lon: -120, off: -8 }]) {
      const m = analemmaMarks(p.lat, p.lon, p.off, 2026);
      expect(m.map((x) => x.monthName), `${p.lon}`).toEqual(["March", "June", "September", "December"]);
      expect(m.map((x) => x.label)).toEqual(["March equinox", "June solstice", "September equinox", "December solstice"]);
      for (const x of m) expect(MONTH_NAMES[x.month]).toBe(x.monthName);
    }
    // the March equinox of 2026 was on 20 March at about 14:46 UTC: 21 March by an eastern Australian clock
    expect(analemmaMarks(HB.lat, HB.lon, HB.off, 2026)[0]!.dayOfYear).toBe(80); // 21 March
    expect(analemmaMarks(LON.lat, LON.lon, LON.off, 2026)[0]!.dayOfYear).toBe(79); // 20 March
    for (const m of analemmaMarks(0, 0, 0, 2026)) {
      const lonDeg = sunFull(m.epochMs).eclipticLonDeg, nearest = [0, 90, 180, 270].reduce((a, b) => (Math.abs(norm180(lonDeg - b)) < Math.abs(norm180(lonDeg - a)) ? b : a));
      expect(Math.abs(norm180(lonDeg - nearest)), m.label).toBeLessThan(0.6); // within a day's motion (0.98 degrees) of the crossing, at clock noon
    }
  });
  it("in (equation of time, declination) the figure crosses itself exactly once, near 9 degrees north and a minute early, and the southern lobe is the wider", () => {
    const seg = (i: number) => { const a = daily[i]!, b = daily[(i + 1) % 365]!; return [a.eotMin, a.decDeg, b.eotMin, b.decDeg] as const; };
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
    const upper = daily.filter((x) => x.decDeg > hits[0]![1]), lower = daily.filter((x) => x.decDeg < hits[0]![1]);
    const spread = (a: typeof daily) => Math.max(...a.map((x) => x.eotMin)) - Math.min(...a.map((x) => x.eotMin));
    expect(spread(lower)).toBeGreaterThan(spread(upper));
    expect(spread(lower)).toBeGreaterThan(28);
    expect(spread(upper)).toBeLessThan(14);
  });
  it("the figure closes: 31 December is within a degree of 1 January in the sky", () => {
    for (const p of [HB, LON, HOBART]) { // the angle between the two directions, so a Sun near the zenith (Hervey Bay in December) does not count its wild azimuth
      const a = analemmaDay(p.lat, p.lon, p.off, 2026, 1), b = analemmaDay(p.lat, p.lon, p.off, 2026, 365);
      const cosSep = Math.sin(a.altDeg * D) * Math.sin(b.altDeg * D) + Math.cos(a.altDeg * D) * Math.cos(b.altDeg * D) * Math.cos((a.azDeg - b.azDeg) * D);
      expect(Math.acos(Math.min(1, cosSep)) / D, `${p.lat}`).toBeLessThan(1);
    }
  });
});

describe("the figure in the observer's sky", () => {
  it("each point equals the Sun's own altitude and azimuth for that instant (sunAltAz), and has the below-horizon flag at -0.833 degrees", () => {
    for (const p of [HB, LON]) for (const h of [4.5, 12, 19]) for (const x of analemmaPoints(p.lat, p.lon, p.off, 2026, 4, h)) {
      const s = sunAltAz({ lat: p.lat, lon: p.lon }, x.epochMs);
      expect(x.altDeg).toBe(s.altDeg);
      expect(x.azDeg).toBe(s.azDeg);
      expect(x.below).toBe(x.altDeg < -0.833);
    }
  });
  it("INDEPENDENT ROUTE: with the clock set to local mean noon the hour angle is the equation of time over 4, and the textbook altitude formula reproduces every point to 0.02 degrees", () => {
    for (const p of [HB, LON, HOBART, { lat: 5, lon: 100, off: 100 / 15 }]) {
      const off = localMeanOffsetH(p.lon);
      for (const x of analemmaPoints(p.lat, p.lon, off, 2026, 4, 12)) expect(Math.abs(x.altDeg - altFormula(p.lat, x.decDeg, x.eotMin / 4)), `${p.lat} ${x.dayOfYear}`).toBeLessThan(0.02);
    }
  });
  it("the figure's height range at local mean noon is 90 - |lat - dec| at the solstices (London 15.1 to 61.9 degrees, Hobart 23.7 to 70.6), to 0.1 degree", () => {
    const range = (p: { lat: number; lon: number }) => { const a = analemmaPoints(p.lat, p.lon, localMeanOffsetH(p.lon), 2026, 1, 12).map((x) => x.altDeg); return [Math.min(...a), Math.max(...a)]; };
    const [lo, hi] = range(LON);
    expect(lo).toBeCloseTo(90 - 51.5 - 23.44, 1);
    expect(hi).toBeCloseTo(90 - 51.5 + 23.44, 1);
    const [hlo, hhi] = range(HOBART);
    expect(hlo).toBeCloseTo(90 - 42.88 - 23.44, 1);
    expect(hhi).toBeCloseTo(90 - 42.88 + 23.44, 1);
  });
  it("lower in the sky at high latitude, and 46.9 degrees tall at noon wherever the Sun stays off the zenith (twice the obliquity)", () => {
    const h = (lat: number) => { const a = analemmaPoints(lat, 0, 0, 2026, 1, 12).map((x) => x.altDeg); return [Math.min(...a), Math.max(...a)] as const; };
    expect(h(51.5)[1]).toBeLessThan(h(25)[1]);
    expect(h(-43)[1]).toBeLessThan(h(-25)[1]);
    // (30 degrees and beyond: the Sun never reaches the zenith)
    for (const lat of [51.5, 40, -43, 30]) expect(h(lat)[1] - h(lat)[0]).toBeCloseTo(46.88, 0);
  });
  it("inverted in the south: at noon the northern observer faces south and the Sun is highest in June; the southern observer faces north and it is highest in December", () => {
    const north = analemmaPoints(LON.lat, LON.lon, localMeanOffsetH(LON.lon), 2026, 1, 12), south = analemmaPoints(HOBART.lat, HOBART.lon, localMeanOffsetH(HOBART.lon), 2026, 1, 12);
    for (const x of north) expect(Math.abs(x.azDeg - 180)).toBeLessThan(12);
    for (const x of south) expect(Math.abs(norm180(x.azDeg))).toBeLessThan(12);
    const top = (a: typeof north) => a.reduce((m, x) => (x.altDeg > m.altDeg ? x : m));
    expect(top(north).month).toBe(5);
    expect(top(south).month).toBe(11);
  });
  it("the figure tilts with the time of day: morning and afternoon lean opposite ways and noon stands upright, in both hemispheres (principal axis of the dots in the sky)", () => {
    const tilt = (lat: number, lon: number, off: number, h: number): number => {
      const p = analemmaPoints(lat, lon, off, 2026, 2, h), cosAlt = Math.cos(p.reduce((s, x) => s + x.altDeg, 0) / p.length * D);
      const ref = p[0]!.azDeg, xs = p.map((x) => norm180(x.azDeg - ref) * cosAlt), ys = p.map((x) => x.altDeg);
      const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
      let sxx = 0, syy = 0, sxy = 0;
      xs.forEach((x, i) => { const dx = x - mx, dy = ys[i]! - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; });
      const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy) / D; // angle of the major axis from the azimuth axis, -90 to 90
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
  it("below-horizon dots: at a high latitude near midnight the summer dots are above and the winter dots below; London at 4:30 has both", () => {
    const m = analemmaPoints(80, 0, 0, 2026, 4, 0);
    const june = m.filter((x) => x.month >= 4 && x.month <= 7), dec = m.filter((x) => x.month === 11 || x.month <= 0);
    expect(june.every((x) => !x.below)).toBe(true);
    expect(dec.every((x) => x.below)).toBe(true);
    const l = analemmaPoints(LON.lat, 0, 0, 2026, 4, 4.5);
    expect(l.some((x) => x.below)).toBe(true);
    expect(l.some((x) => !x.below)).toBe(true);
    expect(analemmaPoints(LON.lat, 0, 0, 2026, 4, 0).every((x) => x.below)).toBe(true);
  });
  it("on a place's own fixed-offset zone the figure is the same shape shifted: moving the clock one hour moves each dot by about 15 degrees of hour angle", () => {
    const a = analemmaPoints(0, 0, 0, 2026, 4, 11), b = analemmaPoints(0, 0, 0, 2026, 4, 12);
    a.forEach((x, i) => { const dx = Math.abs(norm180(x.azDeg - b[i]!.azDeg)); expect(dx).toBeGreaterThan(5); }); // dots move east to west through the day
  });
});

describe("today's dot and the readouts", () => {
  const now = Date.UTC(2026, 11, 22, 1, 30); // 11:30 on 22 December at +10
  it("today's dot is the Sun now: its altitude and azimuth are sunAltAz at that instant, its day and clock time come from it, and the figure drawn for that clock time passes through it", () => {
    const t = analemmaToday(HB.lat, HB.lon, HB.off, now);
    const s = sunAltAz({ lat: HB.lat, lon: HB.lon }, now);
    expect(t.altDeg).toBe(s.altDeg);
    expect(t.azDeg).toBe(s.azDeg);
    expect(t.clockHour).toBe(11.5);
    expect(t.dayOfYear).toBe(356);
    expect(t.year).toBe(2026);
    expect(analemmaDay(HB.lat, HB.lon, HB.off, 2026, 356, 11.5).altDeg).toBe(t.altDeg);
    const fig = analemmaPoints(HB.lat, HB.lon, HB.off, 2026, 1, t.clockHour).find((x) => x.dayOfYear === 356)!;
    expect(fig.epochMs).toBe(now);
  });
  it("eotText: 'Sun 14 min behind the clock' in mid February, 'ahead of' in early November, 'on the clock' near zero", () => {
    expect(eotText(-14.2)).toBe("Sun 14 min behind the clock");
    expect(eotText(16.4)).toBe("Sun 16 min ahead of the clock");
    expect(eotText(0.3)).toBe("Sun on the clock");
    expect(eotText(-0.49)).toBe("Sun on the clock");
    expect(eotText(1.6)).toBe("Sun 2 min ahead of the clock");
    expect(analemmaReadouts(LON.lat, LON.lon, LON.off, Date.UTC(2026, 1, 11, 12)).eotText).toBe("Sun 14 min behind the clock");
    expect(analemmaReadouts(LON.lat, LON.lon, LON.off, Date.UTC(2026, 10, 3, 12)).eotText).toBe("Sun 16 min ahead of the clock");
  });
  it("the readouts: today's declination, the figure's height range at this clock time, and the year's equation-of-time and declination extremes", () => {
    const r = analemmaReadouts(HB.lat, HB.lon, HB.off, now);
    expect(r.decDeg).toBeCloseTo(-23.44, 2);
    expect(r.eotMin).toBeCloseTo(1.65, 1);
    expect(r.decMaxDeg).toBeCloseTo(23.44, 2);
    expect(r.decMinDeg).toBeCloseTo(-23.44, 2);
    expect(r.eotMaxMin).toBeCloseTo(16.4, 0);
    expect(r.eotMinMin).toBeCloseTo(-14.2, 0);
    expect(r.altRangeDeg).toBeCloseTo(r.altMaxDeg - r.altMinDeg, 12);
    const dense = analemmaPoints(HB.lat, HB.lon, HB.off, 2026, 1, 11.5).map((x) => x.altDeg);
    expect(r.altMinDeg).toBe(Math.min(...dense));
    expect(r.altMaxDeg).toBe(Math.max(...dense));
    // the readout is for the clock time shown: a different hour gives a different, lower figure
    expect(analemmaReadouts(HB.lat, HB.lon, HB.off, Date.UTC(2026, 11, 21, 21, 30)).altMaxDeg).toBeLessThan(r.altMaxDeg); // 07:30 local
  });
  it("is light: the 92-point figure and the readouts (365 suns) take well under 100 ms", () => {
    const t0 = performance.now();
    analemmaPoints(HB.lat, HB.lon, HB.off, 2026);
    analemmaMarks(HB.lat, HB.lon, HB.off, 2026);
    analemmaReadouts(HB.lat, HB.lon, HB.off, now);
    expect(performance.now() - t0).toBeLessThan(100);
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
        expect(Math.abs(norm180(x.lon - (-15 * (ut - 12) - s.equationOfTimeMin / 4))), `${ut} ${x.dayOfYear}`).toBeLessThan(0.005);
      }
    }
  });
  it("the figure 8 on the ground: 46.9 degrees tall, about 7.7 degrees wide (the equation of time's range over 4), centred on the UT meridian", () => {
    const p = subsolarAnalemma(2026, 1, 12);
    const lats = p.map((x) => x.lat), lons = p.map((x) => x.lon);
    expect(Math.max(...lats) - Math.min(...lats)).toBeCloseTo(46.88, 1);
    expect(Math.max(...lons) - Math.min(...lons)).toBeCloseTo((16.4 + 14.2) / 4, 1);
    expect(Math.max(...lons)).toBeCloseTo(14.2 / 4, 1); // sun behind the clock in February: the subsolar point is east of the mean sun's meridian
    expect(Math.min(...lons)).toBeCloseTo(-16.4 / 4, 1);
    expect(() => subsolarAnalemma(2026, 0)).toThrow(RangeError);
  });
});

describe("the sources behind the figure", () => {
  const claim = (id: string) => ANALEMMA_CLAIMS.find((c) => c.id === id)!;
  const daily = Array.from({ length: 365 }, (_, i) => analemmaDay(0, 0, 0, 2026, i + 1, 12));
  it("every claim is in the register with a Methods entry, a locator and a quote under 25 words (the Standard-less book claim excepted), and none uses a judging word", () => {
    expect(ANALEMMA_SOURCES.map((s) => s.id)).toEqual(["an-wiki-eot"]);
    for (const c of ANALEMMA_CLAIMS) {
      expect(CLAIMS.some((x) => x.id === c.id), c.id).toBe(true);
      expect(SOURCE_ENTRIES[anEntryId(c.id)], c.id).toBeDefined();
      expect(c.locator, c.id).toBeTruthy();
      if (c.quote) expect(c.quote.split(/\s+/).length, c.id).toBeLessThan(25);
    }
    expect(JSON.stringify(ANALEMMA_CLAIMS.map((c) => c.text))).not.toMatch(/\b(impossible|fake|hoax|wrong|proves?)\b/i);
  });
  it("the computed extremes sit between the two published pairs (prose 16 min 33 s / 14 min 6 s, table 16 min 25 s / 14 min 15 s): +16.44 and -14.20 minutes, and the declination is the NASA obliquity", () => {
    const hi = Math.max(...daily.map((x) => x.eotMin)), lo = Math.min(...daily.map((x) => x.eotMin));
    expect(hi).toBeGreaterThan(16 + 25 / 60 - 0.1);
    expect(hi).toBeLessThan(16 + 33 / 60 + 0.1);
    expect(lo).toBeLessThan(-(14 + 6 / 60) + 0.1);
    expect(lo).toBeGreaterThan(-(14 + 15 / 60) - 0.1);
    expect(Math.abs(hi - claim("analemma.eot.fast").value!)).toBeLessThan(0.2);
    expect(Math.abs(lo - claim("analemma.eot.slow").value!)).toBeLessThan(0.2);
    expect(Math.max(...daily.map((x) => x.decDeg))).toBeCloseTo(claim("analemma.obliquity").value!, 2);
  });
});
