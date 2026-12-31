// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import {
  applyViewportCanvasStyle,
  computeFrameBoundsCamera,
  DEFAULT_CAMERA_FOV,
  snapAxisCoord
} from '../src/viewport/three-viewport.ts';

describe('snapAxisCoord boundary snapping (REV-F006)', () => {
  it('absorbs floating-point noise at 0 and preserves the upper-bound cell maxVal - 1', () => {
    expect(snapAxisCoord(-0.00005, 16)).toBe(0);
    expect(snapAxisCoord(0, 16)).toBe(0);
    expect(snapAxisCoord(15.99995, 16)).toBe(15);
    expect(snapAxisCoord(16.00005, 16)).toBe(15);
    expect(snapAxisCoord(-0.01, 16)).toBeNull();
    expect(snapAxisCoord(16.01, 16)).toBeNull();
    expect(snapAxisCoord(Number.NaN, 16)).toBeNull();
  });
});

describe('applyViewportCanvasStyle (BUG-001)', () => {
  it('constrains canvas layout to 100% block size regardless of backing HiDPI buffer size', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1600;
    canvas.height = 1200;

    applyViewportCanvasStyle(canvas);

    expect(canvas.style.display).toBe('block');
    expect(canvas.style.width).toBe('100%');
    expect(canvas.style.height).toBe('100%');
  });
});

describe('computeFrameBoundsCamera (v1.2.0)', () => {
  it('centers target on voxel box center and scales distance with padding and fov', () => {
    const cam1 = computeFrameBoundsCamera({
      min: { x: 2, y: 1, z: 4 },
      max: { x: 6, y: 5, z: 8 },
      direction: 'front',
      padding: 1.2,
      fov: DEFAULT_CAMERA_FOV,
      aspect: 4 / 3
    });
    expect(cam1.target).toEqual({ x: 4.5, y: 3.5, z: 6.5 });
    expect(cam1.fov).toBe(DEFAULT_CAMERA_FOV);
    expect(cam1.position.z).toBeGreaterThan(cam1.target.z);

    const cam2 = computeFrameBoundsCamera({
      min: { x: 2, y: 1, z: 4 },
      max: { x: 6, y: 5, z: 8 },
      direction: 'front',
      padding: 2.0,
      fov: DEFAULT_CAMERA_FOV,
      aspect: 4 / 3
    });
    expect(cam2.position.z - cam2.target.z).toBeGreaterThan(cam1.position.z - cam1.target.z);

    const camWide = computeFrameBoundsCamera({
      min: { x: 2, y: 1, z: 4 },
      max: { x: 6, y: 5, z: 8 },
      direction: { x: 1, y: 0, z: 0 },
      padding: 1.2,
      fov: 90,
      aspect: 1
    });
    expect(camWide.position.x).toBeGreaterThan(camWide.target.x);
    expect(camWide.position.y).toBeCloseTo(camWide.target.y, 5);
    expect(camWide.position.z).toBeCloseTo(camWide.target.z, 5);
  });
});
