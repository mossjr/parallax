import { feature } from "topojson-client";
import type { Topology } from "topojson-specification";
import land50 from "world-atlas/land-50m.json";

// Draws the world into an equirectangular canvas (u = lon, v = lat). Both models sample the SAME texture, because each model
// only changes where a vertex sits, not which lat/lon it carries. Source: Natural Earth (public domain) via the world-atlas package.

export interface EarthPalette {
  ocean: string;
  oceanDeep: string;
  land: string;
  landEdge: string;
  graticule: string;
  graticuleStrong: string;
}

export const DEFAULT_PALETTE: EarthPalette = {
  ocean: "#17283f",
  oceanDeep: "#0d1828",
  land: "#c9bfa6",
  landEdge: "#e8e0cc",
  graticule: "rgba(255,255,255,0.10)",
  graticuleStrong: "rgba(255,255,255,0.22)",
};

type Ring = number[][];

function drawRing(ctx: CanvasRenderingContext2D, ring: Ring, w: number, h: number): void {
  ring.forEach(([lon, lat], i) => {
    const x = ((lon! + 180) / 360) * w;
    const y = ((90 - lat!) / 180) * h;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
}

export function drawEarth(canvas: HTMLCanvasElement, palette: EarthPalette = DEFAULT_PALETTE): void {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext("2d")!;

  const sea = ctx.createLinearGradient(0, 0, 0, h);
  sea.addColorStop(0, palette.ocean);
  sea.addColorStop(0.5, palette.oceanDeep);
  sea.addColorStop(1, palette.ocean);
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, w, h);

  const topo = land50 as unknown as Topology;
  const fc = feature(topo, topo.objects["land"] as never) as unknown as { features?: Array<{ geometry: { type: string; coordinates: unknown } }>; geometry?: { type: string; coordinates: unknown } };
  const geoms = fc.features ? fc.features.map((f) => f.geometry) : fc.geometry ? [fc.geometry] : [];

  ctx.beginPath();
  for (const g of geoms) {
    if (g.type === "Polygon") for (const ring of g.coordinates as Ring[]) drawRing(ctx, ring, w, h);
    else if (g.type === "MultiPolygon") for (const poly of g.coordinates as Ring[][]) for (const ring of poly) drawRing(ctx, ring, w, h);
  }
  ctx.fillStyle = palette.land;
  ctx.fill("evenodd");
  ctx.lineWidth = Math.max(1, w / 3000);
  ctx.strokeStyle = palette.landEdge;
  ctx.stroke();

  // Graticule every 15 degrees, with the equator and prime meridian a little stronger, so people can read position on both models.
  ctx.lineWidth = Math.max(1, w / 2800);
  for (let lon = -180; lon <= 180; lon += 15) {
    ctx.strokeStyle = lon === 0 ? palette.graticuleStrong : palette.graticule;
    const x = ((lon + 180) / 360) * w;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let lat = -75; lat <= 75; lat += 15) {
    ctx.strokeStyle = lat === 0 ? palette.graticuleStrong : palette.graticule;
    const y = ((90 - lat) / 180) * h;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
}
