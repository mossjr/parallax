// Demo 7: the Mariana Trench cut (pure: numbers only, no drawing). Design: Aditya (docs/design/gen/trench_profile.py on design-scale); this is her profile and her mapping in code.
// SOURCE: GEBCO_2020 Grid (GEBCO Compilation Group, 2020), 15 arc-second global bathymetry, public domain with acknowledgement.
//   Documentation: https://dap.ceda.ac.uk/bodc/gebco/global/gebco_2020/GEBCO_2020_Grid_documentation.pdf
//   Terms of use:  https://dap.ceda.ac.uk/bodc/gebco/global/gebco_2020/GEBCO_Grid_terms_of_use.pdf
//   The DOI of the 2020 grid has NOT been checked, so none is quoted. Read through the Open Topo Data public API (https://www.opentopodata.org/datasets/gebco2020/), which interpolates the grid, on 2026-12-18.
// THE PROFILE: a north-south line along longitude 142.592 E (the published longitude of Challenger Deep), 112 points [latitude, elevation in metres; negative is below sea level]: every 0.01 degree
//   (about 1.1 km) from 10.97 N to 11.77 N and every 0.05 degree (about 5.6 km) outside that, 10.20 N to 12.50 N. Nothing smoothed or edited. The grid cells are about 450 m wide, so the narrow floor of
//   the Deep is smoothed a little: the lowest sample is 10,927 m, 8 m above NOAA's 10,935 m (+/- 6 m at 95%), which is the figure the label and the marker use.
// The two sides are not alike: the wall slopes (about 5.8 degrees south, 8.4 degrees north over the 44 km either side of the Deep) are computed here from the profile, not cited.
// The vertical is drawn to scale; the ground distance is compressed by TRENCH_COMPRESSION, and the frame says so. A second strip draws the same profile with nothing compressed.

export const TRENCH_COMPRESSION = 1; // true scale both ways, like every other step: a compressed cut exaggerated the globe's curve (Kyle, 2026-12-19)
/** Latitude of the Deep on this profile, and the length of a degree of latitude on the sphere the demo uses everywhere (R = 6,371.0088 km). */
export const TRENCH_LAT_DEEP = 11.37;
export const TRENCH_M_PER_DEG = (6_371_008.8 * Math.PI) / 180;

export const TRENCH_SOURCE = {
  name: "GEBCO_2020 Grid",
  by: "GEBCO Compilation Group, 2020",
  licence: "public domain with acknowledgement",
  documentation: "https://dap.ceda.ac.uk/bodc/gebco/global/gebco_2020/GEBCO_2020_Grid_documentation.pdf",
  terms: "https://dap.ceda.ac.uk/bodc/gebco/global/gebco_2020/GEBCO_Grid_terms_of_use.pdf",
  via: "https://www.opentopodata.org/datasets/gebco2020/",
  read: "2026-12-18",
} as const;

