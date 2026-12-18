// Demo 7, "A sense of scale": the silhouettes. Original art by Aditya (docs/design/gen/scale_sil.py on origin/design-scale), ported to data.
// Every shape is plain geometry drawn for this project; nothing is traced from a photograph, a logo or another artist's drawing.
// Pure data (no DOM): metres, y up, base at 0, centred on x = 0. draw.ts turns each piece into a Path2D and scales the whole by the step's cited height over `artHeightM`.

export interface Piece {
  /** An SVG path in metres. */
  d: string;
  fill: string;
  alpha?: number;
  /** A clip path in the same metres: the piece is drawn only inside it (the snow on the mountain). */
  clip?: string;
}
export interface Silhouette {
  pieces: readonly Piece[];
  /** The drawing's own height in metres. The caller scales it so this equals the cited height (the art is stylised; only the height is a measurement). */
  artHeightM: number;
  /** The drawing's half width in metres, for the label layout. */
  halfWidthM: number;
}

const IVO = "#C9C3B6";
const DARK = "#0B0F17";
const SNOW = "#EFEAE0";
const SHADE = "#a9a396";
const n3 = (v: number): string => String(Math.round(v * 1000) / 1000);

const poly = (pts: readonly (readonly [number, number])[], fill = IVO, alpha?: number): Piece => ({
  d: `M${pts.map(([x, y]) => `${n3(x)},${n3(y)}`).join("L")}Z`,
  fill,
  ...(alpha === undefined ? {} : { alpha }),
});
const rect = (x0: number, y0: number, x1: number, y1: number, fill = IVO, alpha?: number): Piece => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], fill, alpha);
const ellipse = (cx: number, cy: number, rx: number, ry: number, fill = IVO, alpha?: number): Piece => ({
  d: `M${n3(cx - rx)},${n3(cy)}a${n3(rx)},${n3(ry)} 0 1,0 ${n3(2 * rx)},0a${n3(rx)},${n3(ry)} 0 1,0 ${n3(-2 * rx)},0Z`,
  fill,
  ...(alpha === undefined ? {} : { alpha }),
});
const path = (d: string, fill = IVO, alpha?: number): Piece => ({ d, fill, ...(alpha === undefined ? {} : { alpha }) });

function person(): Silhouette {
  return {
    artHeightM: 1.783,
    halfWidthM: 0.35,
    pieces: [
      path("M-.20,.90 L-.185,.05 Q-.185,0 -.13,0 L-.05,0 Q-.03,0 -.03,.05 L-.02,.90 Z"),
      path("M.20,.90 L.185,.05 Q.185,0 .13,0 L.05,0 Q.03,0 .03,.05 L.02,.90 Z"),
      ellipse(-0.12, 0.03, 0.095, 0.035, SHADE),
      ellipse(0.12, 0.03, 0.095, 0.035, SHADE),
      path("M-.215,.86 Q-.255,1.05 -.24,1.34 Q-.23,1.46 -.14,1.50 Q0,1.54 .14,1.50 Q.23,1.46 .24,1.34 Q.255,1.05 .215,.86 Z"),
      path("M-.20,1.45 Q-.30,1.44 -.315,1.30 L-.345,.86 Q-.35,.77 -.295,.77 Q-.25,.78 -.25,.87 L-.205,1.22 Z"),
      path("M.20,1.45 Q.30,1.44 .315,1.30 L.345,.86 Q.35,.77 .295,.77 Q.25,.78 .25,.87 L.205,1.22 Z"),
      rect(-0.048, 1.49, 0.048, 1.58),
      ellipse(0, 1.665, 0.094, 0.118),
    ],
  };
}

