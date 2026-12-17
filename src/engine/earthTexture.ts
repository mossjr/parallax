import { feature } from "topojson-client";
import type { Topology } from "topojson-specification";

// Draws the world into an equirectangular canvas (u = longitude, v = latitude). Both models sample the SAME texture because each model
// only changes where a vertex sits, not which lat/lon it carries. Source: Natural Earth (public domain) via the world-atlas package.
// A coarse 1:110m copy draws first, so the title screen is never blank; the finer 1:50m copy is a separate chunk that swaps in later.

export interface EarthPalette {
  ocean: string;
  oceanDeep: string;
  land: string;
  landEdge: string;
  graticule: string;
  graticuleStrong: string;
}

export const DEFAULT_PALETTE: EarthPalette = {
  ocean: "#13264a",
  oceanDeep: "#0b1930",
  land: "#47576f",
  landEdge: "#7d8ea8",
  graticule: "rgba(190,210,240,0.07)",
  graticuleStrong: "rgba(190,210,240,0.16)",
};

type Ring = number[][];
type Geom = { type: string; coordinates: unknown };

/**
 * Natural Earth cuts land at the antimeridian, but a single ring can still hop from lon +180 to -180 (Eurasia through Chukotka, Antarctica,
 * Fiji). Drawn as it is, that hop is a straight line across the whole map and, with even-odd fill, swaps land and ocean in a band. So each ring
 * is made continuous (longitudes unwrapped past +-180) and then drawn once for each 360 degree copy that lands on the map. A ring that goes right
 * round a pole (Antarctica) is closed down to the pole, which is where its inside lies.
 */
export function unwrapRing(ring: Ring): Ring | null {
  if (ring.length < 4) return null;
  const out: Ring = [];
  let shift = 0;
  let prev = ring[0]![0]!;
  let minLat = 90;
  let maxLat = -90;
  for (let i = 0; i < ring.length; i++) {
    const [lon, lat] = ring[i]!;
    if (i > 0) {
      const d = lon! + shift - prev;
      if (d > 180) shift -= 360;
      else if (d < -180) shift += 360;
    }
    const x = lon! + shift;
    prev = x;
    out.push([x, lat!]);
    minLat = Math.min(minLat, lat!);
    maxLat = Math.max(maxLat, lat!);
  }
  if (maxLat - minLat < 0.01) return null; // a sliver along the pole line: nothing to fill
  const first = out[0]!;
  const last = out[out.length - 1]!;
  const span = last[0]! - first[0]!;
  if (Math.abs(span) > 180) {
    // the ring circles a pole: finish it along the pole itself instead of straight back across the map
    const poleLat = (minLat + maxLat) / 2 < 0 ? -90 : 90;
    out.push([last[0]!, poleLat], [first[0]!, poleLat]);
  }
  return out;
}

function drawRing(ctx: CanvasRenderingContext2D, ring: Ring, w: number, h: number): void {
  const pts = unwrapRing(ring);
  if (!pts) return;
  let lo = Infinity;
  let hi = -Infinity;
  for (const p of pts) {
    lo = Math.min(lo, p[0]!);
    hi = Math.max(hi, p[0]!);
  }
  for (const off of [-360, 0, 360]) {
    if (hi + off < -180 || lo + off > 180) continue; // this copy is off the map
    pts.forEach(([lon, lat], i) => {
      const x = ((lon! + off + 180) / 360) * w;
      const y = ((90 - lat!) / 180) * h;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
  }
}

export function landGeometries(topo: Topology): Geom[] {
  const fc = feature(topo, topo.objects["land"] as never) as unknown as { features?: Array<{ geometry: Geom }>; geometry?: Geom };
  return fc.features ? fc.features.map((f) => f.geometry) : fc.geometry ? [fc.geometry] : [];
}

export function drawEarth(canvas: HTMLCanvasElement, land: Geom[], palette: EarthPalette = DEFAULT_PALETTE): void {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext("2d")!;

  const sea = ctx.createLinearGradient(0, 0, 0, h);
  sea.addColorStop(0, palette.ocean);
  sea.addColorStop(0.5, palette.oceanDeep);
  sea.addColorStop(1, palette.ocean);
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, w, h);

  ctx.beginPath();
  for (const g of land) {
    if (g.type === "Polygon") for (const ring of g.coordinates as Ring[]) drawRing(ctx, ring, w, h);
    else if (g.type === "MultiPolygon") for (const poly of g.coordinates as Ring[][]) for (const ring of poly) drawRing(ctx, ring, w, h);
  }
  ctx.fillStyle = palette.land;
  ctx.fill("evenodd");
  ctx.lineWidth = Math.max(1, w / 3000);
  ctx.strokeStyle = palette.landEdge;
  ctx.stroke();

  // Graticule every 15 degrees, the equator and prime meridian a little stronger, so position can be read on both models.
  drawGraticule(ctx, w, h, palette.graticule, palette.graticuleStrong);
}

/** Lines of latitude and longitude every 15 degrees; the equator and the prime meridian are drawn in the second colour. */
export function drawGraticule(ctx: CanvasRenderingContext2D, w: number, h: number, soft: string, strong: string): void {
  ctx.lineWidth = Math.max(1, w / 2800);
  for (let lon = -180; lon <= 180; lon += 15) {
    ctx.strokeStyle = lon === 0 ? strong : soft;
    const x = ((lon + 180) / 360) * w;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let lat = -75; lat <= 75; lat += 15) {
    ctx.strokeStyle = lat === 0 ? strong : soft;
    const y = ((90 - lat) / 180) * h;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
}

/** Loads the coarse land first and the fine land second; each is its own chunk. */
export async function loadLand(fine: boolean): Promise<Geom[]> {
  const mod = fine ? await import("world-atlas/land-50m.json") : await import("world-atlas/land-110m.json");
  return landGeometries(mod.default as unknown as Topology);
}