/** [latitude, elevation m]. */
export const TRENCH_PROFILE: readonly (readonly [number, number])[] = [
  [10.2, -4615], [10.25, -4652], [10.3, -4698], [10.35, -4743], [10.4, -4827], [10.45, -4871], [10.5, -4975], [10.55, -5011],
  [10.6, -5089], [10.65, -5223], [10.7, -5358], [10.75, -5472], [10.8, -5583], [10.85, -6036], [10.9, -6139], [10.95, -6307],
  [10.97, -6371], [10.98, -6436], [10.99, -6556], [11.0, -6612], [11.01, -6692], [11.02, -6761], [11.03, -6901], [11.04, -6949],
  [11.05, -6994], [11.06, -7076], [11.07, -7186], [11.08, -7250], [11.09, -7302], [11.1, -7392], [11.11, -7447], [11.12, -7485],
  [11.13, -7646], [11.14, -7814], [11.15, -7918], [11.16, -8026], [11.17, -8206], [11.18, -8157], [11.19, -8186], [11.2, -8308],
  [11.21, -8406], [11.22, -8579], [11.23, -8854], [11.24, -9017], [11.25, -9065], [11.26, -9119], [11.27, -9273], [11.28, -9437],
  [11.29, -9294], [11.3, -9452], [11.31, -9599], [11.32, -9735], [11.33, -9982], [11.34, -10178], [11.35, -10365], [11.36, -10753],
  [11.37, -10927], [11.38, -10829], [11.39, -10526], [11.4, -10227], [11.41, -9855], [11.42, -9682], [11.43, -9469], [11.44, -9235],
  [11.45, -9093], [11.46, -8996], [11.47, -8868], [11.48, -8682], [11.49, -8557], [11.5, -8509], [11.51, -8461], [11.52, -8428],
  [11.53, -8217], [11.54, -7881], [11.55, -7580], [11.56, -7331], [11.57, -7139], [11.58, -7139], [11.59, -7133], [11.6, -7092],
  [11.61, -7060], [11.62, -6818], [11.63, -6828], [11.64, -6762], [11.65, -6570], [11.66, -6416], [11.67, -6238], [11.68, -6067],
  [11.69, -6040], [11.7, -5767], [11.71, -5470], [11.72, -5172], [11.73, -4855], [11.74, -4622], [11.75, -4469], [11.76, -4384],
  [11.77, -4330], [11.8, -3809], [11.85, -3074], [11.9, -3081], [11.95, -3596], [12.0, -3465], [12.05, -3809], [12.1, -4086],
  [12.15, -3511], [12.2, -4076], [12.25, -4147], [12.3, -4128], [12.35, -3249], [12.4, -3516], [12.45, -3689], [12.5, -3906],
];

/** The profile as (metres north of the Deep, depth in metres below sea level); south is negative, so south draws on the left. */
export const TRENCH_XY: readonly { x: number; d: number }[] = TRENCH_PROFILE.map(([la, el]) => ({ x: (la - TRENCH_LAT_DEEP) * TRENCH_M_PER_DEG, d: -el }));
export const TRENCH_SPAN_M: readonly [number, number] = [TRENCH_XY[0]!.x, TRENCH_XY[TRENCH_XY.length - 1]!.x];

/** Depth below sea level at `xM` metres north of the Deep, by linear interpolation; null outside the profile. */
export function trenchDepthAt(xM: number): number | null {
  if (xM < TRENCH_SPAN_M[0] || xM > TRENCH_SPAN_M[1]) return null;
  for (let i = 1; i < TRENCH_XY.length; i++) {
    const p = TRENCH_XY[i - 1]!;
    const q = TRENCH_XY[i]!;
    if (xM <= q.x) return p.d + ((q.d - p.d) * (xM - p.x)) / (q.x - p.x);
  }
  return null;
}

/** Mean slope in degrees from the Deep to `km` away, south then north (true shape, no compression); computed from the profile. */
export function trenchWallSlopesDeg(km = 44.5): [number, number] {
  const deep = trenchDepthAt(0)!;
  const out = [-1, 1].map((sign) => (Math.atan2(deep - trenchDepthAt(sign * km * 1000)!, km * 1000) * 180) / Math.PI);
  return [out[0]!, out[1]!];
}

/**
 * The cut as screen points. x is compressed by TRENCH_COMPRESSION from the Deep at `cx`; y is the sea surface at that compressed distance (the globe's curve falls
 * `dropM(x)` there, which is why the water's surface bends down at the edges) plus the depth at the same vertical scale `s`. Past the ends of the profile the floor runs level out to [0, w].
 */
export function trenchCutPoints(cx: number, by: number, s: number, w: number, dropM: (xM: number) => number): { x: number; y: number; d: number }[] {
  const hs = s / TRENCH_COMPRESSION;
  const pt = (xM: number, d: number): { x: number; y: number; d: number } => ({ x: cx + xM * hs, y: by + (dropM(xM) + d) * s, d });
  const pts = TRENCH_XY.map((p) => pt(p.x, p.d));
  const first = TRENCH_XY[0]!;
  const last = TRENCH_XY[TRENCH_XY.length - 1]!;
  const out = [...pts];
  if (pts[0]!.x > 0) out.unshift({ x: 0, y: by + (dropM((0 - cx) / hs) + first.d) * s, d: first.d });
  if (pts[pts.length - 1]!.x < w) out.push({ x: w, y: by + (dropM((w - cx) / hs) + last.d) * s, d: last.d });
  return out;
}