function car(): Silhouette {
  const wheel = (cx: number): Piece[] => [ellipse(cx, 0.34, 0.35, 0.35, DARK), ellipse(cx, 0.34, 0.17, 0.17, IVO, 0.7)];
  return {
    artHeightM: 1.45,
    halfWidthM: 2.3,
    pieces: [
      path("M-2.25,.38 L-2.22,.78 Q-2.2,.9 -1.9,.92 L-1.2,.96 Q-.85,1.43 -.4,1.45 L.55,1.45 Q1.0,1.43 1.4,.98 L2.0,.9 Q2.25,.85 2.26,.6 L2.25,.38 Z"),
      path("M-1.02,.99 Q-.78,1.33 -.42,1.34 L-.05,1.34 L-.05,.99 Z M.08,.99 L.08,1.34 L.52,1.34 Q.88,1.31 1.2,.99 Z", DARK, 0.62),
      ...wheel(-1.38),
      ...wheel(1.4),
    ],
  };
}

function bus(): Silhouette {
  const win = (x: number, y0: number, w: number, y1: number): Piece => rect(x, y0, x + w, y1, DARK, 0.6);
  const wheel = (cx: number): Piece[] => [ellipse(cx, 0.5, 0.5, 0.5, DARK), ellipse(cx, 0.5, 0.24, 0.24, IVO, 0.7)];
  return {
    artHeightM: 4.42,
    halfWidthM: 5.6,
    pieces: [
      path("M-5.5,.55 L-5.5,4.05 Q-5.5,4.42 -5.1,4.42 L4.7,4.42 Q5.5,4.42 5.55,3.9 L5.55,.7 Q5.55,.45 5.3,.45 L-5.25,.45 Q-5.5,.45 -5.5,.55 Z"),
      ...[-4.6, -3.1, -1.6, -0.1, 1.4, 2.9].map((x) => win(x, 3.05, 1.3, 3.95)),
      win(4.3, 3.05, 1.0, 3.95),
      ...[-4.6, -3.1, -1.6, -0.1].map((x) => win(x, 1.45, 1.3, 2.35)),
      win(1.6, 0.65, 1.1, 2.35),
      win(4.1, 1.45, 1.2, 2.35),
      rect(-5.5, 2.6, 5.55, 2.72, DARK, 0.35),
      ...wheel(-3.5),
      ...wheel(3.4),
    ],
  };
}

function tree(): Silhouette {
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  for (let i = 0; i < 17; i++) {
    const y0 = 22 + i * 5.6;
    const y1 = y0 + 5.6;
    const w = 15.5 * Math.pow(1 - (y0 - 22) / 98, 1.15) + 1.2;
    left.push([-w * (1.0 + 0.35 * Math.sin(i * 2.3)), y0], [-w * 0.45, y1 - 1.4]);
    right.push([w * (1.0 + 0.35 * Math.sin(i * 1.7 + 1)), y0], [w * 0.45, y1 - 1.4]);
  }
  return { artHeightM: 115.9, halfWidthM: 16, pieces: [poly([[-2.6, 0], [2.6, 0], [1.3, 70], [-1.3, 70]]), poly([...left, [0, 115.9], ...right.reverse()])] };
}

function statue(): Silhouette {
  const pieces: Piece[] = [
    rect(-19, 0, 19, 6),
    rect(-14.5, 6, 14.5, 14),
    rect(-11, 14, 11, 44),
    rect(-13, 44, 13, 47),
    poly([[-8, 47], [8.2, 47], [7.2, 58], [6.8, 70], [4.6, 76], [3.2, 79], [-3.2, 79], [-4.6, 74], [-6.4, 62]]),
    poly([[-4.4, 69], [-6.9, 72], [-9.6, 86.4], [-8.3, 89.2], [-6.7, 89.2], [-6.2, 86], [-3.6, 75]]),
    rect(-10.2, 87.4, -5.8, 89.6, DARK, 0.55),
    poly([[-10.0, 89.4], [-6.0, 89.4], [-8.0, 93.0]]),
    rect(4.4, 65, 8.4, 72.5, DARK, 0.5),
    ellipse(0, 82.3, 3.5, 3.9),
  ];
  for (const a of [20, 50, 80, 110, 140, 165]) {
    const r = (a * Math.PI) / 180;
    const bx = 3.4 * Math.cos(r);
    const by = 82.6 + 3.7 * Math.sin(r);
    pieces.push(poly([[bx - 0.7 * Math.sin(r), by + 0.7 * Math.cos(r)], [bx + 0.7 * Math.sin(r), by - 0.7 * Math.cos(r)], [bx + 4.6 * Math.cos(r), by + 4.6 * Math.sin(r)]]));
  }
  return { artHeightM: 93, halfWidthM: 19, pieces };
}

