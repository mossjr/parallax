// Over the horizon: the eye-frame maths for one panel, in doubles (ARCHITECTURE 6.6.3). Pure: no three.js, no DOM, so it is unit tested.
//
// The eye frame: origin at the eye, +y up, +z toward the target, +x right, metres. Nothing here is ever Earth-centred, so no number reaches
// the GPU larger than about 250 km, and the 6,371 km radius never meets a float32.
import { eyeFrameBase, horizonSightDistanceKm, type HorizonView } from "../../core/horizon";

export type PanelModel = "globe" | "flat";

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

export interface PanelFrame {
  model: PanelModel;
  /** Where the target's waterline base is, in the eye frame (metres, doubles). On the globe it is below eye level by the curvature drop as well. */
  foot: [number, number, number];
  /** The target's local "up" in the eye frame: (0, cos b, sin b). On the globe it leans away from the observer by b = d / R'. */
  up: [number, number, number];
  /** b, radians; the rotation of the target about +x. 0 on the flat model. */
  leanRad: number;
  /** Horizon dip, radians; 0 on the flat model. */
  dipRad: number;
  sinDip: number;
  tanDip: number;
  /** z of the horizon point in the eye frame, metres. Infinity on the flat model (nothing is ever beyond it, so nothing is clipped). */
  horizonZ: number;
  /** Metres of the target's base that stand under the water (half the wave height, the waterline rises by that much). Same on both models' picture of the sea; only the globe's geometry differs. */
  submergeM: number;
  /** Height of the target above its base, metres. */
  heightM: number;
  /** Eye height above the (wave-raised) water, metres. */
  eyeM: number;
}

export function panelFrame(view: HorizonView, model: PanelModel): PanelFrame {
  const q = view.params;
  const w2 = q.waveHeightM / 2;
  const dM = q.distanceKm * 1000;
  if (model === "flat") {
    // straight light over a plane: waves raise nothing that matters here (a uniformly raised plane hides nothing); the sea level is the mean level
    return {
      model,
      foot: [0, -q.eyeHeightM, dM],
      up: [0, 1, 0],
      leanRad: 0,
      dipRad: 0,
      sinDip: 0,
      tanDip: 0,
      horizonZ: Infinity,
      submergeM: 0,
      heightM: q.targetHeightM,
      eyeM: q.eyeHeightM,
    };
  }
  const he = Math.max(0, q.eyeHeightM - w2);
  const base = eyeFrameBase(he, dM, q.k, q.radiusKm * 1000);
  const dip = view.globe.horizonDipDeg * DEG;
  const tangentM = horizonSightDistanceKm(q) * 1000; // length of the tangent sight line to the horizon
  return {
    model,
    foot: base.foot,
    up: base.up,
    leanRad: base.betaRad,
    dipRad: dip,
    sinDip: Math.sin(dip),
    tanDip: Math.tan(dip),
    horizonZ: tangentM * Math.cos(dip),
    submergeM: w2,
    heightM: q.targetHeightM,
    eyeM: he,
  };
}

/**
 * The height, measured up the target from its mean-water base, below which the target is hidden by the horizon: the point where the target's
 * vertical line crosses the sight line y = -z tan(dip) in the eye frame (6.6.4). 0 when the target is in front of the horizon or on the flat model.
 * The CPU twin of the clip in the object's shader; the readouts use the core's number, and a test holds the two together.
 */
export function cutHeightM(f: PanelFrame): number {
  if (f.model === "flat") return 0;
  if (!(f.foot[2] > f.horizonZ)) return Math.min(f.heightM, f.submergeM); // in front of the horizon only the part under the (wave-raised) water is out of sight
  const num = f.foot[1] + f.foot[2] * f.tanDip;
  const den = f.up[1] + f.up[2] * f.tanDip;
  if (!(den > 0)) return f.heightM;
  const t = -num / den;
  // t is measured from the waterline (the wave-raised surface); the base is submergeM lower
  return Math.min(f.heightM, Math.max(0, t) + f.submergeM);
}

/** The pitch both panels aim at, degrees: the middle of the target seen along straight lines over a level plane. The same in both panels (6.6.4). */
export function aimPitchDeg(view: HorizonView): number {
  const q = view.params;
  const midM = q.targetHeightM / 2;
  const p = Math.atan2(midM - q.eyeHeightM, Math.max(1, q.distanceKm * 1000)) * RAD;
  return Math.max(-20, Math.min(80, p));
}

/** Elevation above eye level (degrees) of a point of the picture, to the pixel row offset from the centre of a panel of width wPx at horizontal field hFovDeg, aimed at pitchDeg. Positive up. */
export function rowOffsetPx(elevDeg: number, pitchDeg: number, hFovDeg: number, wPx: number): number {
  return (wPx / 2) * (Math.tan((elevDeg - pitchDeg) * DEG) / Math.tan((hFovDeg * DEG) / 2));
}

/** The vertical field of view (degrees) for a panel of the given aspect, from its horizontal one. */
export function vFovDeg(hFovDeg: number, aspect: number): number {
  return 2 * Math.atan(Math.tan((hFovDeg * DEG) / 2) / aspect) * RAD;
}

/** Largest hFov a panel's flat quad can show truthfully (rectilinear), degrees. The shared lens goes to 180; panels stop here. */
export const PANEL_MAX_HFOV_DEG = 120;
