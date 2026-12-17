// Methods & sources text for Demo 5, Over the horizon. Owner of the wording: Vikram (docs/METHODS-HANDOFF.md section 6, as updated in
// design 6.6). Karan changed the flat-model sentence to what the FES wiki page says (a perspective vanishing point; see HORIZON-DATA.md)
// and the 3.57 km figure (that is k = 0 only). Numbers come from the constants the app uses. Pure data (no DOM, no three.js).
import type { MethodsBlock } from "../../contracts/app";
import { HORIZON_OBJECTS } from "../../core/horizon-objects";
import { TELE_MARKS } from "../../core/lens-tele";
import { DISTANCE_RANGE_KM, EYE_HEIGHT_RANGE_M, EYE_RESOLUTION_ARCMIN, HORIZON_EARTH_RADIUS_KM, K_PRESETS, RADIUS_RANGE_KM, WAVE_RANGE_M } from "../../core/horizon";

const standard = K_PRESETS.find((p) => p.id === "standard")!;

export const methods: MethodsBlock = {
  demoId: "over-the-horizon",
  summary:
    "This demo puts an observer at an eye height over calm water and a target at a distance, and shows what each model says the observer sees. There is no place on Earth here, only the geometry. You can zoom in with a telephoto lens, change the amount the air bends light, and sail the target away.",
  globe: [
    {
      text: "The Earth is very nearly a sphere of radius 6,371 km. The water curves away below the observer, so the horizon is a circle at a distance of about 3.57 km times the square root of the eye height in metres (with no bending of light), and the part of a distant object below the line of sight is hidden.",
      sources: ["iugg-mean-radius"],
    },
    {
      text: "Air bends light slightly towards the ground. This is described by a coefficient k, about 0.13 on average, which makes the Earth behave as if its radius were R / (1 − k) for straight light.",
      sources: ["refraction-coefficient"],
    },
  ],
  flat: [
    {
      text: "The water is a flat plane and light travels in straight lines. The Flat Earth Wiki explains the horizon as perspective: parallel lines appear to converge at a vanishing point, and a distant object shrinks until it is too small for the eye to resolve. So there is no horizon distance and nothing is hidden by curvature.",
      sources: ["fes-wiki-horizon"],
    },
  ],
  params: [
    { label: "Eye height", unit: "m", default: EYE_HEIGHT_RANGE_M.default, min: EYE_HEIGHT_RANGE_M.min, max: EYE_HEIGHT_RANGE_M.max, basis: "ours", why: "About a standing person's eye height, rounded. The horizon distance grows with its square root." },
    { label: "Distance to the target (along the water)", unit: "km", default: DISTANCE_RANGE_KM.default, min: DISTANCE_RANGE_KM.min, max: DISTANCE_RANGE_KM.max, basis: "ours", why: "Measured along the water. Some calculators measure along the line of sight instead; the two differ by a few metres at 100 km." },
    {
      label: "Refraction coefficient k",
      
      default: standard.k,
      basis: "measured",
      why: "The standard value (7/6 Earth). Presets: none 0, surveyors' 0.13, standard 0.143, sea level 0.17, and a strong 0.25 (the radio engineers' 4/3 Earth, which we label as our own illustration for light); or your own. Applied to the globe view only. Mirages and ducting are not modelled.",
      sources: ["refraction-coefficient", "radio-4-3-earth", "hirt-2010-refraction"],
    },
    {
      label: "Target objects",
      default: HORIZON_OBJECTS.map((o) => `${o.label} ${o.heightM} m`).join("; "),
      basis: "measured",
      why: "Each height is a published dimension, read from the page named, and measured from the water, except a person (from the feet) and the two towers, which are measured from their bases because no source gives their height above the water.",
      sources: HORIZON_OBJECTS.map((o) => o.claimId.replace("obj.", "obj-")),
    },
    {
      label: "Telephoto lens marks",
      unit: "mm",
      default: TELE_MARKS.map((m) => m.focalMm.toLocaleString("en-AU")).join(", "),
      basis: "measured",
      why: "Focal lengths on a full-frame camera. 3,000 mm is the reach of a current superzoom camera.",
      sources: ["nikon-p1000"],
    },
    { label: "Earth radius", unit: "km", default: HORIZON_EARTH_RADIUS_KM, min: RADIUS_RANGE_KM.min, max: RADIUS_RANGE_KM.max, basis: "measured", why: "The IUGG mean radius. Adjustable, so you can try another size.", sources: ["iugg-mean-radius"] },
    { label: "Wave height", unit: "m", default: WAVE_RANGE_M.default, min: WAVE_RANGE_M.min, max: WAVE_RANGE_M.max, basis: "ours", why: "Raises the waterline by half the wave height and ripples the water. A simplification." },
    { label: "What the unaided eye can resolve", unit: "arcminutes", default: EYE_RESOLUTION_ARCMIN, basis: "measured", why: "About one arcminute for normal vision. A camera lens has no such limit until its pixel size.", sources: ["eye-resolution"] },
  ],
  maths: {
    plain:
      "We treat light as straight and give the globe a slightly larger radius to stand for the bending of light. The observer's horizon is where the line of sight just grazes the water; a target beyond it is hidden up to the height where that line reaches it. On the flat plane nothing is hidden, and the target simply shrinks with distance. All positions are computed in double precision relative to the observer's eye, so the millimetre-sized effects at short range and the kilometre-sized effects at long range are both exact.",
    formulas: [
      { label: "Effective radius", text: "R′ = R / (1 − k)" },
      { label: "Horizon distance", text: "d_h = √(2 R′ h + h²)", where: "h is the eye height; about 3.57 km × √h at k = 0" },
      { label: "Horizon dip", text: "α = acos( R′ / (R′ + h) )" },
      { label: "Hidden height at distance d", text: "hidden = R′ ( sec(x) − 1 ),  x = d / R′ − α  (0 if x ≤ 0)", where: "about (d − d_h)² / (2 R′) for small x" },
      { label: "Flat: apparent height", text: "angle = atan( (H − h) / d ) − ( −atan( h / d ) )", where: "H is the target's height" },
    ],
  },
  cameras: {
    text: "Photographs of ships and skylines seen across water, each credited, with the eye height, distance and lens where the photographer or the file page states them. Where they do, we show what each model predicts for that setup.",
    photoDemo: "over-the-horizon",
    sources: ["metabunk-curve-calculator"],
  },
  limits: [
    "The water is calm and the air is clear. Haze, mirages and ducting, where layers of air bend light much more than the average, are not modelled.",
    "A single refraction coefficient is used for the whole line of sight; in real air it changes with height and temperature.",
    "The flat view uses straight light. We did not apply refraction to it because the flat model states no rule for it; applying the same bending to a flat plane would put the horizon where a horizontal ray meets the water (about 13 km for a 1.7 m eye at k = 0.13).",
    "The globe is a sphere of one radius; we do not model its slight flattening, which changes distances by up to about 0.3%.",
    "Objects are simple shapes built from their published dimensions, measured from their bases, not detailed models.",
    "Waves are a simplification: the sea is treated as a surface half a wave height higher everywhere, which changes the globe view only.",
  ],
};
