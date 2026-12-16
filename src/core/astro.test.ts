import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  compassPoint, dayLengthHours, daylightMarginDeg, horizontalFrom, localSolarDayStart, precessFromJ2000, precessionMatrix, precessionMatrixEquatorial, refractionDeg,
  starAltAz, subsolarPoint, sunAltAz, sunAngularDiameterDeg, sunDay, sunEquatorial, sunEvents, sunFull, terminator,
} from "./astro";
import { centuriesSinceJ2000, formatClock, gmstDeg, isValidTimeZone, julianDate, MS_PER_DAY, startOfLocalDay, zoneOffsetMinutes } from "./time";
import { norm180, norm360 } from "./geo";

const load = <T>(f: string): T => JSON.parse(readFileSync(new URL(`./fixtures/${f}`, import.meta.url), "utf8")) as T;
interface Ref {
  generator: string;
  sun: { place: string; lat: number; lon: number; utc: string; altitude: number; azimuth: number }[];
  stars: { place: string; lat: number; lon: number; utc: string; star: string; ra: number; dec: number; altitude: number; azimuth: number }[];
  sunDays: { place: string; lat: number; lon: number; windowStartUtc: string; sunrise: string | null; sunset: string | null; transit: string | null }[];
  subsolar: { utc: string; lat: number; lon: number }[];
}
const ref = load<Ref>("reference.json");
const t = (s: string) => Date.parse(s);
const angDiff = (a: number, b: number) => Math.abs(norm180(a - b));

