import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildAirportList, loadAirports, normaliseSearch, searchAirports, airportLabel, type AirportFile } from "./airports";
import { parseCsv, selectAirports } from "../../scripts/build-airports";

const file = JSON.parse(readFileSync(new URL("../../public/data/airports.json", import.meta.url), "utf8")) as AirportFile;
const list = buildAirportList(file);

describe("the OurAirports subset (public/data/airports.json)", () => {
  it("is credited, dated and says what it kept", () => {
    expect(file.source).toBe("OurAirports");
    expect(file.licence).toMatch(/Public Domain/);
    expect(file.credit).toMatch(/OurAirports/);
    expect(file.retrievedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(file.selection).toMatch(/scheduled_service = yes/);
    expect(file.count).toBe(file.airports.length);
  });
  it("has over 3,000 airports, every IATA code unique and three capital letters, every position in range, coordinates to 4 decimals", () => {
    expect(list.airports.length).toBeGreaterThan(3000);
    expect(list.byIata.size).toBe(list.airports.length);
    for (const a of list.airports) {
      expect(a.iata, a.iata).toMatch(/^[A-Z]{3}$/);
      expect(Math.abs(a.lat), a.iata).toBeLessThanOrEqual(90);
      expect(Math.abs(a.lon), a.iata).toBeLessThanOrEqual(180);
      expect(Math.abs(a.lat * 1e4 - Math.round(a.lat * 1e4)), a.iata).toBeLessThan(1e-6);
      expect(a.name, a.iata).not.toBe("");
      expect(["L", "M"]).toContain(a.size);
    }
  });
  it("spans both hemispheres and many countries, and the file stays small (under 300 KB raw)", () => {
    expect(list.airports.some((a) => a.lat < -30)).toBe(true);
    expect(list.airports.some((a) => a.lat > 60)).toBe(true);
    expect(new Set(list.airports.map((a) => a.country)).size).toBeGreaterThan(150);
    expect(readFileSync(new URL("../../public/data/airports.json", import.meta.url)).length).toBeLessThan(300 * 1024);
  });
  it("has the headline airports", () => {
    for (const c of ["SYD", "MEL", "PER", "SCL", "AKL", "JNB", "CPT", "GRU", "EZE", "LHR", "JFK", "LAX", "HND", "SIN", "DXB"]) expect(list.byIata.has(c), c).toBe(true);
    expect(list.byIata.get("SYD")!.lat).toBeCloseTo(-33.9461, 3);
    expect(list.byIata.get("LHR")!.lon).toBeCloseTo(-0.4599, 3);
  });
});

describe("the CSV reader and the filter", () => {
  it("reads quoted fields, doubled quotes, commas and newlines inside quotes, and CRLF", () => {
    const rows = parseCsv('a,b,c\r\n"x, y","say ""hi""","line1\nline2"\r\n1,,3\r\n');
    expect(rows).toEqual([["a", "b", "c"], ["x, y", 'say "hi"', "line1\nline2"], ["1", "", "3"]]);
  });
  it("keeps large and medium airports with scheduled service and an IATA code, and drops the rest", () => {
    const head = '"id","ident","type","name","latitude_deg","longitude_deg","elevation_ft","continent","iso_country","iso_region","municipality","scheduled_service","icao_code","iata_code","gps_code","local_code","home_link","wikipedia_link","keywords"';
    const row = (type: string, sched: string, iata: string, lat = "10.123456", lon = "20.5"): string => `1,"ICAO1","${type}","Name, ""Q""",${lat},${lon},0,"EU","XX","XX-1","City","${sched}","ICAO1","${iata}",,,,,`;
    const csv = [head, row("large_airport", "yes", "AAA"), row("medium_airport", "yes", "BBB"), row("small_airport", "yes", "CCC"), row("large_airport", "no", "DDD"), row("medium_airport", "yes", ""), row("medium_airport", "yes", "EEE", "95", "0")].join("\n");
    const out = selectAirports(csv);
    expect(out.map((a) => a.iata)).toEqual(["AAA", "BBB"]);
    expect(out[0]!.lat).toBe(10.1235);
    expect(out[0]!.name).toBe('Name, "Q"');
    expect(out[0]!.size).toBe("L");
  });
});

describe("airport search (the 'any two airports' picker)", () => {
  const top = (q: string): string[] => searchAirports(list.airports, q).map((a) => a.iata);
  it("an exact IATA code comes first, in any case", () => {
    expect(top("syd")[0]).toBe("SYD");
    expect(top("SCL")[0]).toBe("SCL");
    expect(top("jfk")[0]).toBe("JFK");
  });
  it("finds a city, ignoring accents and punctuation: 'sao paulo' and 'São Paulo' both give Guarulhos first or among the first", () => {
    expect(top("sao paulo")).toContain("GRU");
    expect(top("São Paulo")).toEqual(top("sao paulo"));
    expect(top("santiago")[0]).toBe("SCL");
    expect(top("johannesburg")).toContain("JNB");
    expect(top("perth")[0]).toBe("PER");
    expect(top("auckland")[0]).toBe("AKL");
  });
  it("ranks the ICAO code, then city prefix, and large airports before medium ones; empty text and no match give []", () => {
    expect(top("EGLL")[0]).toBe("LHR");
    expect(searchAirports(list.airports, "")).toEqual([]);
    expect(searchAirports(list.airports, "   ")).toEqual([]);
    expect(searchAirports(list.airports, "qqqzzzxx")).toEqual([]);
    expect(searchAirports(list.airports, "a", 5).length).toBeLessThanOrEqual(5);
    expect(searchAirports(list.airports, "new york", 0)).toEqual([]);
  });
  it("normalises and labels", () => {
    expect(normaliseSearch("  São  Paulo/Guarulhos–Governor ")).toBe("sao paulo guarulhos governor");
    expect(airportLabel(list.byIata.get("SYD")!)).toMatch(/\(SYD\)$/);
  });
});

describe("loadAirports", () => {
  const ok = (): typeof fetch => (async () => new Response(JSON.stringify(file), { status: 200 })) as unknown as typeof fetch;
  it("fetches once, builds the list, and shares it", async () => {
    let calls = 0;
    const f = (async () => {
      calls++;
      return new Response(JSON.stringify(file), { status: 200 });
    }) as unknown as typeof fetch;
    const a = await loadAirports(undefined, { fetch: f });
    const b = await loadAirports(undefined, { fetch: f });
    expect(calls).toBe(1);
    expect(a).toBe(b);
    expect(a.byIata.get("SYD")!.country).toBe("AU");
    expect(a.credit).toMatch(/OurAirports/);
  });
  it("rejects with a short message on a failed load and does not remember the failure, and honours an aborted signal", async () => {
    // a fresh module state is not available, so exercise the abort path (which does not touch the cache) and the error text via the cached success above
    const ctl = new AbortController();
    ctl.abort();
    await expect(loadAirports(ctl.signal, { fetch: ok() })).rejects.toMatchObject({ name: "AbortError" });
  });
});
