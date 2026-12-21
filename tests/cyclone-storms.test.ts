// Demo 8's storm presets and sources: the typed-in tracks are checked line by line against the agencies' raw lines (tests/fixtures/storm-source-lines.json, copied unchanged from the files),
// the stated facts (peak, landfall) against the tracks, the spin by hemisphere against the latitude rule, and the sources against the claims that cite them.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TC_MIN_LATITUDE_DEG, canFormAt, cycloneSpin } from "../src/core/cyclone";
import { CYCLONE_CLAIMS, CYCLONE_SOURCES, cycEntryId } from "../src/core/cyclone-sources";
import { STORMS, stormById, stormPeak, stormSeed, stormSpin, type StormPreset } from "../src/core/cyclone-storms";
import { CLAIMS, SOURCES, SOURCE_ENTRIES } from "../src/core/sources";

const fx = JSON.parse(readFileSync(new URL("./fixtures/storm-source-lines.json", import.meta.url), "utf8")) as {
  hurdat2_AL122005: string[];
  ibtracs_columns: string[];
  ibtracs: Record<string, { sid: string; rows: string[][] }>;
};
const num = (s: string | undefined): number | null => (s === undefined || s.trim() === "" || s.trim() === "-999" ? null : Number(s));
const get = (id: string): StormPreset => stormById(id)!;

/** Independent parse of the raw HURDAT2 lines: "YYYYMMDD, HHMM, id, status, 23.1N, 75.1W, kt, mb, ...". */
function hurdatRows() {
  const head = fx.hurdat2_AL122005[0]!.split(",").map((s) => s.trim());
  expect(head[0]).toBe("AL122005");
  expect(head[1]).toBe("KATRINA");
  const n = Number(head[2]);
  const rows = fx.hurdat2_AL122005.slice(1);
  expect(rows).toHaveLength(n);
  return rows.map((l) => {
    const f = l.split(",").map((s) => s.trim());
    const hemi = (v: string): number => Number(v.slice(0, -1)) * ("NE".includes(v.slice(-1)) ? 1 : -1);
    return { t: `${f[0]!.slice(0, 4)}-${f[0]!.slice(4, 6)}-${f[0]!.slice(6, 8)}T${f[1]!.slice(0, 2)}:${f[1]!.slice(2, 4)}Z`, lat: hemi(f[4]!), lon: hemi(f[5]!), kt: Number(f[6]), mb: num(f[7]) };
  });
}
/** Independent parse of the IBTrACS rows kept at 6-hour times inside [from, to] (UTC strings as in the file). */
function ibRows(key: string, from: string, to: string) {
  const c = fx.ibtracs_columns;
  const ix = (n: string): number => c.indexOf(n);
  return fx.ibtracs[key]!.rows
    .filter((r) => ["00:00", "06:00", "12:00", "18:00"].includes(r[ix("ISO_TIME")]!.slice(11, 16)) && r[ix("ISO_TIME")]! >= from && r[ix("ISO_TIME")]! <= to)
    .map((r) => ({ t: r[ix("ISO_TIME")]!.replace(" ", "T").slice(0, 16) + "Z", lat: Number(r[ix("LAT")]), lon: Number(r[ix("LON")]), usaKt: num(r[ix("USA_WIND")]), usaMb: num(r[ix("USA_PRES")]), wmoKt: num(r[ix("WMO_WIND")]) }));
}

describe("the tracks are the agencies' lines", () => {
  it("Katrina: all 34 HURDAT2 records, in order, position, 1-minute wind and pressure unchanged", () => {
    const raw = hurdatRows();
    const t = get("katrina").track;
    expect(t).toHaveLength(raw.length);
    raw.forEach((r, i) => {
      expect([t[i]!.t, t[i]!.lat, t[i]!.lon, t[i]!.windKt, t[i]!.pressureMb], String(i)).toEqual([r.t, r.lat, r.lon, r.kt, r.mb]);
      expect(t[i]!.windKtRegional).toBeNull();
    });
  });
  const IB: [string, string, string, string][] = [["haiyan", "haiyan", "2013-11-02 06:00", "2013-11-11 06:00"], ["yasi", "yasi", "2011-01-29 00:00", "2011-02-06 18:00"], ["catarina", "catarina", "2004-03-25 00:00", "2004-03-29 00:00"]];
  for (const [id, key, from, to] of IB) {
    it(`${id}: every 6-hourly IBTrACS row from ${from} to ${to}: position, 1-minute wind, pressure and the regional 10-minute wind unchanged`, () => {
      const raw = ibRows(key, from, to);
      const t = get(id).track;
      expect(t).toHaveLength(raw.length);
      raw.forEach((r, i) => {
        expect([t[i]!.t, t[i]!.lat, t[i]!.lon, t[i]!.windKt, t[i]!.pressureMb, t[i]!.windKtRegional], `${id} ${i}`).toEqual([r.t, r.lat, r.lon, r.usaKt, r.usaMb, r.wmoKt]);
      });
      expect(fx.ibtracs[key]!.sid).toBe({ haiyan: "2013306N07162", yasi: "2011028S13180", catarina: "2004086S29318" }[id]);
    });
  }
  it("times run forward, at six-hour steps (HURDAT2's landfall records are the only extra times), and every point is a real place", () => {
    for (const s of STORMS) {
      for (let i = 0; i < s.track.length; i++) {
        const p = s.track[i]!;
        expect(Math.abs(p.lat), `${s.id} ${i}`).toBeLessThanOrEqual(90);
        expect(Math.abs(p.lon)).toBeLessThanOrEqual(180);
        expect(p.windKt).toBeGreaterThan(0);
        if (i > 0) {
          const dh = (Date.parse(p.t) - Date.parse(s.track[i - 1]!.t)) / 36e5;
          expect(dh, `${s.id} ${i}`).toBeGreaterThan(0);
          expect(dh).toBeLessThanOrEqual(6);
          if (s.id !== "katrina") expect(dh).toBe(6);
        }
      }
    }
    const l = get("katrina").track.map((p) => p.t.slice(11, 16)).filter((x) => !["00:00", "06:00", "12:00", "18:00"].includes(x));
    expect(l).toEqual(["22:30", "11:10", "14:45"]); // the three landfall records
  });
});