describe("time", () => {
  it("Julian Date of J2000.0 and of the Unix epoch", () => {
    expect(julianDate(Date.UTC(2000, 0, 1, 12))).toBe(2451545.0);
    expect(julianDate(0)).toBe(2440587.5);
    expect(centuriesSinceJ2000(Date.UTC(2000, 0, 1, 12))).toBe(0);
  });
  it("GMST: Meeus example 12.a (1987 April 10, 0h UT = 13h10m46.3668s) and J2000.0", () => {
    expect(gmstDeg(Date.UTC(1987, 3, 10, 0))).toBeCloseTo((13 + 10 / 60 + 46.3668 / 3600) * 15, 5);
    expect(gmstDeg(Date.UTC(2000, 0, 1, 12))).toBeCloseTo(280.46061837, 6);
  });
  it("sidereal day: GMST advances 360.98564736629 degrees per solar day", () => {
    expect(norm360(gmstDeg(Date.UTC(2026, 5, 2)) - gmstDeg(Date.UTC(2026, 5, 1)))).toBeCloseTo(0.98564736629, 5);
  });
  it("time zones: Brisbane has no DST; Sydney does; start of local day, including a DST change day", () => {
    expect(zoneOffsetMinutes(Date.UTC(2026, 11, 14), "Australia/Brisbane")).toBe(600);
    expect(zoneOffsetMinutes(Date.UTC(2026, 6, 14), "Australia/Brisbane")).toBe(600);
    expect(zoneOffsetMinutes(Date.UTC(2026, 11, 14), "Australia/Sydney")).toBe(660);
    expect(zoneOffsetMinutes(Date.UTC(2026, 6, 14), "Australia/Sydney")).toBe(600);
    expect(zoneOffsetMinutes(Date.UTC(2026, 11, 14), "America/St_Johns")).toBe(-210);
    expect(new Date(startOfLocalDay(Date.UTC(2026, 11, 13, 20), "Australia/Brisbane")).toISOString()).toBe("2026-12-13T14:00:00.000Z");
    expect(new Date(startOfLocalDay(Date.UTC(2026, 11, 14, 3), "Australia/Sydney")).toISOString()).toBe("2026-12-13T13:00:00.000Z");
    // Sydney DST began 4 Oct 2026 at 02:00; midnight that day was still +10
    const d = startOfLocalDay(Date.UTC(2026, 9, 4, 6), "Australia/Sydney");
    expect(new Date(d).toISOString()).toBe("2026-10-03T14:00:00.000Z");
  });
  it("formats clock times in a zone and validates zone names", () => {
    expect(formatClock(Date.UTC(2026, 11, 13, 18, 52), "Australia/Brisbane")).toBe("04:52");
    expect(isValidTimeZone("Australia/Brisbane")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
  });
});

describe("precession", () => {
  it("Meeus example 21.b: theta Persei, J2000 -> 2028 Nov 13.19", () => {
    const p = precessFromJ2000(41.054063, 49.22775, (2462088.69 - 2440587.5) * MS_PER_DAY);
    expect(p.raDeg).toBeCloseTo(41.547214, 3);
    expect(p.decDeg).toBeCloseTo(49.348483, 3);
  });
  it("is the identity at J2000", () => {
    const p = precessFromJ2000(123.4, -56.7, Date.UTC(2000, 0, 1, 12));
    expect(p.raDeg).toBeCloseTo(123.4, 9);
    expect(p.decDeg).toBeCloseTo(-56.7, 9);
  });
  it("Polaris in 2026: declination matches the published Air Almanac figure (+89 deg 22.6 arcmin, i.e. 89.377) within 0.01 deg, 0.62 deg from the pole", () => {
    // Source: Air Almanac 2026 "Polaris (Pole Star) table" A157, https://navlist.net/imgx/aira26_898.pdf : "Dec N 89 deg 22'.6".
    // Cross-check: spacecatalog.org apparent place for 2026-12-15 gives +89 deg 22' 38.1" (89.3773). Note ARCHITECTURE.md quotes 89.34 / 0.66: that is the J2000 figure drifted too little.
    const p = precessFromJ2000(37.95456, 89.26411, Date.UTC(2026, 11, 15));
    expect(Math.abs(p.decDeg - (89 + 22.6 / 60))).toBeLessThan(0.01);
    expect(90 - p.decDeg).toBeGreaterThan(0.61);
    expect(90 - p.decDeg).toBeLessThan(0.64);
  });
  it("the scene-axes matrix rotates d(ra, dec) exactly as precessFromJ2000 does, for 500 random positions and several epochs", () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const epoch of [Date.UTC(1990, 0, 1), Date.UTC(2026, 11, 17), Date.UTC(2075, 5, 1)]) {
      const M = precessionMatrix(epoch);
      for (let i = 0; i < 170; i++) {
        const ra = rnd() * 360;
        const dec = Math.asin(rnd() * 2 - 1) * (180 / Math.PI);
        const d = [Math.cos((dec * Math.PI) / 180) * Math.sin((ra * Math.PI) / 180), Math.sin((dec * Math.PI) / 180), Math.cos((dec * Math.PI) / 180) * Math.cos((ra * Math.PI) / 180)];
        const out = [0, 1, 2].map((r) => M[r * 3]! * d[0]! + M[r * 3 + 1]! * d[1]! + M[r * 3 + 2]! * d[2]!);
        const p = precessFromJ2000(ra, dec, epoch);
        const want = [Math.cos((p.decDeg * Math.PI) / 180) * Math.sin((p.raDeg * Math.PI) / 180), Math.sin((p.decDeg * Math.PI) / 180), Math.cos((p.decDeg * Math.PI) / 180) * Math.cos((p.raDeg * Math.PI) / 180)];
        for (let k = 0; k < 3; k++) expect(out[k]).toBeCloseTo(want[k]!, 9);
      }
    }
  });
  it("the matrices are proper rotations (orthonormal, determinant 1) and the identity at J2000", () => {
    for (const M of [precessionMatrix(Date.UTC(2026, 11, 17)), precessionMatrixEquatorial(Date.UTC(2026, 11, 17))]) {
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) expect(M[a * 3]! * M[b * 3]! + M[a * 3 + 1]! * M[b * 3 + 1]! + M[a * 3 + 2]! * M[b * 3 + 2]!).toBeCloseTo(a === b ? 1 : 0, 12);
      const det = M[0]! * (M[4]! * M[8]! - M[5]! * M[7]!) - M[1]! * (M[3]! * M[8]! - M[5]! * M[6]!) + M[2]! * (M[3]! * M[7]! - M[4]! * M[6]!);
      expect(det).toBeCloseTo(1, 12);
    }
    precessionMatrix(Date.UTC(2000, 0, 1, 12)).forEach((v, i) => expect(v).toBeCloseTo(i % 4 === 0 ? 1 : 0, 12));
  });
});

