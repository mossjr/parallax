import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isValidTimeZone } from "./time";
import { DEFAULT_OBSERVERS, ECLIPSE_SOURCE, LUNAR_ECLIPSES, OBSERVER_PRESETS, contactMs, eclipseById, greatestMs, type ContactName, type LunarEclipse } from "./eclipses";

const secs = (iso: string, from: string): number => (Date.parse(iso) - Date.parse(from)) / 1000;
const CONTACTS: ContactName[] = ["P1", "U1", "U2", "U3", "U4", "P4"];

/** NASA's decade table, https://eclipse.gsfc.nasa.gov/LEdecade/LEdecade2021.html, read on 2026-12-17 as text: date, TD of greatest eclipse, type, Saros, umbral magnitude, partial and total duration to the minute. */
const DECADE_TABLE: Record<string, { td: string; type: string; saros: number; um: number; partialMin: number; totalMin: number | null }> = {
  "2021-05-26": { td: "11:19:53", type: "total", saros: 121, um: 1.009, partialMin: 187, totalMin: 15 },
  "2021-11-19": { td: "09:04:06", type: "partial", saros: 126, um: 0.974, partialMin: 208, totalMin: null },
  "2022-05-16": { td: "04:12:42", type: "total", saros: 131, um: 1.414, partialMin: 207, totalMin: 85 },
  "2022-11-08": { td: "11:00:22", type: "total", saros: 136, um: 1.359, partialMin: 220, totalMin: 85 },
  "2025-03-14": { td: "06:59:56", type: "total", saros: 123, um: 1.178, partialMin: 218, totalMin: 65 },
  "2025-09-07": { td: "18:12:58", type: "total", saros: 128, um: 1.362, partialMin: 209, totalMin: 82 },
  "2026-03-03": { td: "11:34:52", type: "total", saros: 133, um: 1.151, partialMin: 207, totalMin: 58 },
  "2026-08-28": { td: "04:14:04", type: "partial", saros: 138, um: 0.93, partialMin: 198, totalMin: null },
  "2028-12-31": { td: "16:53:15", type: "total", saros: 125, um: 1.246, partialMin: 209, totalMin: 71 },
  "2029-06-26": { td: "03:23:23", type: "total", saros: 130, um: 1.844, partialMin: 220, totalMin: 102 },
  "2029-12-20": { td: "22:43:12", type: "total", saros: 135, um: 1.117, partialMin: 213, totalMin: 54 },
};
const tdSeconds = (td: string): number => td.split(":").reduce((a, v) => a * 60 + Number(v), 0);

describe("the eclipse catalogue subset (copied from NASA's charts, checked four ways)", () => {
  it("has the 11 eclipses, in date order, with unique ids that are the UT date of greatest eclipse", () => {
    expect(LUNAR_ECLIPSES).toHaveLength(11);
    const ids = LUNAR_ECLIPSES.map((e) => e.id);
    expect([...ids].sort()).toEqual(ids);
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of LUNAR_ECLIPSES) expect(e.greatestUtc.slice(0, 10)).toBe(e.id);
    expect(eclipseById("2025-09-07")?.type).toBe("total");
    expect(eclipseById("1999-01-01")).toBeUndefined();
  });
  it("(1) the printed durations equal the differences between the printed contacts, to the second", () => {
    for (const e of LUNAR_ECLIPSES) {
      const d = (a: ContactName, b: ContactName): number => secs(e.contactsUtc[b]!, e.contactsUtc[a]!);
      expect(Math.abs(d("P1", "P4") - e.durationsSeconds.penumbral), `${e.id} penumbral`).toBeLessThanOrEqual(1);
      expect(Math.abs(d("U1", "U4") - e.durationsSeconds.umbral!), `${e.id} umbral`).toBeLessThanOrEqual(1);
      if (e.type === "total") expect(Math.abs(d("U2", "U3") - e.durationsSeconds.total!), `${e.id} total`).toBeLessThanOrEqual(1);
    }
  });
  it("contacts are in order, greatest eclipse sits between U1 and U4, and a partial eclipse has no U2 or U3", () => {
    for (const e of LUNAR_ECLIPSES) {
      const present = CONTACTS.filter((c) => contactMs(e, c) !== null);
      const ms = present.map((c) => contactMs(e, c)!);
      expect([...ms].sort((a, b) => a - b)).toEqual(ms);
      expect(greatestMs(e)).toBeGreaterThan(contactMs(e, "U1")!);
      expect(greatestMs(e)).toBeLessThan(contactMs(e, "U4")!);
      if (e.type === "partial") {
        expect(present).toEqual(["P1", "U1", "U4", "P4"]);
        expect(e.durationsSeconds.total).toBeNull();
      } else expect(present).toEqual(CONTACTS);
    }
  });
  it("(2) TD minus UT equals the printed delta T, within the rounding of the printed seconds", () => {
    for (const e of LUNAR_ECLIPSES) {
      const utTime = e.greatestUtc.slice(11, 19);
      const diff = tdSeconds(e.greatestTd) - tdSeconds(utTime);
      expect(Math.abs(diff - e.deltaTSeconds), e.id).toBeLessThanOrEqual(1);
    }
  });
  it("(3) the printed shadow radii are NASA's rule (1.01 x the Moon's parallax) applied to the printed Sun and Moon sizes", () => {
    for (const e of LUNAR_ECLIPSES) {
      const piM = e.moon.parallaxArcsec;
      const piS = e.sun.parallaxArcsec;
      const sS = e.sun.semiDiameterArcsec;
      expect(Math.abs(e.umbraRadiusDeg - (1.01 * piM + piS - sS) / 3600), `${e.id} umbra`).toBeLessThan(0.0006);
      expect(Math.abs(e.penumbraRadiusDeg - (1.01 * piM + piS + sS) / 3600), `${e.id} penumbra`).toBeLessThan(0.0006);
    }
  });
  it("(4) agrees with NASA's decade table, a second page: date, type, Saros, umbral magnitude, time of greatest eclipse, durations", () => {
    for (const e of LUNAR_ECLIPSES) {
      const row = DECADE_TABLE[e.id]!;
      expect(row, e.id).toBeDefined();
      expect(e.type).toBe(row.type);
      expect(e.saros).toBe(row.saros);
      expect(Math.abs(e.umbralMagnitude - row.um)).toBeLessThan(0.0006);
      expect(Math.abs(tdSeconds(e.greatestTd) - tdSeconds(row.td))).toBeLessThanOrEqual(1);
      expect(Math.round(e.durationsSeconds.umbral! / 60)).toBeCloseTo(row.partialMin, 0);
      if (row.totalMin !== null) expect(Math.round(e.durationsSeconds.total! / 60)).toBe(row.totalMin);
    }
  });
  it("the type matches the magnitude: total at 1 or more, partial between 0 and 1", () => {
    for (const e of LUNAR_ECLIPSES) expect(e.type === "total" ? e.umbralMagnitude >= 1 : e.umbralMagnitude > 0 && e.umbralMagnitude < 1, e.id).toBe(true);
  });
  it("every record names NASA's chart on an https page and the credit is on the source object", () => {
    for (const e of LUNAR_ECLIPSES) expect(e.plotUrl).toMatch(/^https:\/\/eclipse\.gsfc\.nasa\.gov\/LEplot\/LEplot2001\/LE\d{4}[A-Z][a-z]{2}\d{2}[TPN]\.pdf$/);
    expect(ECLIPSE_SOURCE.credit).toBe("Eclipse Predictions by Fred Espenak, NASA's GSFC");
    expect(ECLIPSE_SOURCE.decadeTable).toMatch(/^https:/);
  });
  it("no record has a field the chart does not print: partial eclipses carry no total duration", () => {
    const partials: LunarEclipse[] = LUNAR_ECLIPSES.filter((e) => e.type === "partial");
    expect(partials.length).toBeGreaterThan(0);
    for (const e of partials) expect(e.durationsSeconds.total).toBeNull();
  });
});