describe("hemisphere and spin", () => {
  it("each storm stays in its hemisphere the whole way, and every point is outside the band near the equator where no storm forms", () => {
    for (const s of STORMS) {
      for (const p of s.track) {
        expect(Math.sign(p.lat), `${s.id} ${p.t}`).toBe(s.hemisphere === "north" ? 1 : -1);
        expect(canFormAt(p.lat), `${s.id} ${p.t} ${p.lat}`).toBe(true);
      }
    }
  });
  it("the spin the rule gives at the seed: Katrina and Haiyan counter-clockwise, Yasi and Catarina clockwise; the seed is the first tropical-storm-strength (34 kt) point", () => {
    expect(STORMS.map((s) => [s.id, stormSpin(s)])).toEqual([["katrina", "counter-clockwise"], ["haiyan", "counter-clockwise"], ["yasi", "clockwise"], ["catarina", "clockwise"]]);
    for (const s of STORMS) {
      const seed = stormSeed(s);
      expect(seed.windKt).toBeGreaterThanOrEqual(34);
      const i = s.track.indexOf(seed);
      if (i > 0) expect(s.track[i - 1]!.windKt).toBeLessThan(34);
      expect(Math.abs(seed.lat)).toBeGreaterThanOrEqual(TC_MIN_LATITUDE_DEG);
      expect(cycloneSpin(seed.lat)).toBe(s.hemisphere === "north" ? "counter-clockwise" : "clockwise");
    }
    expect(stormSeed(get("katrina")).t).toBe("2005-08-24T12:00Z"); // 35 kt, the first tropical-storm record in HURDAT2
    expect(stormSeed(get("catarina")).t).toBe("2004-03-25T18:00Z"); // the record opens at 45 kt
  });
});