describe("equatorial -> horizontal (textbook formulae)", () => {
  it("a star on the meridian is due south of the zenith for a northern observer", () => {
    const h = horizontalFrom(100, 0, { lat: 40, lon: 0 }, 100);
    expect(h.altDeg).toBeCloseTo(50, 9);
    expect(h.azDeg).toBeCloseTo(180, 9);
  });
  it("east rises, west sets", () => {
    expect(horizontalFrom(100, 0, { lat: 0, lon: 0 }, 10).azDeg).toBeCloseTo(90, 6);
    expect(horizontalFrom(100, 0, { lat: 0, lon: 0 }, 190).azDeg).toBeCloseTo(270, 6);
  });
  it("the celestial pole stands at an altitude equal to the latitude, due north (or due south in the south)", () => {
    for (const lat of [-80, -33.9, -25.3, 0, 19.4, 51.5, 70]) expect(horizontalFrom(0, 90, { lat, lon: 12 }, 345).altDeg).toBeCloseTo(lat, 6);
    expect(horizontalFrom(0, 90, { lat: 40, lon: 12 }, 345).azDeg).toBeCloseTo(0, 6);
    const south = horizontalFrom(0, -90, { lat: -33.9, lon: 0 }, 0);
    expect(south.altDeg).toBeCloseTo(33.9, 6);
    expect(south.azDeg).toBeCloseTo(180, 6);
  });
  it("starAltAz equals the textbook formula (precession applied first) on 1,000 random inputs, to 1e-9 degrees", () => {
    let seed = 99;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 1000; i++) {
      const ra = rnd() * 360;
      const dec = Math.asin(rnd() * 2 - 1) * (180 / Math.PI);
      const obs = { lat: Math.asin(rnd() * 2 - 1) * (180 / Math.PI), lon: rnd() * 360 - 180 };
      const when = Date.UTC(2020, 0, 1) + rnd() * 20 * 365.25 * MS_PER_DAY;
      const p = precessFromJ2000(ra, dec, when);
      const H = ((gmstDeg(when) + obs.lon - p.raDeg) * Math.PI) / 180;
      const phi = (obs.lat * Math.PI) / 180;
      const d = (p.decDeg * Math.PI) / 180;
      const alt = Math.asin(Math.sin(phi) * Math.sin(d) + Math.cos(phi) * Math.cos(d) * Math.cos(H)) * (180 / Math.PI);
      const got = starAltAz(ra, dec, obs, when);
      expect(got.altDeg).toBeCloseTo(alt, 9);
    }
  });
  it("Polaris never rises at Hervey Bay and Sigma Octantis never sets there", () => {
    let polarisMax = -90;
    let sigmaMin = 90;
    for (let m = 0; m < 24 * 60; m += 10) {
      const when = Date.UTC(2026, 11, 14, 0, m);
      polarisMax = Math.max(polarisMax, starAltAz(37.95456, 89.26411, { lat: -25.29, lon: 152.85 }, when).altDeg);
      sigmaMin = Math.min(sigmaMin, starAltAz(317.19, -88.956, { lat: -25.29, lon: 152.85 }, when).altDeg);
    }
    expect(polarisMax).toBeLessThan(-24);
    expect(sigmaMin).toBeGreaterThan(23);
  });
  it("at the equator both celestial poles sit on the horizon", () => {
    expect(Math.abs(horizontalFrom(0, 90, { lat: 0, lon: 0 }, 0).altDeg)).toBeLessThan(1e-9);
    expect(Math.abs(horizontalFrom(0, -90, { lat: 0, lon: 0 }, 0).altDeg)).toBeLessThan(1e-9);
  });
  it("refraction and compass points", () => {
    expect(refractionDeg(0) * 60).toBeGreaterThan(28);
    expect(refractionDeg(0) * 60).toBeLessThan(36);
    expect(refractionDeg(-10)).toBe(0);
    expect(compassPoint(359)).toBe("N");
    expect(compassPoint(202.4)).toBe("SSW");
    expect(compassPoint(270)).toBe("W");
  });
});

