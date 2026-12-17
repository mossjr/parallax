// Cross-checks the quick-pick coordinates against a second source (Open-Meteo geocoding = GeoNames) and asks Open-Meteo which IANA time zone
// each coordinate is in.   node --dns-result-order=ipv4first --network-family-autoselection-attempt-timeout=500 scripts/check-place-coords.ts
// Not part of CI (it needs the network); the committed data file is what the tests read.
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const rows: [string, number, number, string?][] = [
  ["North Pole", 90, 0],
  ["Alert, Nunavut", 82.5, -62.35, "Alert"],
  ["South Pole", -90, 0],
  ["Quito", -0.22, -78.5125, "Quito"],
  ["Calgary", 51.0475, -114.0625, "Calgary"],
  ["Hervey Bay (Open-Meteo)", -25.2876, 152.7694, "Hervey Bay"],
  ["London", 51.5072, -0.1275, "London"],
  ["Paranal", -24.6272, -70.4042],
  ["Maunakea", 19.8222, -155.4749],
  ["Siding Spring", -31.2733, 149.0644],
  ["Roque de los Muchachos", 28.7636, -17.8947],
];
for (const [name, lat, lon, search] of rows) {
  let extra = "";
  if (search) {
    const g = (await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(search)}&count=3&language=en&format=json`)).json()) as { results?: { name: string; latitude: number; longitude: number; country?: string; admin1?: string }[] };
    extra = (g.results ?? []).map((r) => `${r.name}/${r.admin1 ?? ""}/${r.country ?? ""} ${r.latitude.toFixed(4)},${r.longitude.toFixed(4)}`).join(" ; ");
    await sleep(800);
  }
  const w = (await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&timezone=auto&current=temperature_2m`)).json()) as { timezone?: string; timezone_abbreviation?: string; utc_offset_seconds?: number; error?: boolean; reason?: string };
  console.log(`${name}: tz=${w.timezone ?? w.reason} (${w.timezone_abbreviation}, offset ${w.utc_offset_seconds}s) | geonames: ${extra || "-"}`);
  await sleep(800);
}
export {};
