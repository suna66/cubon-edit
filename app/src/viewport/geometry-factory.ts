import type { AssetRotation, AssetShape, GridCoord } from '../model/types.ts';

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
