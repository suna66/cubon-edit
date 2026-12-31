import type { AssetRotation, AssetShape, GridCoord, RightAngleDegrees } from '../model/types.ts';

export const PRISM_ORIENTATIONS = [
  'corner+x+z',
  'corner+x-z',
  'corner-x-z',
  'corner-x+z',
  'slope+z',
  'slope-z',
  'slope+x',
  'slope-x',
  'invertedSlope+z',
  'invertedSlope-z',
  'invertedSlope+x',
  'invertedSlope-x'
] as const;

export type PrismOrientation = (typeof PRISM_ORIENTATIONS)[number];

const PRISM_ORIENTATION_ROTATIONS: Readonly<Record<PrismOrientation, AssetRotation>> = {
  'corner+x+z': { x: 0, y: 0, z: 0 },
  'corner+x-z': { x: 0, y: 90, z: 0 },
  'corner-x-z': { x: 0, y: 180, z: 0 },
  'corner-x+z': { x: 0, y: 270, z: 0 },
  'slope+z': { x: 0, y: 0, z: 90 },
  'slope-z': { x: 0, y: 180, z: 90 },
  'slope+x': { x: 270, y: 0, z: 0 },
  'slope-x': { x: 90, y: 180, z: 0 },
  'invertedSlope+z': { x: 0, y: 0, z: 270 },
  'invertedSlope-z': { x: 0, y: 180, z: 270 },
  'invertedSlope+x': { x: 90, y: 0, z: 0 },
  'invertedSlope-x': { x: 270, y: 180, z: 0 }
};

const HYP_SIGN_TO_ROTATION: Readonly<Record<string, AssetRotation>> = {
  '1,0,1': PRISM_ORIENTATION_ROTATIONS['corner+x+z'],
  '1,0,-1': PRISM_ORIENTATION_ROTATIONS['corner+x-z'],
  '-1,0,-1': PRISM_ORIENTATION_ROTATIONS['corner-x-z'],
  '-1,0,1': PRISM_ORIENTATION_ROTATIONS['corner-x+z'],
  '0,1,1': PRISM_ORIENTATION_ROTATIONS['slope+z'],
  '0,1,-1': PRISM_ORIENTATION_ROTATIONS['slope-z'],
  '1,1,0': PRISM_ORIENTATION_ROTATIONS['slope+x'],
  '-1,1,0': PRISM_ORIENTATION_ROTATIONS['slope-x'],
  '0,-1,1': PRISM_ORIENTATION_ROTATIONS['invertedSlope+z'],
  '0,-1,-1': PRISM_ORIENTATION_ROTATIONS['invertedSlope-z'],
  '1,-1,0': PRISM_ORIENTATION_ROTATIONS['invertedSlope+x'],
  '-1,-1,0': PRISM_ORIENTATION_ROTATIONS['invertedSlope-x']
};

export function isPrismOrientation(value: unknown): value is PrismOrientation {
  return typeof value === 'string' && (PRISM_ORIENTATIONS as readonly string[]).includes(value);
}

export function resolvePrismOrientation(orientation: PrismOrientation): AssetRotation {
  const r = PRISM_ORIENTATION_ROTATIONS[orientation];
  return { x: r.x, y: r.y, z: r.z };
}

function quantizeUnitSign(v: number): -1 | 0 | 1 {
  if (v > 0.25) return 1;
  if (v < -0.25) return -1;
  return 0;
}

/**
 * Returns the sign tuple (nx, ny, nz) in {-1, 0, 1}^3 of a prism's outward hypotenuse normal
 * for any Euler XYZ 90-degree rotation. Uniquely identifies all 12 prism poses in [-0.5, 0.5]^3.
 */
export function getPrismHypotenuseNormalSign(
  rotation: AssetRotation
): readonly [-1 | 0 | 1, -1 | 0 | 1, -1 | 0 | 1] {
  const m = computeCellTransformMatrix({ x: 0, y: 0, z: 0 }, rotation);
  // Base hypotenuse normal is (INV_SQRT2, 0, INV_SQRT2). Multiply by upper-left 3x3 column-major m.
  const nx = (m[0]! + m[8]!) * INV_SQRT2;
  const ny = (m[1]! + m[9]!) * INV_SQRT2;
  const nz = (m[2]! + m[10]!) * INV_SQRT2;
  return [quantizeUnitSign(nx), quantizeUnitSign(ny), quantizeUnitSign(nz)];
}

