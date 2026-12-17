import { describe, expect, it } from "vitest";
import { starAltAz } from "./astro";
import { DEFAULT_PLACE_ID, QUICK_PLACE_GROUP_LABELS, QUICK_PLACES, findQuickPlace, quickPlaceToPlace } from "./places";
import { isValidTimeZone } from "./time";

describe("quick-pick places", () => {
  it("are Kyle's eleven, in his order, with the groups the chips use", () => {
    expect(QUICK_PLACES.map((p) => p.id)).toEqual(["north-pole", "alert", "south-pole", "quito", "calgary", "hervey-bay", "london", "paranal", "maunakea", "siding-spring", "roque"]);
    expect(QUICK_PLACES.map((p) => p.group)).toEqual(["poles-equator", "poles-equator", "poles-equator", "poles-equator", "cities", "cities", "cities", "observatories", "observatories", "observatories", "observatories"]);
    expect(Object.values(QUICK_PLACE_GROUP_LABELS)).toEqual(["Poles & equator", "Cities", "Observatories"]);
    expect(new Set(QUICK_PLACES.map((p) => p.id)).size).toBe(QUICK_PLACES.length);
    expect(new Set(QUICK_PLACES.map((p) => p.label)).size).toBe(QUICK_PLACES.length);
  });
  it("every entry is in range, has at most 4 decimal places, a valid IANA zone, and a dated source", () => {
    const dp = (n: number) => (String(n).split(".")[1] ?? "").length;
    for (const p of QUICK_PLACES) {
      expect(Math.abs(p.lat), p.id).toBeLessThanOrEqual(90);
      expect(Math.abs(p.lon), p.id).toBeLessThanOrEqual(180);
      expect(dp(p.lat), p.id).toBeLessThanOrEqual(4);
      expect(dp(p.lon), p.id).toBeLessThanOrEqual(4);
      expect(Number.isFinite(p.lat + p.lon), p.id).toBe(true);
      expect(isValidTimeZone(p.timezone), p.id).toBe(true);
      expect(p.source.url, p.id).toMatch(/^https:\/\/(en\.wikipedia\.org\/wiki\/|www\.geonames\.org\/)/);
      expect(p.source.retrieved, p.id).toMatch(/^2026-12-\d\d$/);
      expect(p.label.length, p.id).toBeGreaterThan(3);
    }
  });
  it("the poles are the geographic ones (exactly 90), and the places sit in the right hemispheres", () => {
    expect(findQuickPlace("north-pole")).toMatchObject({ lat: 90 });
    expect(findQuickPlace("south-pole")).toMatchObject({ lat: -90 });
    expect(Math.abs(findQuickPlace("quito")!.lat)).toBeLessThan(0.5);
    expect(findQuickPlace("alert")!.lat).toBeGreaterThan(82);
    for (const id of ["hervey-bay", "paranal", "siding-spring"]) expect(findQuickPlace(id)!.lat, id).toBeLessThan(0);
    for (const id of ["calgary", "london", "maunakea", "roque"]) expect(findQuickPlace(id)!.lat, id).toBeGreaterThan(0);
  });
  it("Hervey Bay is the default and matches the app's start place (-25.2876, 152.7694)", () => {
    expect(DEFAULT_PLACE_ID).toBe("hervey-bay");
    expect(findQuickPlace(DEFAULT_PLACE_ID)).toMatchObject({ lat: -25.2876, lon: 152.7694, timezone: "Australia/Brisbane" });
  });
  it("Polaris is within 0.7 degrees of the latitude in altitude for every northern preset (the stars check Siddharth asked for)", () => {
    for (const p of QUICK_PLACES.filter((q) => q.lat > 0)) {
      let lo = 90;
      let hi = -90;
      for (let m = 0; m < 1440; m += 20) {
        const alt = starAltAz(37.95456, 89.26411, p, Date.UTC(2026, 11, 14, 0, m)).altDeg;
        lo = Math.min(lo, alt);
        hi = Math.max(hi, alt);
      }
      expect((lo + hi) / 2, p.id).toBeGreaterThan(p.lat - 0.7);
      expect((lo + hi) / 2, p.id).toBeLessThan(p.lat + 0.7);
    }
  });
  it("converts to the shell's Place shape", () => {
    expect(quickPlaceToPlace(findQuickPlace("london")!)).toEqual({ name: "London, UK", lat: 51.5072, lon: -0.1275, timezone: "Europe/London" });
  });
});