describe("the stated facts agree with the tracks", () => {
  it("Katrina: peak 150 kt and 902 mb at 1800 UTC 28 August (NHC report); landfall record near Buras at 1110 UTC 29 August, 110 kt", () => {
    const k = get("katrina");
    const peak = stormPeak(k);
    expect([peak.t, peak.windKt, peak.pressureMb]).toEqual(["2005-08-28T18:00Z", 150, 902]);
    const land = k.track.find((p) => p.t === "2005-08-29T11:10Z")!;
    expect([land.lat, land.lon, land.windKt]).toEqual([29.3, -89.6, 110]);
    expect(CLAIMS.find((c) => c.id === "cyclone.katrina.peak")!.text).toMatch(/150 kt at 1800 UTC on 28 August 2005/);
  });
  it("Haiyan: the 1-minute peak is 170 kt, which is the 315 km/h NASA quotes from the JTWC (170 kt = 314.8 km/h); the 10-minute JMA figure is 125 kt, a different average", () => {
    const h = get("haiyan");
    const peak = stormPeak(h);
    expect(peak.windKt).toBe(170);
    expect(peak.windKt * 1.852).toBeCloseTo(315, 0);
    expect(Math.max(...h.track.map((p) => p.windKtRegional ?? 0))).toBe(125);
    expect(h.note).toMatch(/1 minute and 10 minutes/);
  });
  it("Haiyan: between the 18:00 UTC and 00:00 UTC positions the track passes eastern Samar at 20:40 UTC, the time NASA gives for first landfall (Guiuan is near 11.0 N 125.7 E)", () => {
    const t = get("haiyan").track;
    const a = t.find((p) => p.t === "2013-11-07T18:00Z")!, b = t.find((p) => p.t === "2013-11-08T00:00Z")!;
    const f = (20 + 40 / 60 - 18) / 6;
    const lat = a.lat + (b.lat - a.lat) * f, lon = a.lon + (b.lon - a.lon) * f;
    expect(Math.hypot(lat - 11.03, lon - 125.72)).toBeLessThan(0.5);
  });
  it("Yasi: at 14:30 UTC on 2 February (the middle of 'between midnight and 1 am' on the 3rd, UTC+10) the track is at Mission Beach (17.87 S 146.10 E); peak 135 kt (JTWC, 1-minute) against 110 kt (Bureau, 10-minute)", () => {
    const y = get("yasi");
    const a = y.track.find((p) => p.t === "2011-02-02T12:00Z")!, b = y.track.find((p) => p.t === "2011-02-02T18:00Z")!;
    const f = 2.5 / 6;
    expect(Math.hypot(a.lat + (b.lat - a.lat) * f + 17.87, a.lon + (b.lon - a.lon) * f - 146.1)).toBeLessThan(0.3);
    expect(stormPeak(y).windKt).toBe(135);
    expect(Math.max(...y.track.map((p) => p.windKtRegional ?? 0))).toBe(110);
  });
  it("Catarina: the record is unnamed, peaks at 75 kt (a Category 1 hurricane), and reaches the coast between the 00:00 and 06:00 UTC positions on 28 March, which is late on Saturday 27 March in Brazil (UTC-3)", () => {
    const c = get("catarina");
    expect(stormPeak(c).windKt).toBe(75);
    expect(c.alsoCalled).toMatch(/unnamed/);
    expect(c.note).toMatch(/no official warning system|official warning system/);
    const at6 = c.track.find((p) => p.t === "2004-03-28T06:00Z")!;
    expect(at6.lon).toBeGreaterThan(-50); // the coast of Santa Catarina is near 49 W
    expect(at6.windKt).toBe(75);
  });
  it("every preset's claims exist and are on the page's source list", () => {
    for (const s of STORMS) {
      expect(SOURCES.find((x) => x.id === s.trackSource), s.id).toBeDefined();
      expect(SOURCE_ENTRIES[s.trackSource], s.id).toBeDefined();
      for (const c of s.claims) {
        expect(CLAIMS.find((x) => x.id === c), c).toBeDefined();
        expect(SOURCE_ENTRIES[cycEntryId(c)], c).toBeDefined();
      }
    }
  });
});

describe("the sources and claims", () => {
  it("every claim has a quote under 25 words, a source from this file, a locator, the cyclones demo and a neutral wording", () => {
    const ids = new Set(CYCLONE_SOURCES.map((s) => s.id));
    for (const c of CYCLONE_CLAIMS) {
      expect(c.quote, c.id).toBeTruthy();
      expect(c.quote!.split(/\s+/).length, c.id).toBeLessThan(25);
      expect(c.locator, c.id).toBeTruthy();
      expect(c.demos).toEqual(["cyclones"]);
      for (const s of c.sourceIds) expect(ids.has(s), `${c.id} ${s}`).toBe(true);
      expect(SOURCE_ENTRIES[cycEntryId(c.id)], c.id).toBeDefined();
    }
    const text = JSON.stringify([CYCLONE_SOURCES.map((s) => [s.title, s.note]), CYCLONE_CLAIMS.map((c) => c.text)]);
    expect(text).not.toMatch(/\b(impossible|fake|hoax|debunk\w*|conspirac\w*|absurd|ridiculous|myth|wrong|proves?)\b/i);
  });
  it("the Flat Earth Society's statements are on the flat side and the rest are not; the two distances match the constants the app uses", () => {
    expect(CYCLONE_CLAIMS.filter((c) => c.side === "flat").map((c) => c.id)).toEqual(["cyclone.flat.stationary", "cyclone.flat.notrotating", "cyclone.flat.directions", "cyclone.flat.cause", "cyclone.flat.counter", "cyclone.flat.vortex"]);
    expect(CYCLONE_CLAIMS.find((c) => c.id === "cyclone.equator.noaa")!.value).toBe(300);
    expect(CYCLONE_CLAIMS.find((c) => c.id === "cyclone.equator.bom")!.value).toBe(500);
    for (const id of ["cyclone.flat.directions", "cyclone.flat.cause"]) expect(CYCLONE_CLAIMS.find((c) => c.id === id)!.sourceIds).toEqual(["cy-tfes-coriolis-weather"]);
  });
  it("the rule has two independent sources (NOAA, the Bureau) and the flat wiki agrees on the directions", () => {
    const rule = CYCLONE_CLAIMS.filter((c) => /^cyclone\.(rotation|flat\.directions)/.test(c.id));
    expect(rule.map((c) => c.sourceIds[0])).toEqual(["cy-noaa-faq", "cy-bom-what", "cy-tfes-coriolis-weather"]);
  });
});
