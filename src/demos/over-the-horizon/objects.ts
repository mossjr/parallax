// Over the horizon: low-poly silhouettes for the ten objects. Heights are exact (the cited figure is the top of the mesh); widths and shapes are
// illustrative and the Methods page says so. Local frame: base on the water at the origin, +y up, the broad side facing +z (toward the observer).
import * as THREE from "three";

type Rgb = readonly [number, number, number];
const hex = (h: number): Rgb => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];

// A muted palette (no neon, no saturated primaries)
const C = {
  white: hex(0xe9e6df),
  offWhite: hex(0xd9d5cb),
  grey: hex(0x8a9096),
  dark: hex(0x2c3238),
  black: hex(0x1d2126),
  red: hex(0xa94a3c),
  rust: hex(0xb4623f),
  navy: hex(0x31475e),
  blue: hex(0x3f6382),
  teal: hex(0x3d7078),
  sand: hex(0xc9b995),
  concrete: hex(0xa8a69f),
  sail: hex(0xf0ece2),
  yellow: hex(0xd0aa3c),
  skin: hex(0xc79a7a),
  cloth: hex(0x4e5f78),
};

class Builder {
  private pos: number[] = [];
  private col: number[] = [];
  add(geom: THREE.BufferGeometry, color: Rgb, m?: THREE.Matrix4): void {
    const g = geom.index ? geom.toNonIndexed() : geom;
    if (m) g.applyMatrix4(m);
    const p = g.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.col.push(color[0], color[1], color[2]);
    }
    g.dispose();
    if (g !== geom) geom.dispose();
  }
  /** Box with its base centre at (x, y, z). */
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, color: Rgb): void {
    this.add(new THREE.BoxGeometry(sx, sy, sz), color, new THREE.Matrix4().makeTranslation(x, y + sy / 2, z));
  }
  /** Cylinder or cone frustum with its base centre at (x, y, z); radii at the bottom and top. */
  cyl(x: number, y: number, z: number, rBottom: number, rTop: number, h: number, color: Rgb, seg = 10): void {
    this.add(new THREE.CylinderGeometry(rTop, rBottom, h, seg), color, new THREE.Matrix4().makeTranslation(x, y + h / 2, z));
  }
  sphere(x: number, y: number, z: number, r: number, color: Rgb): void {
    this.add(new THREE.SphereGeometry(r, 8, 6), color, new THREE.Matrix4().makeTranslation(x, y, z));
  }
  /** A flat triangle in the x-y plane (two-sided drawing is the material's job). */
  tri(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, z: number, color: Rgb): void {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([ax, ay, z, bx, by, z, cx, cy, z], 3));
    g.computeVertexNormals();
    this.add(g, color);
  }
  /** A box rotated about z by `rad`, centred on (x, y), length along its own y. */
  blade(x: number, y: number, z: number, len: number, wid: number, thick: number, rad: number, color: Rgb): void {
    const m = new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationZ(rad)).multiply(new THREE.Matrix4().makeTranslation(0, len / 2, 0));
    this.add(new THREE.BoxGeometry(wid, len, thick), color, m);
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.computeVertexNormals();
    g.computeBoundingBox();
    return g;
  }
}

export interface ObjectGeometry {
  geometry: THREE.BufferGeometry;
  /** Highest point of the mesh, metres: equals the cited height (a test checks it). */
  topM: number;
  /** Half the width of the broad side, metres (used to keep the silhouette's width sensible in the profile strip). */
  halfWidthM: number;
}

type Maker = (b: Builder, H: number) => void;

