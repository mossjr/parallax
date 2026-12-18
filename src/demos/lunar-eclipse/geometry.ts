// Demo 6, outside view: the numbers behind the drawing, pure (no three.js) so they can be tested against core.
// Scene axes are Earth-fixed (Y north, lon 0 faces +z): a direction on the sky with right ascension ra and declination dec is globePoint(dec, ra - GMST).
// Units here are Earth radii (the scene's unit, 6,371.0088 km), the same unit as the Earth mesh.
import type { Vec3 } from "../../contracts/core";
import { EARTH_RADIUS_KM, MOON_RADIUS_KM, SUN_RADIUS_KM, type ShadowState } from "../../core/eclipse";
import { RAD, globePoint } from "../../core/geo";

/** The scene's Earth radius, km (the mean radius the Earth mesh is built to). */
export const SCENE_RE_KM = 6371.0088;
/** The diagram's Earth to Moon distance, in Earth radii (the real one is about 60). Widths are not shortened, only this length. */
export const DIAGRAM_AXIAL_RE = 8;
/** The cones are drawn this far past the Moon. */
export const PAST_MOON_RE = 3;

type V3 = readonly [number, number, number];

/** An equatorial-of-date vector (any length) to the Earth-fixed scene frame, same length. */
export function equatorialToScene(v: V3, gmstDeg: number): Vec3 {
  const r = Math.hypot(v[0], v[1], v[2]);
  if (r === 0) return [0, 0, 0];
  const ra = Math.atan2(v[1], v[0]) * RAD;
  const dec = Math.asin(v[2] / r) * RAD;
  const p = globePoint(dec, ra - gmstDeg);
  return [p[0] * r, p[1] * r, p[2] * r];
}

export interface OutsideGeometry {
  /** Unit vector from the Sun through the Earth, scene frame: the shadow's axis. The Sun is the other way. */
  axis: Vec3;
  sunDir: Vec3;
  /** Where the Moon is drawn, Earth radii. */
  moon: Vec3;
  moonRadius: number;
  /** Drawn axial distance of the Moon, Earth radii (8 in the diagram, the real one at true scale). */
  axialDrawn: number;
  axialTrue: number;
  /** The Moon's offset from the axis, Earth radii: the same in the diagram and at true scale. */
  offset: number;
  /** Umbra and penumbra radii at the Earth (the enlarged Earth's) and at the Moon, Earth radii. The cones are straight between and beyond. */
  umbraAtEarth: number;
  umbraAtMoon: number;
  penumbraAtEarth: number;
  penumbraAtMoon: number;
  /** Drawn length of the cones, Earth radii. */
  length: number;
  /** Where the umbra's tip would be along the axis, Earth radii, drawn (it is past `length` unless the cone is very short). */
  umbraTipDrawn: number;
}

const unit = (v: V3): Vec3 => {
  const r = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / r, v[1] / r, v[2] / r];
};

/**
 * Where everything goes. `e` is 0 for the diagram and 1 for true scale (and anything between while the animation runs): only the Moon's distance along the axis
 * changes, from 8 Earth radii to its real distance. The cones are straight lines between their sizes at the Earth and at the Moon, so at e = 1 they are the true cones.
 */
export function outsideGeometry(s: ShadowState, gmstDeg: number, e: number): OutsideGeometry {
  const axis = unit(equatorialToScene(s.axis, gmstDeg));
  const M = equatorialToScene(s.moonKm, gmstDeg);
  const aTrue = s.axialKm;
  const aDrawnKm = (1 - e) * DIAGRAM_AXIAL_RE * SCENE_RE_KM + e * aTrue;
  const perp: V3 = [M[0] - axis[0] * aTrue, M[1] - axis[1] * aTrue, M[2] - axis[2] * aTrue];
  const D = s.sunDistanceKm;
  const sinU = (SUN_RADIUS_KM - EARTH_RADIUS_KM) / D;
  const sinP = (SUN_RADIUS_KM + EARTH_RADIUS_KM) / D;
  const tanU = sinU / Math.sqrt(1 - sinU * sinU);
  const tanP = sinP / Math.sqrt(1 - sinP * sinP);
  const uEarthKm = s.umbraRadiusKm + aTrue * tanU;
  const pEarthKm = s.penumbraRadiusKm - aTrue * tanP;
  const re = SCENE_RE_KM;
  const lenKm = aDrawnKm + PAST_MOON_RE * re;
  // the cone radii are linear in the drawn axial distance between "at the Earth" and "at the Moon"
  const slopeU = (s.umbraRadiusKm - uEarthKm) / aDrawnKm;
  return {
    axis,
    sunDir: [-axis[0], -axis[1], -axis[2]],
    moon: [(axis[0] * aDrawnKm + perp[0]) / re, (axis[1] * aDrawnKm + perp[1]) / re, (axis[2] * aDrawnKm + perp[2]) / re],
    moonRadius: MOON_RADIUS_KM / re,
    axialDrawn: aDrawnKm / re,
    axialTrue: aTrue / re,
    offset: s.offsetKm / re,
    umbraAtEarth: uEarthKm / re,
    umbraAtMoon: s.umbraRadiusKm / re,
    penumbraAtEarth: pEarthKm / re,
    penumbraAtMoon: s.penumbraRadiusKm / re,
    length: lenKm / re,
    umbraTipDrawn: slopeU < 0 ? uEarthKm / -slopeU / re : Infinity,
  };
}

/** Cone radius at a drawn axial distance x (Earth radii): linear between the Earth and the Moon, and straight on beyond. */
export const coneRadius = (atEarth: number, atMoon: number, axialDrawn: number, x: number): number => atEarth + ((atMoon - atEarth) * x) / axialDrawn;
