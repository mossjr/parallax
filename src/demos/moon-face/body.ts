import * as THREE from "three";

// The Moon as a textured ball, and the one rule that turns "which way is lunar north, which way is the face" into an orientation.

/** NASA's map is centred on 0 degrees longitude with east to the right. Three's sphere puts the middle of the image on +x, so turn it to +z (toward a viewer looking down -z). */
const UV_TURN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);

const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _m = new THREE.Matrix4();

/**
 * Orientation of the ball: its local +z (the middle of the face) goes to `face`, its local +y (lunar north) to `north` made
 * perpendicular to the face. X = Y x Z. Both inputs are unit-ish vectors in the same frame; if they are parallel, an arbitrary
 * perpendicular north is used rather than a broken matrix.
 */
export function bodyBasis(north: readonly [number, number, number], face: readonly [number, number, number], out = new THREE.Quaternion()): THREE.Quaternion {
  _z.set(face[0], face[1], face[2]).normalize();
  _y.set(north[0], north[1], north[2]);
  _y.addScaledVector(_z, -_y.dot(_z));
  if (_y.lengthSq() < 1e-12) {
    _y.set(0, 1, 0);
    if (Math.abs(_z.y) > 0.99) _y.set(1, 0, 0);
    _y.addScaledVector(_z, -_y.dot(_z));
  }
  _y.normalize();
  _x.crossVectors(_y, _z);
  _m.makeBasis(_x, _y, _z);
  return out.setFromRotationMatrix(_m).normalize();
}

/** The quaternion for the sphere mesh itself (the basis, with the texture's own turn folded in). */
export function meshQuaternion(north: readonly [number, number, number], face: readonly [number, number, number], out = new THREE.Quaternion()): THREE.Quaternion {
  bodyBasis(north, face, out);
  return out.multiply(UV_TURN);
}

export interface MoonBall {
  /** Holds the sphere; move and orient this. */
  readonly group: THREE.Group;
  readonly mesh: THREE.Mesh;
  /** The sphere is unit radius; the group's scale is the drawn radius. */
  setRadius(r: number): void;
  /** Swaps the colour map (null: plain grey). The caller owns the textures. */
  setTexture(t: THREE.Texture | null): void;
  dispose(): void;
}

export function createMoonBall(texture: THREE.Texture | null): MoonBall {
  const geo = new THREE.SphereGeometry(1, 64, 32);
  const mat = new THREE.MeshLambertMaterial({ map: texture, color: texture ? 0xffffff : 0x8d8a84 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.quaternion.copy(UV_TURN);
  const group = new THREE.Group();
  group.add(mesh);
  return {
    group,
    mesh,
    setRadius: (r) => group.scale.setScalar(r),
    setTexture(t) {
      if (mat.map === t) return;
      mat.map = t;
      mat.color.setHex(t ? 0xffffff : 0x8d8a84);
      mat.needsUpdate = true;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

/** Loads the colour map (about 136 KB). Resolves null if it cannot be loaded; the ball then shows plain grey. */
export function loadMoonTexture(signal?: AbortSignal): Promise<THREE.Texture | null> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve(null);
    new THREE.TextureLoader().load(
      "/moon/moon-color.jpg",
      (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        resolve(t);
      },
      undefined,
      () => resolve(null),
    );
  });
}

/** Loads a second colour map in the same layout as the Moon's (equirectangular, centred on the near side). Resolves null if it cannot be loaded. */
export function loadMapTexture(url: string, signal?: AbortSignal): Promise<THREE.Texture | null> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve(null);
    new THREE.TextureLoader().load(
      url,
      (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        resolve(t);
      },
      undefined,
      () => resolve(null),
    );
  });
}

/** Earth radii: the radius the flat-model Moon is drawn at. diameter / 2 / Earth radius (6371.0088 km), times the Magnify slider (1 = true size). */
export function flatMoonRadius(diameterKm: number, magnify = 1): number {
  return (diameterKm / 2 / 6371.0088) * Math.max(1, magnify);
}