function lattice(): Silhouette {
  const cp: [number, number][] = [[0, 62], [30, 47], [57, 37], [90, 28.5], [115, 22.5], [160, 15.5], [200, 11.5], [276, 7.0], [300, 3.4], [330, 0.3]];
  const w = (y: number): number => {
    for (let i = 0; i + 1 < cp.length; i++) {
      const [y0, w0] = cp[i]!;
      const [y1, w1] = cp[i + 1]!;
      if (y0 <= y && y <= y1) {
        let t = (y - y0) / (y1 - y0);
        t = t * t * (3 - 2 * t) * 0.5 + t * 0.5;
        return w0 + (w1 - w0) * t;
      }
    }
    return 0.3;
  };
  const ys = Array.from({ length: 67 }, (_, i) => i * 5);
  const pts: [number, number][] = [...ys.map((y): [number, number] => [-w(y), y]), ...[...ys].reverse().map((y): [number, number] => [w(y), y])];
  const pieces: Piece[] = [poly(pts), path("M-27,0 Q-27,40 0,44 Q27,40 27,0 Z", DARK, 0.85)];
  for (let y = 62; y < 270; y += 22) pieces.push(rect(-w(y) + 1.6, y, w(y) - 1.6, y + 1.5, DARK, 0.32));
  for (const [y, half, t] of [[57, 41, 6], [115, 27, 4.5], [276, 10.5, 4]] as const) pieces.push(rect(-half, y - t / 2, half, y + t / 2));
  return { artHeightM: 330, halfWidthM: 62, pieces };
}

function tower(): Silhouette {
  const tiers: [number, number][] = [[0, 38], [150, 31], [260, 26], [370, 21], [470, 16.5], [560, 12.5], [610, 8]];
  const right: [number, number][] = [];
  tiers.forEach(([y, hw], i) => {
    if (i + 1 < tiers.length) right.push([hw, y], [hw, tiers[i + 1]![0]]);
    else right.push([hw, y]);
  });
  const left = [...right].reverse().map(([x, y]): [number, number] => [-x, y]);
  return { artHeightM: 828, halfWidthM: 38, pieces: [poly([...right, [0, 610], ...left]), poly([[3.4, 610], [0.35, 828], [-0.35, 828], [-3.4, 610]])] };
}

const EVEREST: [number, number][] = [[-12.5, 0], [-10.0, 0.8], [-8.0, 1.9], [-6.3, 3.0], [-5.0, 4.4], [-4.0, 5.3], [-3.0, 6.4], [-2.1, 7.3], [-1.3, 7.9], [-0.6, 8.4], [-0.15, 8.65], [0.1, 8.849],
  [0.45, 8.55], [1.0, 8.2], [1.7, 8.1], [2.3, 7.5], [3.0, 6.8], [4.0, 6.3], [4.9, 5.2], [6.0, 4.2], [7.4, 3.0], [9.0, 1.7], [11.0, 0.5], [12.8, 0]];

function mountain(): Silhouette {
  const pts = EVEREST.map(([x, y]): [number, number] => [x * 1000, y * 1000]);
  const zig = Array.from({ length: 25 }, (_, i): [number, number] => [20000 - i * 1700, 5350 + 380 * Math.sin(i * 1.9) + 190 * (i % 2)]);
  const clip = `M-20000,9600L20000,9600L${zig.map(([x, y]) => `${Math.round(x)},${Math.round(y)}`).join("L")}L-20000,5500Z`;
  const right = EVEREST.filter(([x]) => x >= 0.1).map(([x, y]): [number, number] => [x * 1000, y * 1000]);
  return {
    artHeightM: 8849,
    halfWidthM: 12800,
    pieces: [poly(pts, "#8F8B80"), { ...poly(pts, SNOW, 0.95), clip }, poly([[100, 8849], ...right.slice(1), [12800, 0], [-2600, 0]], "#000", 0.17)],
  };
}

