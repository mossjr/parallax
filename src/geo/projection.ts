// Earth-surface mappings for the two models. Pure maths, no three.js, so it is unit-tested with plain vitest.
//
// World axes (both models): +Y is up, the north pole of the globe is at +Y, longitude 0 faces +Z, east is +X at lon 0.
//   Globe: radius R. Point = R * (cos(lat) sin(lon), sin(lat), cos(lat) cos(lon)).
//   Flat disc: azimuthal equidistant projection centred on the NORTH pole, lying in the XZ plane (Y = 0).
//     distance from the centre = (90 - lat)/180 * discRadius, angle = longitude (same sign as the globe seen from above).
//     So the north pole is the centre, the equator is half way out, and the south pole is stretched into the whole rim ("Antarctica").
//   discRadius = PI * R, so the north pole to equator distance on the disc equals the arc length on the globe (the map is true to scale along meridians).
// The same lat/lon therefore maps to a vertex on each model, and the morph is a blend between the two positions.

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export const DEG = Math.PI / 180;

export function globePoint(latDeg: number, lonDeg: number, radius: number): Vec3 {
  const la = latDeg * DEG;
  const lo = lonDeg * DEG;
  return { x: radius * Math.cos(la) * Math.sin(lo), y: radius * Math.sin(la), z: radius * Math.cos(la) * Math.cos(lo) };
}

/** Disc radius that makes the north-pole-to-equator distance equal the globe's arc length. */
export const discRadiusFor = (globeRadius: number): number => Math.PI * globeRadius;

export function discPoint(latDeg: number, lonDeg: number, globeRadius: number): Vec3 {
  const r = ((90 - latDeg) / 180) * discRadiusFor(globeRadius);
  const lo = lonDeg * DEG;
  return { x: r * Math.sin(lo), y: 0, z: r * Math.cos(lo) };
}

/** Inverse of globePoint. Longitude is in (-180, 180]. */
export function globeToLatLon(p: Vec3): { lat: number; lon: number } {
  const r = Math.hypot(p.x, p.y, p.z) || 1;
  const lat = Math.asin(Math.max(-1, Math.min(1, p.y / r))) / DEG;
  const lon = Math.atan2(p.x, p.z) / DEG;
  return { lat, lon };
}

/** Inverse of discPoint. Points beyond the rim clamp to the south pole ring (lat -90). */
export function discToLatLon(p: Vec3, globeRadius: number): { lat: number; lon: number } {
  const r = Math.hypot(p.x, p.z);
  const lat = 90 - (r / discRadiusFor(globeRadius)) * 180;
  const lon = r < 1e-9 ? 0 : Math.atan2(p.x, p.z) / DEG;
  return { lat: Math.max(-90, lat), lon };
}

export function mixVec(a: Vec3, b: Vec3, t: number): Vec3 {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
}

/** Local east / north / up unit vectors at a place, in world space, for each model. The observer's compass is built from these. */
export interface Frame {
  position: Vec3;
  east: Vec3;
  north: Vec3;
  up: Vec3;
}

export function globeFrame(latDeg: number, lonDeg: number, radius: number): Frame {
  const la = latDeg * DEG;
  const lo = lonDeg * DEG;
  const position = globePoint(latDeg, lonDeg, radius);
  const up = { x: Math.cos(la) * Math.sin(lo), y: Math.sin(la), z: Math.cos(la) * Math.cos(lo) };
  const east = { x: Math.cos(lo), y: 0, z: -Math.sin(lo) };
  // north = up rotated toward +Y along the meridian
  const north = { x: -Math.sin(la) * Math.sin(lo), y: Math.cos(la), z: -Math.sin(la) * Math.cos(lo) };
  return { position, east, north, up };
}

/** On the disc "north" is toward the centre (the north pole), "east" is the direction of increasing longitude, up is +Y. */
export function discFrame(latDeg: number, lonDeg: number, radius: number): Frame {
  const lo = lonDeg * DEG;
  const position = discPoint(latDeg, lonDeg, radius);
  return {
    position,
    east: { x: Math.cos(lo), y: 0, z: -Math.sin(lo) },
    north: { x: -Math.sin(lo), y: 0, z: -Math.cos(lo) },
    up: { x: 0, y: 1, z: 0 },
  };
}

/** Great-circle distance in km between two places (spherical earth, mean radius 6371 km). Used for the fly-to duration and the readouts. */
export function greatCircleKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const p1 = lat1 * DEG;
  const p2 = lat2 * DEG;
  const dp = p2 - p1;
  const dl = (lon2 - lon1) * DEG;
  const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function normaliseLon(lon: number): number {
  let l = ((((lon + 180) % 360) + 360) % 360) - 180;
  if (l === -180) l = 180;
  return l;
}
