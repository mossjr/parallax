// Builds public/data/stars.json from the Yale Bright Star Catalogue, 5th revised edition (Hoffleit & Warren, 1991), CDS catalogue V/50.
//   curl -L -o bsc5.dat.gz http://tdc-www.harvard.edu/catalogs/bsc5.dat.gz && gunzip bsc5.dat.gz
//   node scripts/build-stars.ts /path/to/bsc5.dat
// SOURCE: the Harvard-Smithsonian TDC copy of the ADC/CDS distribution (same 9,110-record file and byte layout as V/50). CDS itself
// (cdsarc / vizier.cds.unistra.fr) was unreachable from the build machine on 2026-12-17, so the primary source was not used directly.
// LICENCE: freely distributed by NASA's Astronomical Data Center and CDS. We have NOT found an explicit "public domain" statement
// (ARCHITECTURE.md D5), so the app credits Hoffleit & Warren (1991) and says "freely distributed", not "public domain".
// Positions are J2000. Only the columns below are kept (about 150 KB, 55 KB gzipped).
// Proper names are NOT in the catalogue: they come from the curated table below, and every entry is checked against the
// catalogue's own Bayer/Flamsteed designation so a wrong HR number fails the build instead of mislabelling a star.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const MAX_MAG = 6.0;
const path = process.argv[2];
if (!path) throw new Error("usage: node scripts/build-stars.ts <bsc5.dat>");

// HR number -> [proper name, expected Bayer designation as written in the catalogue's Name column]
const NAMES: Record<number, [string, string]> = {
  15: ["Alpheratz", "Alp And"], 168: ["Schedar", "Alp Cas"], 21: ["Caph", "Bet Cas"], 337: ["Mirach", "Bet And"],
  424: ["Polaris", "Alp UMi"], 472: ["Achernar", "Alp Eri"], 617: ["Hamal", "Alp Ari"], 936: ["Algol", "Bet Per"],
  1017: ["Mirfak", "Alp Per"], 1457: ["Aldebaran", "Alp Tau"], 1708: ["Capella", "Alp Aur"], 1713: ["Rigel", "Bet Ori"],
  1790: ["Bellatrix", "Gam Ori"], 1791: ["Elnath", "Bet Tau"], 1852: ["Mintaka", "Del Ori"], 1903: ["Alnilam", "Eps Ori"],
  1948: ["Alnitak", "Zet Ori"], 2004: ["Saiph", "Kap Ori"], 2061: ["Betelgeuse", "Alp Ori"], 2088: ["Menkalinan", "Bet Aur"],
  2326: ["Canopus", "Alp Car"], 2421: ["Alhena", "Gam Gem"], 2491: ["Sirius", "Alp CMa"], 2618: ["Adhara", "Eps CMa"],
  2693: ["Wezen", "Del CMa"], 2891: ["Castor", "Alp Gem"], 2943: ["Procyon", "Alp CMi"], 2990: ["Pollux", "Bet Gem"],
  3307: ["Avior", "Eps Car"], 3685: ["Miaplacidus", "Bet Car"], 3748: ["Alphard", "Alp Hya"], 3982: ["Regulus", "Alp Leo"],
  4301: ["Dubhe", "Alp UMa"], 4295: ["Merak", "Bet UMa"], 4534: ["Denebola", "Bet Leo"], 4554: ["Phecda", "Gam UMa"],
  4656: ["Imai", "Del Cru"], 4660: ["Megrez", "Del UMa"], 4730: ["Acrux", "Alp1Cru"], 4763: ["Gacrux", "Gam Cru"],
  4853: ["Mimosa", "Bet Cru"], 4905: ["Alioth", "Eps UMa"], 5054: ["Mizar", "Zet UMa"], 5056: ["Spica", "Alp Vir"],
  5191: ["Alkaid", "Eta UMa"], 5267: ["Hadar", "Bet Cen"], 5340: ["Arcturus", "Alp Boo"], 5459: ["Rigil Kentaurus", "Alp1Cen"],
  5460: ["Toliman", "Alp2Cen"], 5563: ["Kochab", "Bet UMi"], 6134: ["Antares", "Alp Sco"], 6217: ["Atria", "Alp TrA"],
  6527: ["Shaula", "Lam Sco"], 6553: ["Sargas", "The Sco"], 6556: ["Rasalhague", "Alp Oph"], 6705: ["Eltanin", "Gam Dra"],
  6879: ["Kaus Australis", "Eps Sgr"], 7001: ["Vega", "Alp Lyr"], 7228: ["Sigma Octantis", "Sig Oct"], 7557: ["Altair", "Alp Aql"],
  7790: ["Peacock", "Alp Pav"], 7924: ["Deneb", "Alp Cyg"], 8425: ["Alnair", "Alp Gru"], 8728: ["Fomalhaut", "Alp PsA"],
};