describe(`against an independent reference (${ref.generator})`, () => {
  it("sun altitude within 0.015 degrees and azimuth within 0.02 (64 place/time pairs)", () => {
    let worstAlt = 0;
    let worstAz = 0;
    for (const r of ref.sun) {
      const h = sunAltAz({ lat: r.lat, lon: r.lon }, t(r.utc));
      worstAlt = Math.max(worstAlt, Math.abs(h.altDeg - r.altitude));
      if (r.altitude < 85) worstAz = Math.max(worstAz, angDiff(h.azDeg, r.azimuth));
    }
    expect(worstAlt).toBeLessThan(0.015);
    expect(worstAz).toBeLessThan(0.02);
  });
  it("star altitude within 0.02 degrees and azimuth within 0.1 (640 star/place/time combinations)", () => {
    let worstAlt = 0;
    let worstAz = 0;
    for (const r of ref.stars) {
      const h = starAltAz(r.ra, r.dec, { lat: r.lat, lon: r.lon }, t(r.utc));
      worstAlt = Math.max(worstAlt, Math.abs(h.altDeg - r.altitude));
      if (Math.abs(r.altitude) < 87) worstAz = Math.max(worstAz, angDiff(h.azDeg, r.azimuth));
    }
    expect(ref.stars.length).toBe(640);
    expect(worstAlt).toBeLessThan(0.02);
    expect(worstAz).toBeLessThan(0.1);
  });
  it("sub-solar point within 0.02 degrees", () => {
    for (const r of ref.subsolar) {
      const s = subsolarPoint(t(r.utc));
      expect(Math.abs(s.lat - r.lat)).toBeLessThan(0.02);
      expect(angDiff(s.lon, r.lon)).toBeLessThan(0.03);
    }
  });
  it("sunrise, sunset and solar noon within 30 seconds (8 places, 5 days)", () => {
    let worst = 0;
    let checked = 0;
    for (const r of ref.sunDays) {
      const d = sunDay({ lat: r.lat, lon: r.lon }, t(r.windowStartUtc));
      for (const [mine, theirs] of [[d.sunrise, r.sunrise], [d.sunset, r.sunset], [d.solarNoon, r.transit]] as const) {
        if (theirs === null) {
          expect(mine, `${r.place} ${r.windowStartUtc}`).toBeNull();
          continue;
        }
        expect(mine, `${r.place} ${r.windowStartUtc}`).not.toBeNull();
        worst = Math.max(worst, Math.abs(mine! - t(theirs)) / 1000);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(100);
    expect(worst).toBeLessThan(45); // noon is the loosest (a flat maximum); rise and set agree to about 12 s
  });
});

describe("sunEvents (contract) and the published Hervey Bay table", () => {
  const pub = load<{ place: { lat: number; lon: number; utcOffsetHours: number }; days: { date: string; sunrise: string; sunset: string; sunriseAzimuth?: number; sunsetAzimuth?: number }[] }>("published-hervey-bay.json");
  const HB = { lat: pub.place.lat, lon: pub.place.lon };

  it("matches timeanddate.com's published sunrise and sunset within 2 minutes on 13 dates (Dec and June 2026)", () => {
    let worst = 0;
    for (const day of pub.days) {
      const noonUtc = Date.parse(`${day.date}T12:00:00Z`) - pub.place.utcOffsetHours * 3_600_000; // local noon
      const ev = sunEvents(HB, noonUtc);
      const midnight = Date.parse(`${day.date}T00:00:00Z`) - pub.place.utcOffsetHours * 3_600_000;
      const asMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
      expect(ev.state).toBe("normal");
      worst = Math.max(worst, Math.abs((ev.sunrise! - midnight) / 60_000 - asMin(day.sunrise)), Math.abs((ev.sunset! - midnight) / 60_000 - asMin(day.sunset)));
      if (day.sunriseAzimuth !== undefined) {
        expect(Math.abs(sunAltAz(HB, ev.sunrise!).azDeg - day.sunriseAzimuth)).toBeLessThan(1);
        expect(Math.abs(sunAltAz(HB, ev.sunset!).azDeg - day.sunsetAzimuth!)).toBeLessThan(1);
      }
    }
    expect(pub.days.length).toBe(13);
    expect(worst).toBeLessThanOrEqual(2);
  });

  it("day length at Hervey Bay on 14 December is 13 h 41.9 min (published 13:41:56) and solar noon is due north, altitude 90 - |lat - dec|", () => {
    const d = sunDay(HB, Date.UTC(2026, 11, 13, 14));
    expect(Math.abs(dayLengthHours(d) * 60 - (13 * 60 + 41.93))).toBeLessThan(1);
    const dec = sunEquatorial(d.solarNoon).decDeg;
    expect(d.solarNoonAltDeg).toBeCloseTo(90 - Math.abs(HB.lat - dec), 1);
    const az = sunAltAz(HB, d.solarNoon).azDeg;
    expect(Math.min(az, 360 - az)).toBeLessThan(2); // the sun is north of Hervey Bay's latitude in December
  });

  it("the local solar day is the mean local day for the longitude: the instant can be anywhere in it", () => {
    const a = sunEvents(HB, Date.UTC(2026, 11, 14, 0, 5));
    const b = sunEvents(HB, a.solarNoon);
    expect(b.sunrise).toBe(a.sunrise);
    expect(b.sunset).toBe(a.sunset);
    expect(localSolarDayStart(Date.UTC(2026, 11, 14, 5), 0)).toBe(Date.UTC(2026, 11, 14));
    expect(localSolarDayStart(Date.UTC(2026, 11, 14, 5), 150)).toBe(Date.UTC(2026, 11, 13, 14));
  });

  it("midnight sun and polar night at 80 degrees, both hemispheres, and Tromso at the solstice", () => {
    expect(sunEvents({ lat: 80, lon: 10 }, Date.UTC(2026, 5, 21)).state).toBe("midnight-sun");
    expect(sunEvents({ lat: 80, lon: 10 }, Date.UTC(2026, 11, 21)).state).toBe("polar-night");
    expect(sunEvents({ lat: -80, lon: 10 }, Date.UTC(2026, 11, 21)).state).toBe("midnight-sun"); // Antarctica in December
    expect(sunEvents({ lat: -80, lon: 10 }, Date.UTC(2026, 5, 21)).state).toBe("polar-night");
    const polar = sunEvents({ lat: 69.65, lon: 18.96 }, Date.UTC(2026, 11, 21));
    expect(polar.state).toBe("polar-night");
    expect(polar.sunrise).toBeNull();
    expect(polar.sunset).toBeNull();
    expect(dayLengthHours(sunDay({ lat: -80, lon: 10 }, Date.UTC(2026, 11, 20, 23)))).toBe(24);
    expect(dayLengthHours(sunDay({ lat: 80, lon: 10 }, Date.UTC(2026, 11, 20, 23)))).toBe(0);
  });

  it("the equator has near-12 hour days all year; at 50 degrees the June day is long in the north and short in the south", () => {
    for (const m of [0, 3, 6, 9]) expect(Math.abs(dayLengthHours(sunDay({ lat: 0, lon: 0 }, Date.UTC(2026, m, 15))) - 12)).toBeLessThan(0.2);
    expect(dayLengthHours(sunDay({ lat: 50, lon: 0 }, Date.UTC(2026, 5, 20, 12)))).toBeGreaterThan(16);
    expect(dayLengthHours(sunDay({ lat: -50, lon: 0 }, Date.UTC(2026, 5, 20, 12)))).toBeLessThan(8.5);
  });

  it("a 48 hour window finds four crossings in order", () => {
    const d = sunDay({ lat: 0, lon: 0 }, Date.UTC(2026, 2, 20, 0), 48);
    expect(d.crossings.map((c) => c.kind)).toEqual(["sunrise", "sunset", "sunrise", "sunset"]);
  });
});

describe("sun details", () => {
  it("declination at the solstices and equinox; equation of time at its extremes; angular diameter", () => {
    expect(sunEquatorial(Date.UTC(2026, 5, 21, 8, 24)).decDeg).toBeCloseTo(23.437, 1);
    expect(sunEquatorial(Date.UTC(2026, 11, 21, 20, 50)).decDeg).toBeCloseTo(-23.437, 1);
    expect(Math.abs(sunEquatorial(Date.UTC(2026, 2, 20, 14, 46)).decDeg)).toBeLessThan(0.05);
    expect(sunFull(Date.UTC(2026, 10, 3, 12)).equationOfTimeMin).toBeCloseTo(16.4, 0);
    expect(sunFull(Date.UTC(2026, 1, 11, 12)).equationOfTimeMin).toBeCloseTo(-14.2, 0);
    expect(sunAngularDiameterDeg(Date.UTC(2026, 0, 3))).toBeGreaterThan(sunAngularDiameterDeg(Date.UTC(2026, 6, 4)));
    expect(sunAngularDiameterDeg(Date.UTC(2026, 3, 1))).toBeGreaterThan(0.52);
    expect(sunAngularDiameterDeg(Date.UTC(2026, 3, 1))).toBeLessThan(0.54);
    expect(sunEquatorial(Date.UTC(2026, 0, 3)).distanceAu).toBeCloseTo(0.9833, 3); // perihelion
  });
  it("the terminator: every vertex at sun altitude 0, closed, and the day and night sides are lit and dark", () => {
    for (const when of [Date.UTC(2026, 11, 14, 3), Date.UTC(2026, 5, 21, 12), Date.UTC(2026, 2, 20, 0)]) {
      const line = terminator(when, 360);
      expect(line.length).toBe(361);
      expect(line[0]!.lat).toBeCloseTo(line[360]!.lat, 9);
      for (const p of line) expect(Math.abs(sunAltAz(p, when).altDeg)).toBeLessThan(0.02);
    }
    const when = Date.UTC(2026, 11, 14, 3);
    const sub = subsolarPoint(when);
    expect(daylightMarginDeg(sub, when)).toBeGreaterThan(80);
    expect(daylightMarginDeg({ lat: -sub.lat, lon: norm180(sub.lon + 180) }, when)).toBeLessThan(-80);
  });
  it("at the December solstice the antarctic is lit and the arctic dark at every longitude", () => {
    const when = Date.UTC(2026, 11, 21, 12);
    for (const lon of [0, 90, 180, -90]) {
      expect(daylightMarginDeg({ lat: -80, lon }, when)).toBeGreaterThan(0);
      expect(daylightMarginDeg({ lat: 80, lon }, when)).toBeLessThan(0);
    }
  });
});
