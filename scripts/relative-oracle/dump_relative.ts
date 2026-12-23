// Dumps src/core/relative.ts values for check_relative.py (run from a tree that has src/core/relative.ts):
//   npx tsx scripts/relative-oracle/dump_relative.ts > out.json
// Not part of the app; imports the core only.
import * as R from "../../src/core/relative";

const ms = (y: number, mo: number, d: number, h = 0, mi = 0): number => Date.UTC(y, mo - 1, d, h, mi);
const out: Record<string, unknown> = {};

out.obliquity = { j2000Mean: R.obliquityMeanDeg(ms(2000, 1, 1, 12)), now: R.obliquityMeanDeg(ms(2026, 12, 23)), nowTrue: R.obliquityDeg(ms(2026, 12, 23)) };

out.sun = [];
for (let d = 0; d < 365; d += 10) {
  const t = ms(2026, 1, 1, 12) + d * 86400000, s = R.sunState(t);
  (out.sun as unknown[]).push({ t, dec: s.declinationDeg, R: s.distanceAu, lon: s.sunLonDeg, ra: s.raDeg });
}
out.seasons = {};
for (const y of [2024, 2025, 2026, 2027, 2028]) (out.seasons as Record<string, unknown>)[y] = R.seasonInstants(y).map((s) => ({ name: s.name, t: s.epochMs }));
out.apsides = {};
for (const y of [2024, 2025, 2026, 2027]) { const a = R.apsides(y); (out.apsides as Record<string, unknown>)[y] = { peri: a.perihelionMs, aph: a.aphelionMs, periAu: R.sunState(a.perihelionMs).distanceAu, aphAu: R.sunState(a.aphelionMs).distanceAu }; }

out.moonEq = [];
for (let y = 2000; y < 2040; y++) {
  const t = ms(y, 1, 1), a = R.moonEquatorAngleDeg(t), m = R.moonState(t);
  (out.moonEq as unknown[]).push({ t, closed: a.closedFormDeg, vector: a.vectorDeg, trueDeg: a.trueDeg, node: m.nodeDeg, eps: R.obliquityDeg(t) });
}
const now = ms(2026, 12, 23);
out.nodeCycle = R.nodeCycle(now);
out.moonNow = R.moonState(now);

const places: [string, number, number][] = [["Hervey Bay", -25.29, 152.84], ["London", 51.5, -0.13], ["Quito", -0.22, -78.51], ["Tromso", 69.65, 18.96], ["Kolkata", 22.57, 88.36], ["80N", 80, 10], ["80S", -80, 10], ["Cancer", 23.44, 30], ["Capricorn", -23.44, 30], ["Equator", 0, 0]];
const dates: [number, number, number][] = [[2026, 3, 20], [2026, 6, 21], [2026, 9, 23], [2026, 12, 21], [2026, 1, 15], [2026, 5, 3], [2026, 11, 8]];
out.noon = [];
for (const [name, lat, lon] of places) for (const [y, m, d] of dates) {
  const t = ms(y, m, d, 12) - (lon / 15) * 3600000, n = R.noonAltitudeAt({ lat, lon }, t);
  (out.noon as unknown[]).push({ name, lat, lon, y, m, d, t, alt: n.altDeg, formula: n.formulaDeg, dec: n.declinationAtNoonDeg, bearing: n.bearing, below: n.belowHorizon, noonT: n.epochMs });
}

const instants = [ms(2026, 1, 1), ms(2026, 3, 20, 14, 46), ms(2026, 6, 21, 8, 25), ms(2026, 9, 23), ms(2026, 12, 21, 21), ms(2026, 1, 3, 18), ms(2025, 1, 29, 6), ms(2026, 2, 17, 12), ms(2026, 3, 3, 11, 38), ms(2026, 8, 28, 4, 13), ms(2026, 12, 23, 5), ms(2026, 7, 5, 9)];
out.frames = [];
for (const t of instants) {
  const row: Record<string, unknown> = { t };
  for (const f of ["sun", "stars", "earth", "you", "moon"] as const) { const s = R.sceneAt(t, { lat: -25.29, lon: 152.84 }, f); row[f] = { sun: s.sun, earth: s.earth, moon: s.moon, axis: s.earthAxis, mAxis: s.moonAxis, mNormal: s.moonOrbitNormal, ecN: s.eclipticNorth }; }
  (out.frames as unknown[]).push(row);
}
out.angles = R.angles(now, { lat: -25.29, lon: 152.84 }).map((a) => ({ id: a.id, degrees: a.degrees, at: a.at }));
out.anglesAt = [ms(2025, 1, 29, 6), ms(2034, 5, 21, 11), ms(2026, 6, 21), ms(2026, 12, 21)].map((t) => ({ t, arcs: R.angles(t).map((a) => ({ id: a.id, degrees: a.degrees })) }));
out.libration = [];
for (let d = 0; d < 28; d += 0.5) { const t = ms(2026, 12, 1) + d * 86400000, l = R.earthInMoonSky(t); (out.libration as unknown[]).push({ t, lon: l.lonDeg, lat: l.latDeg }); }
out.trueScale = R.TRUE_SCALE;
out.constants = { au: R.AU_KM, sunEarthRadii: R.SUN_EARTH_RADII, nodePeriod: R.NODE_PERIOD_YEARS, ecc: R.ECCENTRICITY, incl: R.MOON_INCLINATION_DEG, axis: R.MOON_AXIS_TILT_DEG, axisToOrbit: R.MOON_AXIS_TO_ORBIT_DEG };
out.eclipse = R.eclipseMargin(ms(2026, 2, 20));
out.syz = R.syzygies(ms(2026, 1, 1), ms(2026, 12, 31)).map((s) => ({ kind: s.kind, t: (s as unknown as { epochMs: number }).epochMs, ...s }));
console.log(JSON.stringify(out));
