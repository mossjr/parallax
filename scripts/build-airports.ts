// Builds public/data/airports.json from the OurAirports CSV (Demo 4, "Flight paths").
//
// Source: https://davidmegginson.github.io/ourairports-data/airports.csv (OurAirports, https://ourairports.com/data/).
// Licence: "All data is released to the Public Domain, and comes with no guarantee of accuracy or fitness for use"
// (https://ourairports.com/data/, read 2026-12-17). Credit is requested but not required; we credit it anyway.
//
// Kept: type large_airport or medium_airport, scheduled_service = yes, and an IATA code (so a person can type "SYD").
// Run: node --dns-result-order=ipv4first scripts/build-airports.ts [path/to/airports.csv]   (downloads when no path is given)
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const SOURCE_URL = "https://davidmegginson.github.io/ourairports-data/airports.csv";
const OUT = new URL("../public/data/airports.json", import.meta.url).pathname;

/** RFC 4180 CSV: quoted fields, doubled quotes, newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

export interface AirportRecord {
  iata: string;
  icao: string;
  name: string;
  city: string;
  country: string;
  lat: number;
  lon: number;
  /** L = large_airport, M = medium_airport (OurAirports' own classification). */
  size: "L" | "M";
}

export function selectAirports(csv: string): AirportRecord[] {
  const rows = parseCsv(csv);
  const head = rows[0]!;
  const col = (n: string): number => {
    const i = head.indexOf(n);
    if (i < 0) throw new Error(`column ${n} missing from the OurAirports file`);
    return i;
  };
  const [cType, cName, cLat, cLon, cCountry, cCity, cSched, cIcao, cIata, cIdent] = ["type", "name", "latitude_deg", "longitude_deg", "iso_country", "municipality", "scheduled_service", "icao_code", "iata_code", "ident"].map(col) as [number, number, number, number, number, number, number, number, number, number];
  const out: AirportRecord[] = [];
  for (const r of rows.slice(1)) {
    const type = r[cType];
    if (type !== "large_airport" && type !== "medium_airport") continue;
    if (r[cSched] !== "yes") continue;
    const iata = (r[cIata] ?? "").trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(iata)) continue;
    const lat = Number(r[cLat]);
    const lon = Number(r[cLon]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
    out.push({
      iata,
      icao: (r[cIcao] || r[cIdent] || "").trim().toUpperCase(),
      name: (r[cName] ?? "").trim(),
      city: (r[cCity] ?? "").trim(),
      country: (r[cCountry] ?? "").trim(),
      lat: Math.round(lat * 1e4) / 1e4,
      lon: Math.round(lon * 1e4) / 1e4,
      size: type === "large_airport" ? "L" : "M",
    });
  }
  // an IATA code is unique in the real world; if the data ever repeats one, keep the large airport, then the first
  const byIata = new Map<string, AirportRecord>();
  for (const a of out) {
    const have = byIata.get(a.iata);
    if (!have || (have.size === "M" && a.size === "L")) byIata.set(a.iata, a);
  }
  return [...byIata.values()].sort((a, b) => a.iata.localeCompare(b.iata));
}

async function main(): Promise<void> {
  const path = process.argv[2];
  let csv: string;
  if (path) csv = readFileSync(path, "utf8");
  else {
    const res = await fetch(SOURCE_URL, { headers: { "user-agent": "ParallaxBuild/0.1 (personal project; github.com/mossjr/parallax)" } });
    if (!res.ok) throw new Error(`download failed: ${res.status}`);
    csv = await res.text();
  }
  const airports = selectAirports(csv);
  const doc = {
    source: "OurAirports",
    sourceUrl: SOURCE_URL,
    licence: "Public Domain, no guarantee of accuracy or fitness for use",
    licenceUrl: "https://ourairports.com/data/",
    credit: "Airport data: OurAirports (ourairports.com), public domain.",
    retrievedOn: new Date().toISOString().slice(0, 10),
    selection: "type large_airport or medium_airport, scheduled_service = yes, with an IATA code",
    count: airports.length,
    fields: ["iata", "icao", "name", "city", "country", "lat", "lon", "size"],
    airports: airports.map((a) => [a.iata, a.icao, a.name, a.city, a.country, a.lat, a.lon, a.size]),
  };
  mkdirSync(new URL("../public/data/", import.meta.url).pathname, { recursive: true });
  writeFileSync(OUT, JSON.stringify(doc) + "\n");
  console.log(`wrote ${airports.length} airports (${airports.filter((a) => a.size === "L").length} large) to public/data/airports.json`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
