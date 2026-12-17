import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AIRPORTS_CREDIT, airportLabel, airportsFromFile, loadAirports, normaliseSearch, searchAirports, type AirportFile } from "./airports";
import { parseCsv, selectAirports } from "../../scripts/build-airports";

const file = JSON.parse(readFileSync(new URL("../../public/data/airports.json", import.meta.url), "utf8")) as AirportFile;
const list = airportsFromFile(file);
const byIata = new Map(list.map((a) => [a.iata, a]));

describe("the OurAirports subset (public/data/airports.json)", () => {
  it("is credited, dated, and says what it kept; the credit line is the one for the Credits view", () => {
    expect(file.source).toBe("OurAirports");
    expect(file.licence).toMatch(/Public Domain/);
    expect(file.licenceUrl).toBe("https://ourairports.com/data/");
    expect(file.retrievedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(file.selection).toMatch(/scheduled_service = yes/);
    expect(file.count).toBe(file.airports.length);
    expect(AIRPORTS_CREDIT).toBe("Airport data: OurAirports (public domain)");
    expect(file.fields).toEqual(["iata", "name", "city", "country", "lat", "lon", "size"]);
  });
  it("has 3,244 airports (1,146 large) as Vikram counted, every IATA code unique, positions in range and rounded to 0.001 degree", () => {
    expect(list.length).toBe(3244);
    expect(list.filter((a) => a.size === "L").length).toBe(1146);
    expect(byIata.size).toBe(list.length);
    for (const a of list) {
      expect(a.iata, a.iata).toMatch(/^[A-Z]{3}$/);
      expect(Math.abs(a.lat), a.iata).toBeLessThanOrEqual(90);
      expect(Math.abs(a.lon), a.iata).toBeLessThanOrEqual(180);
      expect(Math.abs(a.lat * 1e3 - Math.round(a.lat * 1e3)), a.iata).toBeLessThan(1e-6);
      expect(Math.abs(a.lon * 1e3 - Math.round(a.lon * 1e3)), a.iata).toBeLessThan(1e-6);
      expect(a.name, a.iata).not.toBe("");
      expect(a.country, a.iata).toMatch(/^[A-Z]{2}$/);
    }
  });
  it("is small (under 100 KB gzipped), spans both hemispheres and many countries, and has the headline airports", () => {
    const raw = readFileSync(new URL("../../public/data/airports.json", import.meta.url));
    expect(raw.length).toBeLessThan(260 * 1024);
    expect(list.some((a) => a.lat < -30)).toBe(true);
    expect(list.some((a) => a.lat > 60)).toBe(true);
    expect(new Set(list.map((a) => a.country)).size).toBeGreaterThan(150);
    for (const c of ["SYD", "MEL", "PER", "SCL", "AKL", "JNB", "CPT", "GRU", "EZE", "LHR", "JFK", "LAX", "HND", "NRT", "SIN", "DXB", "HVB"]) expect(byIata.has(c), c).toBe(true);
    expect(byIata.get("SYD")!.lat).toBeCloseTo(-33.946, 3);
    expect(byIata.get("LHR")!.lon).toBeCloseTo(-0.46, 2);
  });
});

describe("the CSV reader and the filter", () => {
  it("reads quoted fields, doubled quotes, commas and newlines inside quotes, and CRLF", () => {
    expect(parseCsv('a,b,c\r\n"x, y","say ""hi""","line1\nline2"\r\n1,,3\r\n')).toEqual([["a", "b", "c"], ["x, y", 'say "hi"', "line1\nline2"], ["1", "", "3"]]);
  });
  it("keeps large and medium airports with scheduled service and an IATA code, rounds to 0.001, and drops the rest", () => {
    const head = '"id","ident","type","name","latitude_deg","longitude_deg","elevation_ft","continent","iso_country","iso_region","municipality","scheduled_service","icao_code","iata_code","gps_code","local_code","home_link","wikipedia_link","keywords"';
    const row = (type: string, sched: string, iata: string, lat = "10.123456", lon = "20.5"): string => `1,"ICAO1","${type}","Name, ""Q""",${lat},${lon},0,"EU","XX","XX-1","City","${sched}","ICAO1","${iata}",,,,,`;
    const csv = [head, row("large_airport", "yes", "AAA"), row("medium_airport", "yes", "BBB"), row("small_airport", "yes", "CCC"), row("large_airport", "no", "DDD"), row("medium_airport", "yes", ""), row("medium_airport", "yes", "EEE", "95", "0")].join("\n");
    const out = selectAirports(csv);
    expect(out.map((a) => a.iata)).toEqual(["AAA", "BBB"]);
    expect(out[0]).toMatchObject({ lat: 10.123, lon: 20.5, name: 'Name, "Q"', size: "L", city: "City", country: "XX" });
  });
});

describe("airport search (the 'any two airports' picker)", () => {
  const top = (q: string): string[] => searchAirports(list, q).map((a) => a.iata);
  it("an exact IATA code comes first, in any case", () => {
    expect(top("syd")[0]).toBe("SYD");
    expect(top("SCL")[0]).toBe("SCL");
    expect(top("jfk")[0]).toBe("JFK");
  });
  it("finds a city, ignoring accents and punctuation", () => {
    expect(top("sao paulo")).toContain("GRU");
    expect(top("São Paulo")).toEqual(top("sao paulo"));
    expect(top("santiago")[0]).toBe("SCL");
    expect(top("johannesburg")).toContain("JNB");
    expect(top("perth")[0]).toBe("PER");
    expect(top("auckland")[0]).toBe("AKL");
    expect(top("hervey")).toContain("HVB");
  });
  it("empty text, a zero limit and no match give []; the limit is respected; results from a plain Airport array work too", () => {
    expect(searchAirports(list, "")).toEqual([]);
    expect(searchAirports(list, "   ")).toEqual([]);
    expect(searchAirports(list, "qqqzzzxx")).toEqual([]);
    expect(searchAirports(list, "a", 5).length).toBeLessThanOrEqual(5);
    expect(searchAirports(list, "new york", 0)).toEqual([]);
    expect(searchAirports([{ iata: "XYZ", name: "Test Field", city: "Testville", country: "XX", lat: 1, lon: 2 }], "testv")[0]!.iata).toBe("XYZ");
  });
  it("a search with both large and medium matches in the same rank lists a large airport first", () => {
    const hits = searchAirports(list, "london", 20);
    expect(hits.length).toBeGreaterThan(1);
    expect(hits.map((a) => a.iata)).toContain("LHR");
    expect((hits[0] as { size?: string }).size).toBe("L");
  });
  it("normalises and labels", () => {
    expect(normaliseSearch("  São  Paulo/Guarulhos–Governor ")).toBe("sao paulo guarulhos governor");
    expect(airportLabel(byIata.get("SYD")!)).toMatch(/\(SYD\)$/);
  });
});

describe("loadAirports", () => {
  it("fetches once, builds the list, shares it; an aborted signal rejects with an AbortError", async () => {
    let calls = 0;
    const f = (async () => {
      calls++;
      return new Response(JSON.stringify(file), { status: 200 });
    }) as unknown as typeof fetch;
    const a = await loadAirports(undefined, { fetch: f });
    const b = await loadAirports(undefined, { fetch: f });
    expect(calls).toBe(1);
    expect(a).toBe(b);
    expect(a.find((x) => x.iata === "SYD")!.country).toBe("AU");
    const ctl = new AbortController();
    ctl.abort();
    await expect(loadAirports(ctl.signal, { fetch: f })).rejects.toMatchObject({ name: "AbortError" });
  });
});