describe("the eclipse photographs", () => {
  const file = JSON.parse(readFileSync("public/photos/photos.json", "utf8")) as unknown;
  const all = (Array.isArray(file) ? file : (file as { photos: unknown[] }).photos) as Array<Record<string, unknown>>;
  const photos = all.filter((p) => p["demo"] === "lunar-eclipse");
  it("there are five, each of a catalogued eclipse, with the place and coordinates, an open licence and a Commons file page", () => {
    expect(photos).toHaveLength(5);
    for (const p of photos) {
      expect(p["kind"]).toBe("eclipse-sequence");
      expect(eclipseById(String(p["eclipseId"])), String(p["id"])).toBeDefined();
      expect(typeof p["lat"]).toBe("number");
      expect(typeof p["lon"]).toBe("number");
      expect(Math.abs(p["lat"] as number)).toBeLessThanOrEqual(90);
      expect(String(p["licence"])).toMatch(/^CC BY(-SA)? 4\.0$|^CC0$|^Public domain$/);
      expect(String(p["sourceUrl"])).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      expect(String(p["caption"])).toMatch(/file page/);
    }
  });
  it("the same eclipse is shown from two places for the two 2025 eclipses: the same stage, different skies", () => {
    for (const id of ["2025-03-14", "2025-09-07"]) expect(photos.filter((p) => p["eclipseId"] === id).length).toBeGreaterThanOrEqual(2);
  });
  it("the NASA photograph carries NASA's credit line and the media-guidelines page as its licence page", () => {
    const k = photos.find((p) => p["id"] === "eclipse-2022-ksc-composite")!;
    expect(String(k["modifications"])).toContain("NASA/Joel Kowsky");
    expect(k["licenceUrl"]).toBe("https://www.nasa.gov/nasa-brand-center/images-and-media/");
  });
});

describe("observer presets", () => {
  it("six places with unique ids, valid coordinates and IANA time zones; the default three are among them", () => {
    expect(OBSERVER_PRESETS).toHaveLength(6);
    expect(new Set(OBSERVER_PRESETS.map((o) => o.id)).size).toBe(6);
    for (const o of OBSERVER_PRESETS) {
      expect(Math.abs(o.lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(o.lon)).toBeLessThanOrEqual(180);
      expect(isValidTimeZone(o.timezone), o.id).toBe(true);
    }
    for (const id of DEFAULT_OBSERVERS) expect(OBSERVER_PRESETS.some((o) => o.id === id)).toBe(true);
  });
  it("the local clock at the 2025-09-07 greatest eclipse: Hervey Bay is after 4 am, London is after 7 pm", () => {
    const g = Date.parse("2025-09-07T18:11:43Z");
    const hour = (tz: string): number => Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hour12: false }).format(g));
    expect(hour("Australia/Brisbane")).toBe(4);
    expect(hour("Europe/London")).toBe(19);
  });
});
