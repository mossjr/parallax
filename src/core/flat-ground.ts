// The flat side's ground, per map (ARCHITECTURE 6.11.9, D68): where a ground point is on the chosen flat map, the observer's local axes there, and where a star sits above it.
// flat.ts and moon.ts ask this instead of assuming the monopole disc. For the monopole and the infinite plane every function here returns exactly what the disc maths
// returned before (disc-scale.discPointK, surfaceFrameK, the dome), so the goldens, the live numbers and Demo 3/6 do not move. Pure; no three, no DOM.
//
// The SUB-POINT RULE (the one construction every flat body uses on every map): a body that the globe puts overhead at (lat, lon) sits at the map point of (lat, lon), at its own
// height in km. The monopole states it for the Sun and the stars (flat.mono.*); for the plane and the rectangle it is our what-if (flat.plane.sentence, flat.pacman.teleport);
// for the bi-polar map it is stated for the STARS only (each star turns round the centre of its own declination's hemisphere); the sources give no rule for the Sun or Moon there.
//
// What this file does NOT decide is whether a module may show a number: that is flatSupport(model, body) (flat-model-support.ts). A caller shows the value only for
// stated and what-if cells (the source-scan test in tests/flat-ground.test.ts holds the demos to it).
import type { FlatParams, SurfaceFrame, Vec3 } from "../contracts/core";
import { domeHeightScene } from "./disc-scale";
import { flatModelOf, flatScale, type FlatModel } from "./flat-models";
import { DEG, EARTH_RADIUS_KM } from "./geo";

const R = EARTH_RADIUS_KM;

export interface FlatGround {
  readonly model: FlatModel;
  /** The scale of this map for these parameters (flatScale: the engine's eased value wins). */
  readonly s: number;
  /** A ground point on the plane (y = 0). The bi-polar map puts a southern point on the southern disc. */
  point(lat: number, lon: number): Vec3;
  /** The observer's origin and east / north / up on this map. */
  frame(lat: number, lon: number): SurfaceFrame;
  /** The horizontal unit direction of "north" at a ground point: toward the centre on the disc maps (the pole itself picks -Z), along the map's own north elsewhere. */
  northAt(lat: number, lon: number): Vec3;
  /** East-west offsets fold to the nearest copy on the rectangle (it repeats every 2 pi s); other maps return dx unchanged. */
  wrapDx(dx: number): number;
  /** A star at declination decDeg whose hour-angle longitude is lonDeg (RA - GMST), at the star surface's height there. */
  star(decDeg: number, lonDeg: number, params: FlatParams): Vec3;
  /** Where the star pivots are: the one centre (monopole, plane), the two centres (bi-polar), none (rectangle), each as a point above the ground at the apex height. */
  pivots(params: FlatParams): { pole: "north" | "south"; point: Vec3 }[];
  /** Which pivot an observer at (lat, lon) is under: its own hemisphere's on the bi-polar map, the only one elsewhere (null on the rectangle). */
  ownPivot(lat: number, params: FlatParams): { pole: "north" | "south"; point: Vec3 } | null;
}

const unit2 = (x: number, z: number): Vec3 => {
  const l = Math.hypot(x, z);
  return [x / l, 0, z / l];
};

export function flatGround(params: Pick<FlatParams, "model" | "matchLatDeg" | "discK" | "starApexHeightKm" | "starSurface">): FlatGround {
  const model = flatModelOf(params);
  const s = flatScale(params);
  const point = (lat: number, lon: number): Vec3 => {
    const q = model.toPlane(lat, lon, s);
    return [q.x, 0, q.z];
  };
  const isDisc = model.id === "monopole" || model.id === "plane";
  const width = 2 * Math.PI * s;
  const apex = params.starApexHeightKm / R;
  const rh = s * (Math.PI / 2);
  const pivots = (): { pole: "north" | "south"; point: Vec3 }[] =>
    model.id === "bipolar"
      ? [{ pole: "north", point: [-rh, apex, 0] }, { pole: "south", point: [rh, apex, 0] }]
      : model.id === "periodic"
        ? []
        : [{ pole: "north", point: [0, apex, 0] }];
  return {
    model,
    s,
    point,
    frame: (lat, lon) => model.frame(lat, lon, s),
    northAt: (lat, lon) => {
      if (isDisc) {
        const p = point(lat, lon);
        return Math.hypot(p[0], p[2]) < 1e-9 ? [0, 0, -1] : unit2(-p[0], -p[2]);
      }
      return model.frame(lat, lon, s).north as unknown as Vec3;
    },
    wrapDx: (dx) => (model.id === "periodic" ? dx - width * Math.round(dx / width) : dx),
    star: (decDeg, lonDeg, p) => {
      const l = lonDeg * DEG;
      if (isDisc) {
        const rho = s * (90 - decDeg) * DEG;
        return [rho * Math.sin(l), domeHeightScene(rho, p), rho * Math.cos(l)];
      }
      if (model.id === "bipolar") {
        // each hemisphere's stars turn round that hemisphere's own centre; the dome's shape is the monopole's, per centre (the height is ours, 'ours: height')
        if (decDeg >= 0) {
          const rho = s * (90 - decDeg) * DEG;
          return [-rh + rho * Math.sin(l), domeHeightScene(rho, p), rho * Math.cos(l)];
        }
        const rho = s * (90 + decDeg) * DEG;
        return [rh - rho * Math.sin(l), domeHeightScene(rho, p), rho * Math.cos(l)];
      }
      // the rectangle has no centre to build a dome on: a flat ceiling at the apex height (what-if), over the map point of (dec, lon)
      const q = model.toPlane(decDeg, lonDeg, s);
      return [q.x, apex, q.z];
    },
    pivots,
    ownPivot: (lat) => {
      const all = pivots();
      if (all.length === 0) return null;
      return all.length === 2 && lat < 0 ? all[1]! : all[0]!;
    },
  };
}
