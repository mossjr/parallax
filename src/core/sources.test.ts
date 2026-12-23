import { describe, expect, it } from "vitest";
import { SIDEREAL_DAY_SECONDS } from "./exposure";
import { DEFAULT_FLAT_PARAMS } from "./flat";
import { FLAT_BODY_HEIGHT_RANGE_KM } from "./flat-figures";
import { EARTH_RADIUS_KM } from "./geo";
import { DEFAULT_MOON_PARAMS } from "./moon";
import { FLAT_MOON_LIMITS, MOON_TRUE_SCALE } from "./moon-scale";
import { CLAIMS, DEFAULT_FLAT_FIGURES, ERROR_CONTACT, FLAT_HEIGHT_CHOICE, FLAT_HEIGHT_FIGURES, SOURCES, SOURCES_REVIEWED, claimsForDemo, sourceById, sourcesBySide } from "./sources";
import { KM_PER_MILE } from "./units";

const claim = (id: string) => CLAIMS.find((c) => c.id === id)!;
const words = (s: string): number => s.trim().split(/\s+/).length;

describe("the registry is well formed", () => {
  it("source ids are unique; every URL is https and unique per source; dates are ISO and not in the future; reading mode is said", () => {
    expect(new Set(SOURCES.map((s) => s.id)).size).toBe(SOURCES.length);
    for (const s of SOURCES) {
      expect(s.url, s.id).toMatch(/^https:\/\/[^\s]+$/);
      expect(s.retrieved, s.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(s.retrieved <= SOURCES_REVIEWED, s.id).toBe(true);
      expect(["page", "excerpt"], s.id).toContain(s.read);
      if (s.read === "excerpt") expect(s.note, `${s.id} must say it was read as an excerpt`).toMatch(/excerpt/);
      expect(s.title.length, s.id).toBeGreaterThan(2);
      expect(s.author.length, s.id).toBeGreaterThan(2);
      expect(["globe", "flat", "data"], s.id).toContain(s.side);
    }
    expect(SOURCES_REVIEWED).toBe("2026-12-23");
    expect(ERROR_CONTACT).toBe("info@seriousgoosemedia.com");
  });
  it("both models are represented, with primary sources for the flat one (Rowbotham 1865 and 1881, the Gleason map and patent) and the Flat Earth Wiki pages", () => {
    expect(sourcesBySide("globe").length).toBeGreaterThanOrEqual(10);
    const flat = sourcesBySide("flat").map((s) => s.id);
    for (const id of ["tfes-sun", "tfes-moon", "tfes-distance", "rowbotham-1881", "rowbotham-1865", "gleason-map", "gleason-patent"]) expect(flat, id).toContain(id);
    const globe = sourcesBySide("globe").map((s) => s.id);
    for (const id of ["nasa-earth", "nasa-sun", "nasa-moon", "nga-wgs84", "meeus", "jpl-horizons", "yale-bsc", "noaa-solar", "timeanddate", "pyephem"]) expect(globe, id).toContain(id);
    expect(sourceById("meeus")!.url).toContain("openlibrary.org");
    expect(sourceById("nope")).toBeUndefined();
  });
  it("the star catalogue is credited to Hoffleit and Warren and is never called public domain; the Gleason map date and patent date are both right", () => {
    const bsc = sourceById("yale-bsc")!;
    expect(bsc.author).toMatch(/Hoffleit/);
    expect(bsc.author).toMatch(/Warren/);
    expect(`${bsc.licence} ${bsc.note}`).not.toMatch(/public.domain/i);
    expect(sourceById("gleason-map")!.year).toBe("1892");
    expect(sourceById("gleason-patent")!.year).toMatch(/granted 23 May 1893/);
    expect(sourceById("ourairports")!.licence).toMatch(/^Public Domain/); // the OurAirports site itself says it
  });
  it("claim ids are unique; every claim names sources that exist, on the right side (a flat claim cites flat sources, a globe claim globe or data ones)", () => {
    expect(new Set(CLAIMS.map((c) => c.id)).size).toBe(CLAIMS.length);
    for (const c of CLAIMS) {
      expect(c.sourceIds.length, c.id).toBeGreaterThan(0);
      for (const id of c.sourceIds) {
        const s = sourceById(id);
        expect(s, `${c.id} -> ${id}`).toBeDefined();
        if (c.side === "flat") expect(s!.side, `${c.id} -> ${id}`).toBe("flat");
        else expect(["globe", "data"], `${c.id} -> ${id}`).toContain(s!.side);
      }
      if (c.url) expect(c.url, c.id).toMatch(/^https:\/\//);
      expect(c.text.length, c.id).toBeGreaterThan(20);
    }
  });
  it("every quote is short (under 25 words, as Kabir's copyright rule needs), every flat claim has one, and the wording is neutral", () => {
    for (const c of CLAIMS) {
      if (c.quote) expect(words(c.quote), c.id).toBeLessThan(25);
      if (c.side === "flat") expect(c.quote, c.id).toBeTruthy();
    }
    // a URL is an identifier, not our wording (a news article's own address may contain a word the tone rule bans), so addresses are left out of this check
    const all = JSON.stringify({ SOURCES, CLAIMS, FLAT_HEIGHT_CHOICE }, (k, v) => (k === "url" ? undefined : v));
    for (const bad of ["impossible", "debunk", "hoax", "ridiculous", "absurd", "stupid", "conspiracy", "crank"]) expect(all.toLowerCase(), bad).not.toContain(bad);
  });
  it("demos see the claims for them (and the shared ones); the Moon demo has both models' diameters and heights", () => {
    const moonFlat = claimsForDemo("moon", "flat").map((c) => c.id);
    for (const id of ["flat.moon.diameter", "flat.moon.height.text", "flat.height.straight", "flat.height.ea", "flat.height.rowbotham1881"]) expect(moonFlat, id).toContain(id);
    const moonGlobe = claimsForDemo("moon", "globe").map((c) => c.id);
    expect(moonGlobe).toContain("globe.moon.distance");
    expect(moonGlobe).toContain("globe.moonpos");
    for (const demo of ["trails", "sunset", "moon", "flights"] as const) {
      expect(claimsForDemo(demo, "globe").length + claimsForDemo(demo, "flat").length, demo).toBeGreaterThan(2);
    }
  });
});

describe("every number on the page is the number the app uses", () => {
  it("the flat Sun and Moon defaults ARE the cited figures: 32 miles across and 3,000 miles up, to 1e-9 km", () => {
    expect(claim("flat.sun.diameter").value).toBe(32);
    expect(claim("flat.moon.diameter").value).toBe(32);
    expect(claim("flat.height.straight").value).toBe(3000);
    for (const [km, mi] of [[DEFAULT_FLAT_PARAMS.sunDiameterKm, 32], [DEFAULT_MOON_PARAMS.moonDiameterKm, 32], [DEFAULT_FLAT_PARAMS.sunHeightKm, 3000], [DEFAULT_MOON_PARAMS.moonHeightKm, 3000]] as const) {
      expect(km).toBeCloseTo(mi * KM_PER_MILE, 9);
    }
    expect(DEFAULT_FLAT_FIGURES).toMatchObject({ diameterMiles: 32, heightMiles: 3000 });
    expect(DEFAULT_FLAT_FIGURES.heightKm).toBe(DEFAULT_FLAT_PARAMS.sunHeightKm);
    expect(DEFAULT_FLAT_FIGURES.diameterKm).toBe(DEFAULT_FLAT_PARAMS.sunDiameterKm);
  });
  it("where the flat sources disagree: four published heights, 700 to 6,000 miles, smallest first, exactly one chosen (the default), all inside the slider range", () => {
    expect(FLAT_HEIGHT_FIGURES.map((f) => f.miles)).toEqual([700, 3000, 4000, 6000]);
    expect(FLAT_HEIGHT_FIGURES.filter((f) => f.chosen).map((f) => f.claimId)).toEqual(["flat.height.straight"]);
    for (const f of FLAT_HEIGHT_FIGURES) {
      expect(f.km).toBeCloseTo(f.miles * KM_PER_MILE, 9);
      expect(claim(f.claimId).value, f.claimId).toBe(f.miles);
      expect(f.km, f.claimId).toBeGreaterThanOrEqual(FLAT_BODY_HEIGHT_RANGE_KM.min);
      expect(f.km, f.claimId).toBeLessThanOrEqual(FLAT_BODY_HEIGHT_RANGE_KM.max);
      expect(FLAT_MOON_LIMITS.moonHeightKm.min).toBeLessThanOrEqual(f.km);
      expect(FLAT_MOON_LIMITS.moonHeightKm.max).toBeGreaterThanOrEqual(f.km);
    }
    expect(FLAT_HEIGHT_FIGURES.find((f) => f.chosen)!.km).toBe(DEFAULT_MOON_PARAMS.moonHeightKm);
    expect(FLAT_HEIGHT_CHOICE).toMatch(/700 to 6,000 miles/);
    expect(FLAT_HEIGHT_CHOICE).toMatch(/3,000 miles \(4,828 km\)/);
    expect(FLAT_HEIGHT_CHOICE).toMatch(/straight sight lines/);
    expect(FLAT_HEIGHT_CHOICE).toMatch(/1,000 to 10,000 km/);
  });
  it("the globe constants in core match their claims: Earth radius from WGS 84, the Moon's NASA figures, the sidereal day, the mile, the Sun's size and distance agree with each other", () => {
    const a = claim("globe.earth.a").value!;
    const invf = claim("globe.earth.invf").value!;
    const b = a * (1 - 1 / invf);
    expect(b).toBeCloseTo(claim("globe.earth.polar").value!, 3); // WGS 84 polar axis 6,356.7523 vs NASA 6,356.752
    expect((2 * a + b) / 3).toBeCloseTo(EARTH_RADIUS_KM, 4); // the mean radius the app uses is (2a + b) / 3
    expect(claim("globe.earth.mean").value).toBe(EARTH_RADIUS_KM);
    expect(Math.abs(EARTH_RADIUS_KM - 6371.0)).toBeLessThan(0.01); // NASA's volumetric mean radius
    expect(claim("globe.moon.distance").value).toBe(MOON_TRUE_SCALE.meanDistanceKm);
    expect(claim("globe.moon.radius").value! * 2).toBeCloseTo(MOON_TRUE_SCALE.diameterKm, 9);
    expect(claim("globe.sidereal").value).toBe(SIDEREAL_DAY_SECONDS);
    expect(claim("data.mile").value).toBe(KM_PER_MILE);
    const sunDeg = (2 * Math.atan(claim("globe.sun.radius").value! / claim("globe.sun.distance").value!) * 180) / Math.PI;
    expect(Math.abs(sunDeg * 3600 - claim("globe.sun.angular").value!)).toBeLessThan(2); // radius and distance give NASA's 1,919 arc-seconds to 2"
    expect(claim("globe.sunrise").value).toBe(0.833);
    expect(claim("globe.stars").value).toBe(9110);
  });
  it("the Moon's observed size range quoted with the NASA distances reads 0.49 to 0.56 degrees, 0.52 at the mean (the figures the Moon page prints)", () => {
    const deg = (d: number): number => (2 * Math.atan(claim("globe.moon.radius").value! / d) * 180) / Math.PI;
    expect(deg(407_000)).toBeCloseTo(0.489, 3);
    expect(deg(357_000)).toBeCloseTo(0.558, 3);
    expect(deg(384_400)).toBeCloseTo(0.518, 3);
  });
});