const lines = readFileSync(path, "latin1").split("\n").filter((l) => l.length >= 107);
type Row = { hr: number; ra: number; dec: number; mag: number; bv: number | null; bayer: string };
const rows: Row[] = [];
for (const l of lines) {
  const hr = Number(l.slice(0, 4));
  const magText = l.slice(102, 107).trim();
  const raH = l.slice(75, 77).trim();
  if (!hr || !magText || !raH) continue; // novae / non-stellar entries have no position or magnitude
  const mag = Number(magText);
  if (mag > MAX_MAG) continue;
  const ra = (Number(raH) + Number(l.slice(77, 79)) / 60 + Number(l.slice(79, 83)) / 3600) * 15;
  const sign = l[83] === "-" ? -1 : 1;
  const dec = sign * (Number(l.slice(84, 86)) + Number(l.slice(86, 88)) / 60 + Number(l.slice(88, 90)) / 3600);
  const bvText = l.slice(109, 114).trim();
  rows.push({ hr, ra, dec, mag, bv: bvText ? Number(bvText) : null, bayer: l.slice(4, 14).replace(/^\s*\d*\s*/, "").trim().replace(/\s+/g, " ") });
}
rows.sort((a, b) => a.mag - b.mag || a.hr - b.hr);

const byHr = new Map(rows.map((r) => [r.hr, r]));
const problems: string[] = [];
for (const [hrText, [name, bayer]] of Object.entries(NAMES)) {
  const r = byHr.get(Number(hrText));
  const norm = (s: string) => s.replace(/\s+/g, "");
  if (!r) problems.push(`HR ${hrText} ${name}: not in the subset`);
  else if (norm(r.bayer) !== norm(bayer)) problems.push(`HR ${hrText} ${name}: catalogue says "${r.bayer}", expected "${bayer}"`);
}
if (problems.length) throw new Error("name table mismatch:\n" + problems.join("\n"));

const r3 = (n: number) => Math.round(n * 1000) / 1000;
const out = {
  source: "Yale Bright Star Catalogue, 5th rev. ed. (Hoffleit & Warren 1991), via the NASA/CDS Astronomical Data Center. Freely distributed; credit Hoffleit & Warren (1991).",
  equinox: "J2000",
  maxMagnitude: MAX_MAG,
  count: rows.length,
  columns: "hr: Harvard Revised number; ra/dec: J2000 degrees; mag: visual magnitude; bv: B-V colour (null when the catalogue has none). Sorted brightest first.",
  hr: rows.map((r) => r.hr),
  ra: rows.map((r) => r3(r.ra)),
  dec: rows.map((r) => r3(r.dec)),
  mag: rows.map((r) => Math.round(r.mag * 100) / 100),
  bv: rows.map((r) => (r.bv === null ? null : Math.round(r.bv * 100) / 100)),
  names: Object.fromEntries(Object.entries(NAMES).map(([hr, [name]]) => [hr, name])),
};
mkdirSync(new URL("../src/core/data/", import.meta.url), { recursive: true });
writeFileSync(new URL("../public/data/stars.json", import.meta.url), JSON.stringify(out) + "\n");
console.log(`stars.json: ${rows.length} stars to V=${MAX_MAG}, ${Object.keys(NAMES).length} named, ${rows.filter((r) => r.bv === null).length} without B-V`);