const MAKERS: Record<string, Maker> = {
  person: (b, H) => {
    b.cyl(-0.1, 0, 0, 0.07, 0.08, 0.85, C.dark, 6); // legs
    b.cyl(0.1, 0, 0, 0.07, 0.08, 0.85, C.dark, 6);
    b.cyl(0, 0.85, 0, 0.2, 0.17, 0.55, C.cloth, 8); // torso
    b.cyl(0, 1.4, 0, 0.05, 0.05, 0.1, C.skin, 6); // neck
    b.sphere(0, H - 0.12, 0, 0.12, C.skin); // head: top at H
  },
  pole: (b, H) => {
    const band = 0.5;
    const n = Math.round(H / band);
    for (let i = 0; i < n; i++) b.cyl(0, i * band, 0, 0.045, 0.045, band, i % 2 === 0 ? C.red : C.white, 8);
  },
  buoy: (b, H) => {
    b.cyl(0, 0, 0, 1.55, 1.5, 0.7, C.yellow, 16); // discus hull at the waterline
    b.cyl(0, 0.7, 0, 0.9, 0.35, 0.5, C.yellow, 10);
    b.cyl(0, 1.2, 0, 0.12, 0.1, H - 1.2 - 0.4, C.grey, 6); // mast
    b.box(0, H - 0.4, 0, 0.5, 0.4, 0.3, C.dark); // sensors: top at H
  },
  sailboat: (b, H) => {
    const L = 12;
    b.box(0, 0, 0, L, 1.1, 3.4, C.white); // hull above the waterline
    b.box(-0.5, 1.1, 0, 4.5, 0.7, 2.2, C.offWhite); // cabin
    b.cyl(0.5, 1.1, 0, 0.1, 0.06, H - 1.1, C.grey, 6); // mast to H
    b.tri(0.35, 2.2, 0.35, H - 1.2, -5.3, 2.0, 0.05, C.sail); // mainsail
    b.tri(0.7, 2.2, 0.7, H - 2.2, 5.6, 1.4, -0.05, C.sail); // jib
  },
  lighthouse: (b, H) => {
    const stripes = 8;
    const bodyH = H - 8; // 50.58 m of tower, then gallery and lantern
    for (let i = 0; i < stripes; i++) {
      const y0 = (bodyH * i) / stripes;
      const y1 = (bodyH * (i + 1)) / stripes;
      const r = (y: number): number => 5.2 - (2.1 * y) / bodyH;
      b.cyl(0, y0, 0, r(y0), r(y1), y1 - y0, i % 2 === 0 ? C.black : C.white, 14);
    }
    b.cyl(0, bodyH, 0, 3.6, 3.6, 0.8, C.dark, 14); // gallery
    b.cyl(0, bodyH + 0.8, 0, 1.9, 1.9, 4.2, C.offWhite, 12); // lantern room
    b.cyl(0, bodyH + 5, 0, 2.3, 0.2, H - bodyH - 5, C.dark, 12); // roof, apex at H
  },
  container: (b, H) => {
    const L = 400;
    b.box(0, 0, 0, L, 14, 54, C.navy); // hull above the waterline
    for (let i = 0; i < 16; i++) {
      const x = -L / 2 + 20 + i * 14.5;
      const rows = 2 + ((i * 7) % 3); // stacks of 2 to 4 containers (illustrative)
      const colours = [C.rust, C.teal, C.sand, C.red, C.grey];
      for (let r = 0; r < rows; r++) b.box(x, 14 + r * 2.6, 0, 13.5, 2.6, 46, colours[(i + r) % colours.length]!);
    }
    b.box(L / 2 - 80, 14, 0, 26, 32, 40, C.white); // accommodation block
    b.box(L / 2 - 80, 46, 0, 18, 6, 36, C.offWhite); // bridge
    b.cyl(L / 2 - 80, 52, 0, 0.5, 0.2, H - 52, C.grey, 4); // masts, top at H
  },
  cruise: (b, H) => {
    const L = 360;
    b.box(0, 0, 0, L, 20, 47, C.white);
    b.box(0, 20, 0, L - 40, 12, 44, C.offWhite);
    b.box(-10, 32, 0, L - 90, 12, 40, C.white);
    b.box(10, 44, 0, L - 150, 10, 34, C.offWhite);
    b.box(40, 54, 0, 70, 8, 30, C.white);
    b.cyl(-70, 54, 0, 7, 6, H - 54, C.navy, 8); // funnels, tops at H
    b.cyl(30, 54, 0, 7, 6, H - 54, C.navy, 8);
  },
  turbine: (b, H) => {
    const hub = 150;
    const blade = H - hub; // 110 m, tip at H
    b.cyl(0, 0, 0, 5, 3.2, hub, C.white, 12); // tower
    b.box(-4, hub - 3, 0, 18, 6, 6, C.offWhite); // nacelle
    for (let i = 0; i < 3; i++) b.blade(0, hub, 6, blade, 4.2, 0.8, (i * 2 * Math.PI) / 3, C.white);
    b.sphere(0, hub, 6, 3, C.offWhite);
  },
  willis: (b, H) => {
    // nine bundled tubes dropping away: 2 x 3 x 3 grid of 22.9 m cells (Willis Tower), tallest to H
    const cell = 22.9;
    const tops = [H, 0.84 * H, 0.66 * H, 0.52 * H, 0.35 * H];
    const grid: number[][] = [
      [2, 3, 1],
      [3, 0, 4],
      [1, 3, 2],
    ];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) b.box((c - 1) * cell, 0, (r - 1) * cell, cell, tops[grid[r]![c]! % tops.length]!, cell, C.black);
    // the tallest sits at the back-left in the real tower; here the central one reaches H
    b.box(0, 0, 0, cell, H, cell, C.black);
  },
  cntower: (b, H) => {
    b.cyl(0, 0, 0, 12, 4.6, 335, C.concrete, 14); // shaft
    b.cyl(0, 335, 0, 20, 22, 10, C.concrete, 20); // main pod
    b.cyl(0, 345, 0, 22, 16, 8, C.offWhite, 20);
    b.cyl(0, 353, 0, 14, 10, 8, C.concrete, 16);
    b.cyl(0, 361, 0, 4.6, 2.6, 80, C.concrete, 10); // upper shaft and skypod
    b.cyl(0, 441, 0, 2.6, 0.15, H - 441, C.grey, 6); // antenna, tip at H
  },
};

export function buildObject(id: string, heightM: number): ObjectGeometry {
  const b = new Builder();
  (MAKERS[id] ?? MAKERS["pole"]!)(b, heightM);
  const geometry = b.build();
  const bb = geometry.boundingBox!;
  return { geometry, topM: bb.max.y, halfWidthM: Math.max(Math.abs(bb.min.x), Math.abs(bb.max.x)) };
}

export const KNOWN_OBJECT_IDS: readonly string[] = Object.freeze(Object.keys(MAKERS));
