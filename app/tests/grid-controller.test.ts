import { describe, expect, it } from 'vitest';
import { GridController } from '../src/core/grid-controller.ts';

describe('GridController', () => {
  it('moves along normal axis for XZ (Y), XY (Z), YZ (X) and clamps within 0..maxSize-1 (AC-006, AC-007)', () => {
    const ctrl = new GridController({ x: 3, y: 4, z: 2 });

    expect(ctrl.getGridState()).toEqual({ plane: 'XZ', offset: 0 });
    expect(ctrl.getGridState()).toBe(ctrl.getGridState());
    expect(ctrl.moveOffset(-1)).toBe(false);
    expect(ctrl.getGridState().offset).toBe(0);

    expect(ctrl.moveOffset(1)).toBe(true);
    expect(ctrl.moveOffset(1)).toBe(true);
    expect(ctrl.moveOffset(1)).toBe(true);
    expect(ctrl.getGridState().offset).toBe(3); // maxY - 1 = 3
    expect(ctrl.moveOffset(1)).toBe(false);

    ctrl.setPlane('XY'); // normal Z, maxZ = 2 -> valid 0..1
    expect(ctrl.getGridState()).toEqual({ plane: 'XY', offset: 0 });
    expect(ctrl.moveOffset(1)).toBe(true);
    expect(ctrl.moveOffset(1)).toBe(false);
    expect(ctrl.getGridState().offset).toBe(1);

    ctrl.setPlane('YZ'); // normal X, maxX = 3 -> valid 0..2
    expect(ctrl.moveOffset(1)).toBe(true);
    expect(ctrl.moveOffset(1)).toBe(true);
    expect(ctrl.moveOffset(1)).toBe(false);
    expect(ctrl.getGridState().offset).toBe(2);

    // Switching back remembers XZ's offset
    ctrl.setPlane('XZ');
    expect(ctrl.getGridState()).toEqual({ plane: 'XZ', offset: 3 });
  });

  it('resets plane and offset when project size changes', () => {
    const ctrl = new GridController({ x: 16, y: 16, z: 16 });
    ctrl.setPlane('XY');
    ctrl.moveOffset(1);
    ctrl.resetForProjectSize({ x: 8, y: 8, z: 8 });
    expect(ctrl.getGridState()).toEqual({ plane: 'XZ', offset: 0 });
    expect(ctrl.getMaxSize()).toEqual({ x: 8, y: 8, z: 8 });
  });
});
