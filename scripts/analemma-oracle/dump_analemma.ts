// QA oracle driver: runs src/core/analemma.ts analemmaPoints on a set of observers and prints JSON. No logic of the oracle lives here.
// usage (from the repo root, copied into scripts/analemma-oracle/): npx tsx scripts/analemma-oracle/dump_analemma.ts > out.json
import { analemmaPoints, analemmaKeyDates, analemmaSummary, eotSentence, standardOffsetHours } from "../../src/core/analemma";

const cases = [
  { name: "Hervey Bay 14:30 UTC+10", lat: -25.2876, lon: 152.7694, off: 10, year: 2026, step: 4, clock: 14.5 },
  { name: "Hervey Bay 12:00 UTC+10", lat: -25.2876, lon: 152.7694, off: 10, year: 2026, step: 4, clock: 12 },
  { name: "London 12:00 UTC+0", lat: 51.5072, lon: -0.1275, off: 0, year: 2026, step: 4, clock: 12 },
  { name: "London 17:00 UTC+0", lat: 51.5072, lon: -0.1275, off: 0, year: 2026, step: 4, clock: 17 },
  { name: "Equator 12:00 UTC+0", lat: 0, lon: 0, off: 0, year: 2026, step: 4, clock: 12 },
  { name: "Tromso 12:00 UTC+1", lat: 69.65, lon: 18.96, off: 1, year: 2026, step: 4, clock: 12 },
  { name: "Sydney 09:00 UTC+10", lat: -33.8688, lon: 151.2093, off: 10, year: 2026, step: 4, clock: 9 },
  { name: "Quito 06:30 UTC-5", lat: -0.18, lon: -78.47, off: -5, year: 2026, step: 4, clock: 6.5 },
  { name: "Auckland 12:00 UTC+12", lat: -36.85, lon: 174.76, off: 12, year: 2026, step: 4, clock: 12 },
  { name: "Hervey Bay 12:00 step 1 2028", lat: -25.2876, lon: 152.7694, off: 10, year: 2028, step: 1, clock: 12 },
];
const out: any = { cases: [], key: [], std: {} };
for (const c of cases) {
  const pts = analemmaPoints(c.lat, c.lon, c.off, c.year, c.step, c.clock);
  out.cases.push({ ...c, pts: pts.map((p) => ({ doy: p.doy, alt: p.altDeg, az: p.azDeg, dec: p.declDeg, eot: p.eotMin })), summary: analemmaSummary(pts) });
}
out.key = analemmaKeyDates(2026, 10, 14.5).map((k) => ({ doy: k.doy, name: k.name, kind: k.kind, month: k.month }));
out.std = { sydney: standardOffsetHours("Australia/Sydney", 2026), brisbane: standardOffsetHours("Australia/Brisbane", 2026), london: standardOffsetHours("Europe/London", 2026), nyc: standardOffsetHours("America/New_York", 2026), kolkata: standardOffsetHours("Asia/Kolkata", 2026), chatham: standardOffsetHours("Pacific/Chatham", 2026), dublin: standardOffsetHours("Europe/Dublin", 2026) };
out.sentences = [16.46, -14.18, 2.1, 0.3, -0.4, 0.5, 1.45].map((x) => [x, eotSentence(x)]);
process.stdout.write(JSON.stringify(out));