/**
 * Computes the canonical Euler XYZ rotation of a prism after applying optional X/Z mirror
 * followed by right-handed Y-axis rotation (0 | 90 | 180 | 270 degrees).
 */
export function transformPrismRotation(
  rotation: AssetRotation,
  transform: { readonly mirror?: 'x' | 'z'; readonly rotateY?: RightAngleDegrees }
): AssetRotation {
  let [nx, ny, nz] = getPrismHypotenuseNormalSign(rotation);
  if (transform.mirror === 'x') {
    nx = (nx === 0 ? 0 : (-nx as -1 | 1));
  } else if (transform.mirror === 'z') {
    nz = (nz === 0 ? 0 : (-nz as -1 | 1));
  }

  const rotY = transform.rotateY ?? 0;
  let rx = nx;
  let rz = nz;
  if (rotY === 90) {
    rx = nz;
    rz = nx === 0 ? 0 : (-nx as -1 | 1);
  } else if (rotY === 180) {
    rx = nx === 0 ? 0 : (-nx as -1 | 1);
    rz = nz === 0 ? 0 : (-nz as -1 | 1);
  } else if (rotY === 270) {
    rx = nz === 0 ? 0 : (-nz as -1 | 1);
    rz = nx;
  }

  const resolved = HYP_SIGN_TO_ROTATION[`${rx},${ny},${rz}`];
  return resolved ? { x: resolved.x, y: resolved.y, z: resolved.z } : { ...rotation };
}

export interface IndexedMeshData {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly uvs: Float32Array;
  readonly indices: Uint16Array;
}

const INV_SQRT2 = Math.SQRT1_2;

/**
 * Generates raw flat-shaded geometry data for a right-isosceles triangular prism
 * fitting inside [-0.5, +0.5]^3 at rotation (0, 0, 0):
 * - Top (Y = +0.5) & Bottom (Y = -0.5): right triangle with vertices (-0.5,-0.5), (+0.5,-0.5), (-0.5,+0.5) in XZ
 * - Legs = 1 unit, hypotenuse = sqrt(2) unit, height (Y) = 1 unit
 * - 5 separate faces, 18 vertices, 8 triangles, outward CCW winding (right-handed Y-up)
 * - Side UVs map [0,1]x[0,1]; cap UVs map the corresponding half of [0,1]x[0,1] without distortion.
 *
 * Shared between ThreeViewport (three/webgpu) and GlbExporter (three) to guarantee identical shape & orientation.
 */
export function buildPrismMeshData(): IndexedMeshData {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pushTri = (
    a: readonly [number, number, number],
    b: readonly [number, number, number],
    c: readonly [number, number, number],
    n: readonly [number, number, number],
    ua: readonly [number, number],
    ub: readonly [number, number],
    uc: readonly [number, number]
  ) => {
    const base = positions.length / 3;
    positions.push(...a, ...b, ...c);
    normals.push(...n, ...n, ...n);
    uvs.push(...ua, ...ub, ...uc);
    indices.push(base, base + 1, base + 2);
  };

  const pushQuad = (
    a: readonly [number, number, number],
    b: readonly [number, number, number],
    c: readonly [number, number, number],
    d: readonly [number, number, number],
    n: readonly [number, number, number]
  ) => {
    const base = positions.length / 3;
    positions.push(...a, ...b, ...c, ...d);
    normals.push(...n, ...n, ...n, ...n);
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  // Top face (Y = +0.5, normal +Y): CCW viewed from +Y
  // (-0.5, +0.5, -0.5) -> (-0.5, +0.5, +0.5) -> (+0.5, +0.5, -0.5)
  pushTri(
    [-0.5, 0.5, -0.5],
    [-0.5, 0.5, 0.5],
    [0.5, 0.5, -0.5],
    [0, 1, 0],
    [0, 1],
    [0, 0],
    [1, 1]
  );

  // Bottom face (Y = -0.5, normal -Y): CCW viewed from -Y
  // (-0.5, -0.5, -0.5) -> (+0.5, -0.5, -0.5) -> (-0.5, -0.5, +0.5)
  pushTri(
    [-0.5, -0.5, -0.5],
    [0.5, -0.5, -0.5],
    [-0.5, -0.5, 0.5],
    [0, -1, 0],
    [0, 1],
    [1, 1],
    [0, 0]
  );

  // Back face (Z = -0.5, 1x1, normal -Z): CCW viewed from -Z
  pushQuad(
    [0.5, -0.5, -0.5],
    [-0.5, -0.5, -0.5],
    [-0.5, 0.5, -0.5],
    [0.5, 0.5, -0.5],
    [0, 0, -1]
  );

  // Left face (X = -0.5, 1x1, normal -X): CCW viewed from -X
  pushQuad(
    [-0.5, -0.5, -0.5],
    [-0.5, -0.5, 0.5],
    [-0.5, 0.5, 0.5],
    [-0.5, 0.5, -0.5],
    [-1, 0, 0]
  );

  // Hypotenuse face (sqrt(2)x1, normal (+1/sqrt2, 0, +1/sqrt2)): CCW viewed from (+1,0,+1)
  pushQuad(
    [-0.5, -0.5, 0.5],
    [0.5, -0.5, -0.5],
    [0.5, 0.5, -0.5],
    [-0.5, 0.5, 0.5],
    [INV_SQRT2, 0, INV_SQRT2]
  );

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    indices: new Uint16Array(indices)
  };
}