/** Markers (drawn at the size given, a readable size the caller scales to and says so). */
function airliner(): Silhouette {
  return {
    artHeightM: 20,
    halfWidthM: 34,
    pieces: [
      path("M-33,3.2 L-27,-.2 L22,-3.2 Q31,-2.8 33.6,-.6 Q32,2.4 26,3.5 L-26,3.5 Z"),
      poly([[-34, 3.1], [-27.5, 3.4], [-30.5, 16.4], [-34.2, 16.4]]),
      poly([[-33, 2.6], [-21, 2.4], [-23, 3.7], [-33.5, 3.8]]),
      poly([[-4, -1.2], [13, -2.4], [5, -3.2], [-6, -2.2]], SHADE),
      ellipse(6, -4.2, 4.6, 1.6, SHADE),
    ],
  };
}
function concorde(): Silhouette {
  return {
    artHeightM: 15,
    halfWidthM: 31,
    pieces: [
      path("M-30.8,1.8 L-26,-.8 L8,-1.9 L22,-1.7 Q29.5,-1.4 31,-.8 L27,-.2 L18,1.1 L-26,2.2 Z"),
      poly([[-31, 2.0], [-24, 2.2], [-27, 12.2], [-31.2, 12.2]]),
      poly([[-14, -1.5], [14, -2.6], [7, -3.3], [-17, -2.4]], SHADE),
      poly([[-20, -2.1], [-6, -2.2], [-8, -4.4], [-18, -3.6]], SHADE),
    ],
  };
}
function balloon(): Silhouette {
  return {
    artHeightM: 88,
    halfWidthM: 26,
    pieces: [
      path("M0,30 Q-24,24 -26,-8 Q-27,-36 0,-44 Q27,-36 26,-8 Q24,24 0,30 Z", "#B9B3A5"),
      rect(-3, 31, 3, 36.5, "#9c968a"),
      rect(-4.2, 36.5, 4.2, 44),
      rect(-1.5, 41, 1.5, 42.5, DARK, 0.55),
    ],
  };
}
function station(): Silhouette {
  const pieces: Piece[] = [rect(-54, -0.9, 54, 0.9)];
  for (const x of [-52, -38, 38, 52]) pieces.push(rect(x - 5.5, -18, x + 5.5, 18, "#7d93ab", 0.95), rect(x - 0.5, -18, x + 0.5, 18, DARK, 0.4));
  pieces.push(rect(-11, -4, 11, 4), rect(-2.4, -7, 2.4, 7, SHADE), rect(-14, -2, -11, 2, SHADE), rect(11, -2, 14, 2, SHADE));
  return { artHeightM: 36, halfWidthM: 58, pieces };
}

const MAKERS = { person, car, bus, tree, statue, lattice, tower, mountain, airliner, concorde, balloon, station } as const;
export type SilhouetteKey = keyof typeof MAKERS;

/** Which drawing stands for which step. The ones that stand on the ground are scaled to the step's cited height; the markers are drawn at a readable size and say so. */
export const STEP_SILHOUETTE: Readonly<Record<string, SilhouetteKey>> = Object.freeze({
  person: "person", car: "car", bus: "bus", statue: "statue", tree: "tree", eiffel: "lattice", burj: "tower", everest: "mountain",
  airliner: "airliner", concorde: "concorde", jump: "balloon", iss: "station",
});
/** The steps drawn as a marker (not to scale), and how wide it is drawn, px, on a desktop (the phone draws it at 62%). */
export const MARKER_PX: Readonly<Record<string, number>> = Object.freeze({ airliner: 92, concorde: 92, jump: 44, iss: 112 });

const cache = new Map<SilhouetteKey, Silhouette>();
export function silhouette(key: SilhouetteKey): Silhouette {
  let s = cache.get(key);
  if (!s) {
    s = MAKERS[key]();
    cache.set(key, s);
  }
  return s;
}
export const silhouetteForStep = (stepId: string): Silhouette | null => {
  const k = STEP_SILHOUETTE[stepId];
  return k ? silhouette(k) : null;
};
