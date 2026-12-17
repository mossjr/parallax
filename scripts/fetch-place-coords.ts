// Reads the primary coordinates and the canonical page URL for a list of Wikipedia articles, so the quick-pick list is built from a source
// and not from memory.   node --dns-result-order=ipv4first --network-family-autoselection-attempt-timeout=500 scripts/fetch-place-coords.ts
const UA = "ParallaxPlaces/0.1 (personal project; github.com/mossjr/parallax)";
const titles = [
  "Alert, Nunavut",
  "Amundsen–Scott South Pole Station",
  "Quito",
  "Calgary",
  "Hervey Bay",
  "London",
  "Paranal Observatory",
  "Mauna Kea Observatories",
  "Siding Spring Observatory",
  "Roque de los Muchachos Observatory",
  "North Pole",
  "South Pole",
];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
for (const t of titles) {
  const q = new URLSearchParams({ action: "query", titles: t, prop: "coordinates|info", coprimary: "primary", inprop: "url", redirects: "1", format: "json", formatversion: "2" });
  let text = "";
  for (let i = 0; i < 5; i++) {
    const res = await fetch(`https://en.wikipedia.org/w/api.php?${q}`, { headers: { "user-agent": UA } });
    text = await res.text();
    if (text.startsWith("{")) break;
    await sleep(10_000);
  }
  const p = JSON.parse(text).query.pages[0];
  const c = p.coordinates?.[0];
  console.log(`${t} | ${p.title} | ${c ? `${c.lat}, ${c.lon}${c.globe && c.globe !== "earth" ? " (" + c.globe + ")" : ""}` : "NO COORDINATES"} | ${p.fullurl}`);
  await sleep(1500);
}
