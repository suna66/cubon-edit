// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { applyViewportCanvasStyle, snapAxisCoord } from '../src/viewport/three-viewport.ts';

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
