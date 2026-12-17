// Builds src/core/fixtures/moon-horizons.json: the Moon's apparent position, topocentric altitude and azimuth, and the position angle of its
// north pole (NP.ang), asked of JPL Horizons (DE441) for a grid of places and instants. This is the reference the Moon tests compare against.
//   node --dns-result-order=ipv4first --network-family-autoselection-attempt-timeout=500 scripts/make-moon-reference.ts
// The fixture stores the exact request parameters and the day it was fetched, so a reader can re-run any row at
// https://ssd.jpl.nasa.gov/api/horizons.api . No credentials are involved. Not run in CI.
import { writeFileSync } from "node:fs";

const API = "https://ssd.jpl.nasa.gov/api/horizons.api";
const KM_PER_AU = 149_597_870.7;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const jd = (iso: string): number => Date.parse(iso) / 86_400_000 + 2440587.5;

const observers: { name: string; lat: number; lon: number }[] = [
  { name: "London", lat: 51.5072, lon: -0.1275 },
  { name: "Reykjavik", lat: 64.1466, lon: -21.9426 },
  { name: "Sydney", lat: -33.8688, lon: 151.2093 },
  { name: "Santiago", lat: -33.4489, lon: -70.6693 },
  { name: "Quito", lat: -0.22, lon: -78.5125 },
  { name: "Hervey Bay", lat: -25.2876, lon: 152.7694 },
  { name: "Calgary", lat: 51.0475, lon: -114.0625 },
  { name: "Alert", lat: 82.5, lon: -62.35 },
  { name: "Cape Town", lat: -33.9249, lon: 18.4241 },
];
const times = [
  "2026-12-24T00:00:00Z", "2026-12-24T06:00:00Z", "2026-12-24T12:00:00Z", "2026-12-24T18:00:00Z", "2026-12-25T00:00:00Z", "2026-12-25T12:00:00Z",
  "2026-03-03T11:00:00Z", "2026-03-03T17:00:00Z", "2026-07-18T02:00:00Z", "2026-07-18T14:00:00Z", "2026-09-26T08:00:00Z", "2026-05-21T20:00:00Z", "2027-01-10T04:00:00Z",
].sort(); // Horizons returns a time list in chronological order, so ask for it that way and the rows line up with this array

async function horizons(params: Record<string, string>): Promise<string[][]> {
  const q = new URLSearchParams({ format: "json", COMMAND: "'301'", OBJ_DATA: "'NO'", MAKE_EPHEM: "'YES'", EPHEM_TYPE: "'OBSERVER'", ANG_FORMAT: "'DEG'", CSV_FORMAT: "'YES'", APPARENT: "'AIRLESS'", TIME_TYPE: "'UT'", ...params });
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(`${API}?${q}`);
    const text = await res.text();
    try {
      const result = (JSON.parse(text) as { result: string }).result;
      const a = result.indexOf("$$SOE");
      const b = result.indexOf("$$EOE");
      if (a < 0 || b < 0) throw new Error(result.slice(0, 300));
      return result.slice(a + 6, b).trim().split("\n").map((l) => l.split(",").map((c) => c.trim()));
    } catch (e) {
      if (attempt === 3) throw e;
      await sleep(5000);
    }
  }
  throw new Error("unreachable");
}

const tlist = times.map((t) => jd(t).toFixed(6)).join(" ");
const rows: unknown[] = [];
for (const o of observers) {
  const r = await horizons({ CENTER: "'coord@399'", COORD_TYPE: "'GEODETIC'", SITE_COORD: `'${o.lon},${o.lat},0.0'`, TLIST: `'${tlist}'`, QUANTITIES: "'2,4,17,20'" });
  if (r.length !== times.length) throw new Error(`${o.name}: expected ${times.length} rows, got ${r.length}`);
  r.forEach((c, i) => rows.push({ place: o.name, lat: o.lat, lon: o.lon, utc: times[i], raDeg: Number(c[3]), decDeg: Number(c[4]), azDeg: Number(c[5]), altDeg: Number(c[6]), npAngDeg: Number(c[7]), distanceKm: Number(c[9]) * KM_PER_AU }));
  console.log(`${o.name}: ${r.length} rows`);
  await sleep(1500);
}
const geo = await horizons({ CENTER: "'500@399'", TLIST: `'${tlist}'`, QUANTITIES: "'2,10,20'" });
const geocentric = geo.map((c, i) => ({ utc: times[i], raDeg: Number(c[3]), decDeg: Number(c[4]), illuminatedPercent: Number(c[5]), distanceKm: Number(c[6]) * KM_PER_AU }));

const now = new Date();
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
writeFileSync(
  new URL("../src/core/fixtures/moon-horizons.json", import.meta.url),
  JSON.stringify(
    {
      source: "JPL Horizons System, https://ssd.jpl.nasa.gov/api/horizons.api (target body Moon 301, ephemeris DE441)",
      fetchedOn: today,
      generator: "scripts/make-moon-reference.ts",
      request: {
        topocentric: { COMMAND: "301", EPHEM_TYPE: "OBSERVER", CENTER: "coord@399", COORD_TYPE: "GEODETIC", SITE_COORD: "'E-longitude,latitude,0.0 km altitude'", QUANTITIES: "2 (apparent RA/Dec), 4 (apparent azimuth/elevation), 17 (NP.ang, NP.dist), 20 (range)", APPARENT: "AIRLESS", TIME_TYPE: "UT", TLIST: "JD list, UT" },
        geocentric: { CENTER: "500@399", QUANTITIES: "2, 10 (illuminated percent), 20" },
      },
      units: "degrees; distance km (Horizons gives AU, converted with 149597870.7 km/AU); npAngDeg = position angle of the Moon's north pole east of celestial north",
      rows,
      geocentric,
    },
    null,
    0,
  ) + "\n",
);
console.log(`wrote ${rows.length} topocentric rows and ${geocentric.length} geocentric rows`);
