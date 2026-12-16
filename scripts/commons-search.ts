// Searches Wikimedia Commons for files and prints what the file page says about licence and author, so candidates can be judged
// before anything is downloaded.   node --dns-result-order=ipv4first scripts/commons-search.ts "star trails polaris" [limit]
// Output is data, not a verdict: every record that ends up in the manifest is re-read from its file page (scripts/commons-fetch.ts).
const UA = "ParallaxPhotoSearch/0.1 (personal project; contact via github.com/mossjr/parallax)";
const query = process.argv[2];
const limit = Number(process.argv[3] ?? 15);
if (!query) throw new Error('usage: node scripts/commons-search.ts "query" [limit]');

const api = (params: Record<string, string>) => `https://commons.wikimedia.org/w/api.php?${new URLSearchParams({ format: "json", formatversion: "2", origin: "*", ...params })}`;
const get = async (url: string) => (await fetch(url, { headers: { "user-agent": UA } })).json() as Promise<any>;
const strip = (s: unknown) => String(s ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

const found = await get(api({ action: "query", list: "search", srsearch: `${query}`, srnamespace: "6", srlimit: String(limit) }));
const titles: string[] = (found.query?.search ?? []).map((r: { title: string }) => r.title);
if (!titles.length) {
  console.log("no results");
  process.exit(0);
}
const info = await get(api({ action: "query", titles: titles.join("|"), prop: "imageinfo", iiprop: "extmetadata|size|mime", iiextmetadatafilter: "LicenseShortName|Artist|Credit|ImageDescription|DateTimeOriginal|NonFree|Restrictions" }));
for (const p of info.query.pages as any[]) {
  const ii = p.imageinfo?.[0];
  if (!ii) continue;
  const m = ii.extmetadata ?? {};
  console.log(`${p.title}\n  ${ii.width}x${ii.height} ${ii.mime} | licence: ${strip(m.LicenseShortName?.value)} | by: ${strip(m.Artist?.value).slice(0, 60)} | taken: ${strip(m.DateTimeOriginal?.value).slice(0, 25)}${m.NonFree ? " | NONFREE" : ""}${m.Restrictions ? " | restrictions: " + strip(m.Restrictions.value) : ""}\n  ${strip(m.ImageDescription?.value).slice(0, 220)}`);
}
