// Demo 6, selenelion (ARCHITECTURE 6.8.6): a place and moment where, during the umbral phase, the Sun's and the eclipsed Moon's upper limbs are both above the horizon, because
// refraction lifts both by about 34 arc-minutes at the horizon, and the Sun is nearly opposite the Moon. Pure TS.
//
// The rule (all geometric altitudes from this repo's own series, refraction by astro.refractionDeg, a sea-level horizon with no dip, no weather):
//   apparent altitude of a limb's top = geometric altitude of the centre + refraction at that altitude + the semi-diameter.
//   The Moon's geometric altitude is topocentric (its parallax, about 57', is applied); the Sun's parallax (9") is ignored.
//   The moment counts when the Moon is partly or wholly in the umbra (U1 to U4) and both limbs' tops are at or above 0.
// `selenelionAt` gives every number the explanation panel shows. The best places per eclipse are stored in selenelion-presets.ts (found by scripts/make-selenelion.ts) so nothing is
// scanned at run time; selenelion.test.ts recomputes each with `selenelionAt` and checks it still holds.
import type { LatLon } from "../contracts/core";
import { horizontalFrom, refractionDeg, sunFull } from "./astro";
import { shadowAt } from "./eclipse";
import { moonEquatorial, moonView } from "./moon";
import { gmstDeg } from "./time";
import { DEG } from "./geo";

const SUN_SD_ARCSEC_AT_1AU = 959.63;

export interface LimbNumbers {
  /** Geometric altitude of the centre, degrees (the Moon's is topocentric). */
  trueCentreAltDeg: number;
  /** Refraction added at that altitude, arc-minutes. */
  refractionArcmin: number;
  semiDiameterArcmin: number;
  /** Geometric altitude of the top of the disc (no refraction), degrees. */
  trueLimbAltDeg: number;
  /** What the eye or a camera sees: centre + refraction + semi-diameter, degrees. */
  apparentLimbAltDeg: number;
}

export interface SelenelionNumbers {
  sun: LimbNumbers;
  moon: LimbNumbers;
  /** The Moon's horizontal parallax at this place and moment, arc-minutes: geocentric minus topocentric altitude of its centre. */
  moonParallaxArcmin: number;
  /** The smaller of the two apparent limb altitudes, degrees; positive when both limbs are up. */
  marginDeg: number;
  /** Both upper limbs are at or above the horizon. */
  bothUp: boolean;
  /** The Moon is at least partly inside the umbra at this moment. */
  inUmbra: boolean;
  /** The selenelion condition: both limbs up while the Moon is in the umbra. */
  selenelion: boolean;
}

function limb(trueCentreAltDeg: number, semiDiameterDeg: number): LimbNumbers {
  const r = refractionDeg(trueCentreAltDeg);
  return {
    trueCentreAltDeg,
    refractionArcmin: r * 60,
    semiDiameterArcmin: semiDiameterDeg * 60,
    trueLimbAltDeg: trueCentreAltDeg + semiDiameterDeg,
    apparentLimbAltDeg: trueCentreAltDeg + r + semiDiameterDeg,
  };
}

/** Every number behind the selenelion explanation, for any place and moment. */
export function selenelionAt(obs: LatLon, epochMs: number, params: { enlargement?: number } = {}): SelenelionNumbers {
  const s = sunFull(epochMs);
  const sunAlt = horizontalFrom(s.raDeg, s.decDeg, obs, s.gastDeg).altDeg;
  const sunSd = SUN_SD_ARCSEC_AT_1AU / s.distanceAu / 3600;
  const mv = moonView(obs, epochMs);
  const geo = moonEquatorial(epochMs);
  const geoAlt = horizontalFrom(geo.raDeg, geo.decDeg, obs, gmstDeg(epochMs)).altDeg;
  const moonSd = mv.angularDiameterDeg / 2;
  const sun = limb(sunAlt, sunSd);
  const moon = limb(mv.altDeg, moonSd);
  const stage = shadowAt(epochMs, params).stage;
  const inUmbra = stage === "partial" || stage === "total";
  const marginDeg = Math.min(sun.apparentLimbAltDeg, moon.apparentLimbAltDeg);
  const bothUp = marginDeg >= 0;
  return { sun, moon, moonParallaxArcmin: (geoAlt - mv.altDeg) * 60, marginDeg, bothUp, inUmbra, selenelion: bothUp && inUmbra };
}

void DEG;
