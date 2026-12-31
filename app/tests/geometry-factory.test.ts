import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { RIGHT_ANGLE_DEGREES } from '../src/model/types.ts';
import {
  buildPrismMeshData,
  buildUnitCubeMeshData,
  computeCellTransformMatrix,
  degreesToRadians,
  PRISM_ORIENTATIONS,
  resolvePrismOrientation,
  transformPrismRotation,
  type PrismOrientation
} from '../src/viewport/geometry-factory.ts';

describe('geometry-factory (CHG-0007, ADR-0006)', () => {
  it('builds a flat-shaded right-isosceles triangular prism inside [-0.5, +0.5]^3 with outward unit normals and [0,1] UVs', () => {
    const prism = buildPrismMeshData();
    expect(prism.positions.length / 3).toBe(18);
    expect(prism.normals.length / 3).toBe(18);
    expect(prism.uvs.length / 2).toBe(18);
    expect(prism.indices.length).toBe(24); // 8 triangles

    for (let i = 0; i < prism.positions.length; i += 1) {
      expect(prism.positions[i]!).toBeGreaterThanOrEqual(-0.5);
      expect(prism.positions[i]!).toBeLessThanOrEqual(0.5);
    }

    for (let i = 0; i < prism.uvs.length; i += 1) {
      expect(prism.uvs[i]!).toBeGreaterThanOrEqual(0);
      expect(prism.uvs[i]!).toBeLessThanOrEqual(1);
    }

    for (let v = 0; v < 18; v += 1) {
      const nx = prism.normals[v * 3]!;
      const ny = prism.normals[v * 3 + 1]!;
      const nz = prism.normals[v * 3 + 2]!;
      const len = Math.hypot(nx, ny, nz);
      expect(len).toBeCloseTo(1, 5);
    }

    // Check triangle winding agrees with declared outward normal
    const pA = new THREE.Vector3();
    const pB = new THREE.Vector3();
    const pC = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    const faceN = new THREE.Vector3();
    const declaredN = new THREE.Vector3();
    for (let t = 0; t < prism.indices.length; t += 3) {
      const ia = prism.indices[t]!;
      const ib = prism.indices[t + 1]!;
      const ic = prism.indices[t + 2]!;
      pA.fromArray(prism.positions, ia * 3);
      pB.fromArray(prism.positions, ib * 3);
      pC.fromArray(prism.positions, ic * 3);
      ab.subVectors(pB, pA);
      ac.subVectors(pC, pA);
      faceN.crossVectors(ab, ac).normalize();
      declaredN.fromArray(prism.normals, ia * 3);
      expect(faceN.dot(declaredN)).toBeCloseTo(1, 5);
    }
  });

  it('builds a unit cube with 24 vertices and 12 triangles inside [-0.5, +0.5]^3', () => {
    const cube = buildUnitCubeMeshData();
    expect(cube.positions.length / 3).toBe(24);
    expect(cube.indices.length).toBe(36);
  });

  it('matches THREE.Matrix4 Euler XYZ rotation + cell-center translation exactly', () => {
    const coord = { x: 3, y: 5, z: 7 };
    const threeMat = new THREE.Matrix4();
    const pos = new THREE.Vector3(coord.x + 0.5, coord.y + 0.5, coord.z + 0.5);
    const scale = new THREE.Vector3(1, 1, 1);
    const quat = new THREE.Quaternion();

    for (const rx of RIGHT_ANGLE_DEGREES) {
      for (const ry of RIGHT_ANGLE_DEGREES) {
        for (const rz of RIGHT_ANGLE_DEGREES) {
          const actual = computeCellTransformMatrix(coord, { x: rx, y: ry, z: rz });
          const euler = new THREE.Euler(
            degreesToRadians(rx),
            degreesToRadians(ry),
            degreesToRadians(rz),
            'XYZ'
          );
          quat.setFromEuler(euler);
          threeMat.compose(pos, quat, scale);

          for (let i = 0; i < 16; i += 1) {
            expect(actual[i]!).toBeCloseTo(threeMat.elements[i]!, 5);
          }
        }
      }
    }
  });

  it('matches documented prism rotation quick-reference normals for all 4 corners and 4 roof/ramp slopes', () => {
    const INV_SQRT2 = Math.SQRT1_2;
    const baseHyp = new THREE.Vector3(INV_SQRT2, 0, INV_SQRT2);
    const cases: {
      readonly rotation: { readonly x: 0 | 90 | 180 | 270; readonly y: 0 | 90 | 180 | 270; readonly z: 0 | 90 | 180 | 270 };
      readonly expectedHyp: readonly [number, number, number];
    }[] = [
      // 4 vertical corners
      { rotation: { x: 0, y: 0, z: 0 }, expectedHyp: [INV_SQRT2, 0, INV_SQRT2] },
      { rotation: { x: 0, y: 90, z: 0 }, expectedHyp: [INV_SQRT2, 0, -INV_SQRT2] },
      { rotation: { x: 0, y: 180, z: 0 }, expectedHyp: [-INV_SQRT2, 0, -INV_SQRT2] },
      { rotation: { x: 0, y: 270, z: 0 }, expectedHyp: [-INV_SQRT2, 0, INV_SQRT2] },
      // 4 upright roof/ramp slopes
      { rotation: { x: 0, y: 0, z: 90 }, expectedHyp: [0, INV_SQRT2, INV_SQRT2] },
      { rotation: { x: 0, y: 180, z: 90 }, expectedHyp: [0, INV_SQRT2, -INV_SQRT2] },
      { rotation: { x: 270, y: 0, z: 0 }, expectedHyp: [INV_SQRT2, INV_SQRT2, 0] },
      { rotation: { x: 90, y: 180, z: 0 }, expectedHyp: [-INV_SQRT2, INV_SQRT2, 0] }
    ];

    for (const c of cases) {
      const m = new THREE.Matrix4().fromArray(
        computeCellTransformMatrix({ x: 0, y: 0, z: 0 }, c.rotation)
      );
      const rotOnly = new THREE.Matrix3().setFromMatrix4(m);
      const actual = baseHyp.clone().applyMatrix3(rotOnly);
      expect(actual.x).toBeCloseTo(c.expectedHyp[0], 5);
      expect(actual.y).toBeCloseTo(c.expectedHyp[1], 5);
      expect(actual.z).toBeCloseTo(c.expectedHyp[2], 5);
    }
  });

  it('resolves all 12 semantic prismOrientation presets to exact outward hypotenuse normals', () => {
    const S = Math.SQRT1_2;
    const baseHyp = new THREE.Vector3(S, 0, S);
    const expected: Record<PrismOrientation, readonly [number, number, number]> = {
      'corner+x+z': [S, 0, S],
      'corner+x-z': [S, 0, -S],
      'corner-x-z': [-S, 0, -S],
      'corner-x+z': [-S, 0, S],
      'slope+z': [0, S, S],
      'slope-z': [0, S, -S],
      'slope+x': [S, S, 0],
      'slope-x': [-S, S, 0],
      'invertedSlope+z': [0, -S, S],
      'invertedSlope-z': [0, -S, -S],
      'invertedSlope+x': [S, -S, 0],
      'invertedSlope-x': [-S, -S, 0]
    };

    expect(PRISM_ORIENTATIONS).toHaveLength(12);
    for (const orientation of PRISM_ORIENTATIONS) {
      const rot = resolvePrismOrientation(orientation);
      const m = new THREE.Matrix4().fromArray(computeCellTransformMatrix({ x: 0, y: 0, z: 0 }, rot));
      const rotOnly = new THREE.Matrix3().setFromMatrix4(m);
      const actual = baseHyp.clone().applyMatrix3(rotOnly);
      const exp = expected[orientation];
      expect(actual.x).toBeCloseTo(exp[0], 5);
      expect(actual.y).toBeCloseTo(exp[1], 5);
      expect(actual.z).toBeCloseTo(exp[2], 5);
    }
  });

  it('transforms prism rotations accurately under mirror x/z and rotateY 0/90/180/270', () => {
    const S = Math.SQRT1_2;
    const baseHyp = new THREE.Vector3(S, 0, S);
    const getHyp = (rot: { x: 0 | 90 | 180 | 270; y: 0 | 90 | 180 | 270; z: 0 | 90 | 180 | 270 }) => {
      const m = new THREE.Matrix4().fromArray(computeCellTransformMatrix({ x: 0, y: 0, z: 0 }, rot));
      return baseHyp.clone().applyMatrix3(new THREE.Matrix3().setFromMatrix4(m));
    };

    for (const orientation of PRISM_ORIENTATIONS) {
      const srcRot = resolvePrismOrientation(orientation);
      const srcHyp = getHyp(srcRot);
      for (const mirror of [undefined, 'x', 'z'] as const) {
        for (const rotateY of [0, 90, 180, 270] as const) {
          const dstRot = transformPrismRotation(srcRot, { mirror, rotateY });
          const dstHyp = getHyp(dstRot);

          // Manually mirror then rotateY the hypotenuse normal
          let nx = srcHyp.x;
          const ny = srcHyp.y;
          let nz = srcHyp.z;
          if (mirror === 'x') nx = -nx;
          if (mirror === 'z') nz = -nz;
          const rad = degreesToRadians(rotateY);
          const cos = Math.cos(rad);
          const sin = Math.sin(rad);
          const expX = nx * cos + nz * sin;
          const expZ = -nx * sin + nz * cos;

          expect(dstHyp.x).toBeCloseTo(expX, 5);
          expect(dstHyp.y).toBeCloseTo(ny, 5);
          expect(dstHyp.z).toBeCloseTo(expZ, 5);
        }
      }
    }
  });
});
