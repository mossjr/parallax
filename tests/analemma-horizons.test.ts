// The Sun the analemma is made of, against JPL Horizons (DE441, an ephemeris of a different kind from Meeus's series): 8 dates (the equation of time's extremes, zeros and solstices) at two places.
// The equation of time is derived from Horizons' own right ascension and local apparent sidereal time, not from our code. Fixture: tests/fixtures/analemma-horizons.json.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { sunAltAz, sunFull } from "../src/core/astro";
import { norm180 } from "../src/core/geo";
import { analemmaPoints } from "../src/core/analemma";

const F = JSON.parse(readFileSync(new URL("./fixtures/analemma-horizons.json", import.meta.url), "utf8")) as { rows: { site: string; lat: number; lon: number; epochMs: number; raDeg: number; decDeg: number; azDeg: number; altDeg: number; eotMin: number }[] };

describe("the Sun of the analemma against JPL Horizons", () => {
  it("16 rows: 8 dates at Hervey Bay and at London, including the equation of time's extremes (11 February, 3 November) and the solstice", () => {
    expect(F.rows).toHaveLength(16);
    expect(F.rows.filter((r) => r.site === "hb")).toHaveLength(8);
    expect(F.rows.some((r) => Math.abs(r.eotMin + 14.17) < 0.05)).toBe(true);
    expect(F.rows.some((r) => Math.abs(r.eotMin - 16.45) < 0.05)).toBe(true);
  });
  it("altitude within 0.01 degree, azimuth within 0.05 degree, declination within 0.01 degree and right ascension within 0.01 degree", () => {
    for (const r of F.rows) {
      const s = sunFull(r.epochMs), a = sunAltAz({ lat: r.lat, lon: r.lon }, r.epochMs), id = `${r.site} ${new Date(r.epochMs).toISOString()}`;
      expect(Math.abs(a.altDeg - r.altDeg), `alt ${id}`).toBeLessThan(0.01);
      expect(Math.abs(norm180(a.azDeg - r.azDeg)), `az ${id}`).toBeLessThan(0.05);
      expect(Math.abs(s.decDeg - r.decDeg), `dec ${id}`).toBeLessThan(0.01);
      expect(Math.abs(norm180(s.raDeg - r.raDeg)), `ra ${id}`).toBeLessThan(0.01);
    }
  });
  it("the equation of time within 3 seconds (0.05 min) of the figure derived from Horizons' own numbers", () => {
    for (const r of F.rows) expect(Math.abs(sunFull(r.epochMs).equationOfTimeMin - r.eotMin), new Date(r.epochMs).toISOString()).toBeLessThan(0.05);
  });
  it("the analemma points at those instants are the same numbers (the figure adds nothing to the Sun)", () => {
    for (const r of F.rows.filter((x) => x.site === "hb")) {
      const d = new Date(r.epochMs), year = d.getUTCFullYear(), doy = Math.round((Date.UTC(year, d.getUTCMonth(), d.getUTCDate()) - Date.UTC(year, 0, 1)) / 86400000);
      const p = analemmaPoints(r.lat, r.lon, 0, year, 1, d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600).find((x) => x.doy === doy)!;
      expect(Math.abs(p.altDeg - r.altDeg)).toBeLessThan(0.01);
      expect(Math.abs(p.eotMin - r.eotMin)).toBeLessThan(0.05);
      expect(Math.abs(p.declDeg - r.decDeg)).toBeLessThan(0.01);
    }
  });
});