/**
 * Generates raw flat-shaded unit cube geometry data fitting inside [-0.5, +0.5]^3.
 */
export function buildUnitCubeMeshData(): IndexedMeshData {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pushFace = (
    a: readonly [number, number, number],
    b: readonly [number, number, number],
    c: readonly [number, number, number],
    d: readonly [number, number, number],
    n: readonly [number, number, number]
  ) => {
    const base = positions.length / 3;
    positions.push(...a, ...b, ...c, ...d);
    normals.push(...n, ...n, ...n, ...n);
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  // +X
  pushFace([0.5, -0.5, 0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5], [1, 0, 0]);
  // -X
  pushFace([-0.5, -0.5, -0.5], [-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5], [-1, 0, 0]);
  // +Y
  pushFace([-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5], [0, 1, 0]);
  // -Y
  pushFace([-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5], [-0.5, -0.5, 0.5], [0, -1, 0]);
  // +Z
  pushFace([-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5], [0, 0, 1]);
  // -Z
  pushFace([0.5, -0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5], [0, 0, -1]);

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    indices: new Uint16Array(indices)
  };
}

export function getAssetMeshData(shape: AssetShape): IndexedMeshData {
  return shape === 'prism' ? buildPrismMeshData() : buildUnitCubeMeshData();
}

export function degreesToRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Computes a column-major 4x4 matrix corresponding to THREE.Matrix4.compose(
 *   (coord.x + 0.5, coord.y + 0.5, coord.z + 0.5),
 *   Euler(rad(rx), rad(ry), rad(rz), 'XYZ'),
 *   (1, 1, 1)
 * ).
 * Guarantees exact orientation parity between ThreeViewport (three/webgpu) and GlbExporter (three).
 */
export function computeCellTransformMatrix(
  coord: GridCoord,
  rotation: AssetRotation
): Float32Array {
  const rx = degreesToRadians(rotation.x);
  const ry = degreesToRadians(rotation.y);
  const rz = degreesToRadians(rotation.z);

  const a = Math.cos(rx);
  const b = Math.sin(rx);
  const c = Math.cos(ry);
  const d = Math.sin(ry);
  const e = Math.cos(rz);
  const f = Math.sin(rz);

  // Matches THREE.Matrix4.makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ'))
  const ae = a * e;
  const af = a * f;
  const be = b * e;
  const bf = b * f;

  const m = new Float32Array(16);
  m[0] = c * e;
  m[1] = af + be * d;
  m[2] = bf - ae * d;
  m[3] = 0;

  m[4] = -c * f;
  m[5] = ae - bf * d;
  m[6] = be + af * d;
  m[7] = 0;

  m[8] = d;
  m[9] = -b * c;
  m[10] = a * c;
  m[11] = 0;

  m[12] = coord.x + 0.5;
  m[13] = coord.y + 0.5;
  m[14] = coord.z + 0.5;
  m[15] = 1;
  return m;
}
