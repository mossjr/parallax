// Lists the members of a Commons category (sub-categories and/or files).
//   node --dns-result-order=ipv4first scripts/commons-category.ts "Category:Star trails" [subcat|file] [limit]
const UA = "ParallaxPhotoSearch/0.1 (personal project; contact via github.com/mossjr/parallax)";
const cat = process.argv[2];
const type = process.argv[3] ?? "subcat";
const limit = process.argv[4] ?? "200";
if (!cat) throw new Error("usage: category name");
const url = `https://commons.wikimedia.org/w/api.php?${new URLSearchParams({ action: "query", list: "categorymembers", cmtitle: cat, cmtype: type, cmlimit: limit, format: "json", formatversion: "2", origin: "*" })}`;
const data = (await (await fetch(url, { headers: { "user-agent": UA } })).json()) as { query?: { categorymembers: { title: string }[] } };
for (const m of data.query?.categorymembers ?? []) console.log(m.title);
