import { describe, expect, it } from 'vitest';
import { EditorStore } from '../src/core/editor-store.ts';
import { GridController } from '../src/core/grid-controller.ts';
import { supercoverLine2D, ToolEngine } from '../src/core/tool-engine.ts';
import { TextureAssetManager, type TextureUrlAdapter } from '../src/model/texture-manager.ts';
import { DEFAULT_LAYER_ID, toCoordKey } from '../src/model/types.ts';

function setup(size = { x: 8, y: 8, z: 8 }) {
  const adapter: TextureUrlAdapter = {
    createObjectUrl: () => 'blob:mock',
    revokeObjectUrl: () => {},
    verifyImageDecode: async () => true
  };
  const texMgr = new TextureAssetManager(adapter);
  const store = new EditorStore(texMgr, undefined, size);
  const grid = new GridController(size);
  const tools = new ToolEngine(store, grid);
  return { store, grid, tools };
}

describe('ToolEngine', () => {
  it('supercoverLine2D covers diagonal drags without gaps', () => {
    const line = supercoverLine2D(0, 0, 3, 2);
    expect(line[0]).toEqual([0, 0]);
    expect(line[line.length - 1]).toEqual([3, 2]);
    expect(line.length).toBeGreaterThanOrEqual(4);
  });

  it('Brush places cubes, interpolates continuous drags, overwrites existing cubes, and records 1 undo step (AC-005, AC-011, AC-012, AC-016)', () => {
    const { store, tools } = setup();
    const assetA = store.getSnapshot().selectedAssetId!;
    const assetB = store.addAsset();

    store.selectAsset(assetA);
    tools.setActiveTool('brush');
    tools.onPointerDown({ x: 0, y: 0, z: 0 }, null);
    tools.onPointerMove({ x: 3, y: 0, z: 0 }, null);
    tools.onPointerUp();

    for (let x = 0; x <= 3; x += 1) {
      expect(store.getSnapshot().cubes.get(toCoordKey({ x, y: 0, z: 0 }))).toBe(assetA);
    }

    // Overwrite cell (1,0,0) with assetB
    store.selectAsset(assetB);
    tools.onPointerDown({ x: 1, y: 0, z: 0 }, null);
    tools.onPointerUp();
    expect(store.getSnapshot().cubes.get(toCoordKey({ x: 1, y: 0, z: 0 }))).toBe(assetB);

    // Undo restores assetA at (1,0,0)
    expect(store.undo()).toBe(true);
    expect(store.getSnapshot().cubes.get(toCoordKey({ x: 1, y: 0, z: 0 }))).toBe(assetA);

    // Undo reverts the entire continuous drag stroke at once
    expect(store.undo()).toBe(true);
    expect(store.getSnapshot().cubes.size).toBe(0);
  });

  it('Bucket fills 4-connected empty cells on current slice only and ignores occupied start cells (AC-013)', () => {
    const { store, grid, tools } = setup({ x: 5, y: 3, z: 5 });
    const wallAsset = store.getSnapshot().selectedAssetId!;
    const fillAsset = store.addAsset();

    // Build a 3x3 enclosed ring around (2,0,2) at y=0
    store.selectAsset(wallAsset);
    tools.setActiveTool('brush');
    const ring: Array<[number, number]> = [
      [1, 1], [2, 1], [3, 1],
      [1, 2],         [3, 2],
      [1, 3], [2, 3], [3, 3]
    ];
    for (const [x, z] of ring) {
      tools.onPointerDown({ x, y: 0, z }, null);
      tools.onPointerUp();
    }

    // Clicking an occupied wall cell with Bucket must do nothing
    store.selectAsset(fillAsset);
    tools.setActiveTool('bucket');
    tools.onPointerDown({ x: 1, y: 0, z: 1 }, null);
    expect(store.getSnapshot().cubes.get(toCoordKey({ x: 1, y: 0, z: 1 }))).toBe(wallAsset);

    // Clicking inside empty (2,0,2) fills only that enclosed 1 cell, not outside cells or y=1
    tools.onPointerDown({ x: 2, y: 0, z: 2 }, null);
    expect(store.getSnapshot().cubes.get(toCoordKey({ x: 2, y: 0, z: 2 }))).toBe(fillAsset);
    expect(store.getSnapshot().cubes.has(toCoordKey({ x: 0, y: 0, z: 0 }))).toBe(false);
    expect(store.getSnapshot().cubes.has(toCoordKey({ x: 2, y: 1, z: 2 }))).toBe(false);

    // Verify grid move + bucket fills entire y=1 slice (25 cells)
    grid.moveOffset(1);
    tools.onPointerDown({ x: 0, y: 1, z: 0 }, null);
    let y1Count = 0;
    for (const key of store.getSnapshot().cubes.keys()) {
      if (key.endsWith(',1,0') || key.includes(',1,')) {
        y1Count += 1;
      }
    }
    expect(y1Count).toBe(25);
  });

  it('Eraser removes cubes only on the active grid slice and Pick selects then switches to Brush (AC-009, AC-014)', () => {
    const { store, grid, tools } = setup();
    const assetA = store.getSnapshot().selectedAssetId!;
    const assetB = store.addAsset();

    store.selectAsset(assetA);
    tools.setActiveTool('brush');
    tools.onPointerDown({ x: 0, y: 0, z: 0 }, null);
    tools.onPointerMove({ x: 2, y: 0, z: 0 }, null);
    tools.onPointerUp();

    // Place a cube on another slice (y = 1)
    grid.moveOffset(1);
    tools.onPointerDown({ x: 0, y: 1, z: 0 }, null);
    tools.onPointerUp();
    grid.moveOffset(-1); // Back to y = 0

    // Switch selection to assetB, Pick empty space stays in Pick, Pick cube switches to Brush
    store.selectAsset(assetB);
    tools.setActiveTool('pick');
    tools.onPointerDown(null, null);
    expect(store.getSnapshot().selectedAssetId).toBe(assetB);
    expect(store.getSnapshot().activeTool).toBe('pick');

    tools.onPointerDown(null, { layerId: DEFAULT_LAYER_ID, coord: { x: 1, y: 0, z: 0 } });
    expect(store.getSnapshot().selectedAssetId).toBe(assetA);
    expect(store.getSnapshot().activeTool).toBe('brush');

    // Erase cubes at y=0 ((0,0,0) and (1,0,0)), while off-grid cube at (0,1,0) must NOT be deleted
    tools.setActiveTool('eraser');
    tools.onPointerDown(null, { layerId: DEFAULT_LAYER_ID, coord: { x: 0, y: 0, z: 0 } });
    tools.onPointerMove(null, { layerId: DEFAULT_LAYER_ID, coord: { x: 0, y: 1, z: 0 } });
    tools.onPointerMove(null, { layerId: DEFAULT_LAYER_ID, coord: { x: 1, y: 0, z: 0 } });
    tools.onPointerUp();

    expect(store.getSnapshot().cubes.has(toCoordKey({ x: 0, y: 0, z: 0 }))).toBe(false);
    expect(store.getSnapshot().cubes.has(toCoordKey({ x: 1, y: 0, z: 0 }))).toBe(false);
    expect(store.getSnapshot().cubes.has(toCoordKey({ x: 2, y: 0, z: 0 }))).toBe(true);
    expect(store.getSnapshot().cubes.has(toCoordKey({ x: 0, y: 1, z: 0 }))).toBe(true);
  });

  it('fills a full 64x64 slice via Bucket well within 100ms (NFR-001)', () => {
    const { store, tools } = setup({ x: 64, y: 64, z: 64 });
    tools.setActiveTool('bucket');

    const start = performance.now();
    tools.onPointerDown({ x: 0, y: 0, z: 0 }, null);
    const elapsedMs = performance.now() - start;

    expect(store.getSnapshot().cubes.size).toBe(4096);
    expect(elapsedMs).toBeLessThan(100);
  });

  it('supports overlapping cubes across layers, isolates Bucket/Eraser to active layer, allows Pick on inactive visible layers, and blocks edits on hidden layers (CHG-0006)', () => {
    const { store, tools } = setup({ x: 4, y: 4, z: 4 });
    const assetA = store.getSnapshot().selectedAssetId!;
    const assetB = store.addAsset();
    let blockedCount = 0;
    tools.setHiddenLayerBlockedHandler(() => {
      blockedCount += 1;
    });

    // Place assetA at (1,0,1) on Layer 1
    store.selectAsset(assetA);
    tools.setActiveTool('brush');
    tools.onPointerDown({ x: 1, y: 0, z: 1 }, null);
    tools.onPointerUp();

    // Add Layer 2 (becomes active) and place assetB at the SAME coordinate (1,0,1)
    const layer2Id = store.addLayer();
    store.selectAsset(assetB);
    tools.onPointerDown({ x: 1, y: 0, z: 1 }, null);
    tools.onPointerUp();

    const key = toCoordKey({ x: 1, y: 0, z: 1 });
    expect(store.getSnapshot().layerCubes.get(DEFAULT_LAYER_ID)?.get(key)).toBe(assetA);
    expect(store.getSnapshot().layerCubes.get(layer2Id)?.get(key)).toBe(assetB);

    // Eraser targeting Layer 1 hit while Layer 2 is active must NOT erase Layer 1
    tools.setActiveTool('eraser');
    tools.onPointerDown(null, { layerId: DEFAULT_LAYER_ID, coord: { x: 1, y: 0, z: 1 } });
    tools.onPointerUp();
    expect(store.getSnapshot().layerCubes.get(DEFAULT_LAYER_ID)?.get(key)).toBe(assetA);

    // Pick hitting visible inactive Layer 1 selects assetA and switches to Brush
    tools.setActiveTool('pick');
    tools.onPointerDown(null, { layerId: DEFAULT_LAYER_ID, coord: { x: 1, y: 0, z: 1 } });
    expect(store.getSnapshot().selectedAssetId).toBe(assetA);
    expect(store.getSnapshot().activeTool).toBe('brush');

    // Bucket on Layer 2 treats only Layer 2 cubes as walls (fills 15 empty cells on Layer 2)
    tools.setActiveTool('bucket');
    tools.onPointerDown({ x: 0, y: 0, z: 0 }, null);
    expect(store.getSnapshot().layerCubes.get(layer2Id)?.size).toBe(16);

    // Hiding active Layer 2 blocks Brush/Bucket/Eraser edits with warning callback
    store.toggleLayerVisibility(layer2Id);
    tools.setActiveTool('brush');
    tools.onPointerDown({ x: 2, y: 0, z: 2 }, null);
    tools.onPointerUp();
    tools.setActiveTool('bucket');
    tools.onPointerDown({ x: 2, y: 0, z: 2 }, null);
    tools.setActiveTool('eraser');
    tools.onPointerDown(null, { layerId: layer2Id, coord: { x: 1, y: 0, z: 1 } });
    tools.onPointerUp();
    expect(blockedCount).toBe(3);
  });
});
