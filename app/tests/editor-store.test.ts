import { describe, expect, it, vi } from 'vitest';
import { EditorStore } from '../src/core/editor-store.ts';
import { BatchCubeChangeCommand } from '../src/core/commands.ts';
import { TextureAssetManager, type TextureUrlAdapter } from '../src/model/texture-manager.ts';
import {
  DEFAULT_LAYER_ID,
  DEFAULT_LAYER_NAME,
  MAX_ASSET_KEY_LENGTH,
  toCoordKey
} from '../src/model/types.ts';

function createMockTextureManager() {
  let seq = 1;
  const revoked: string[] = [];
  const adapter: TextureUrlAdapter = {
    createObjectUrl: () => `blob:mock-${seq++}`,
    revokeObjectUrl: (url) => revoked.push(url),
    verifyImageDecode: async () => true
  };
  return { manager: new TextureAssetManager(adapter), revoked };
}

describe('EditorStore', () => {
  it('initializes with default 16x16x16 project and one selected asset (AC-001)', () => {
    const { manager } = createMockTextureManager();
    const store = new EditorStore(manager);
    const snap = store.getSnapshot();

    expect(snap.maxSize).toEqual({ x: 16, y: 16, z: 16 });
    expect(snap.assets).toHaveLength(1);
    expect(snap.selectedAssetId).toBe(snap.assets[0]!.id);
    expect(snap.cubes.size).toBe(0);
    expect(snap.canUndo).toBe(false);
    expect(snap.canRedo).toBe(false);
    // Reference stability required by React useSyncExternalStore
    expect(store.getSnapshot()).toBe(snap);
  });

  it('creates new project for valid dimensions and rejects invalid sizes (AC-002, AC-003)', () => {
    const { manager } = createMockTextureManager();
    const store = new EditorStore(manager);

    const invalid = store.createNewProject({ x: 0, y: 65, z: 1.5 });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.errors.x).toBeDefined();
      expect(invalid.errors.y).toBeDefined();
      expect(invalid.errors.z).toBeDefined();
    }
    expect(store.getSnapshot().maxSize).toEqual({ x: 16, y: 16, z: 16 });

    const valid = store.createNewProject({ x: 32, y: 16, z: 64 });
    expect(valid.ok).toBe(true);
    expect(store.getSnapshot().maxSize).toEqual({ x: 32, y: 16, z: 64 });
  });

  it('adds, updates, and deletes in-use assets with cascaded cube removal and undo/redo (AC-008, AC-009, AC-016)', () => {
    const { manager } = createMockTextureManager();
    const store = new EditorStore(manager);
    const secondId = store.addAsset();
    store.selectAsset(secondId);

    store.updateAsset(secondId, { color: 'FF00AA', opacity: 150, name: 'Glass' });
    const updated = store.getSelectedAsset();
    expect(updated?.color).toBe('#ff00aa');
    expect(updated?.opacity).toBe(100);
    expect(updated?.name).toBe('Glass');

    const c1 = { x: 1, y: 0, z: 2 };
    store.executeCommand(
      new BatchCubeChangeCommand('Place', [
        {
          layerId: DEFAULT_LAYER_ID,
          key: toCoordKey(c1),
          coord: c1,
          prevAssetId: null,
          nextAssetId: secondId
        }
      ])
    );
    expect(store.countCubesUsingAsset(secondId)).toBe(1);

    store.deleteAsset(secondId);
    expect(store.getSnapshot().assets.some((a) => a.id === secondId)).toBe(false);
    expect(store.getSnapshot().cubes.has(toCoordKey(c1))).toBe(false);

    expect(store.undo()).toBe(true);
    expect(store.getSnapshot().assets.some((a) => a.id === secondId)).toBe(true);
    expect(store.getSnapshot().cubes.get(toCoordKey(c1))).toBe(secondId);

    expect(store.redo()).toBe(true);
    expect(store.getSnapshot().assets.some((a) => a.id === secondId)).toBe(false);
    expect(store.getSnapshot().cubes.has(toCoordKey(c1))).toBe(false);
  });

  it('evicts oldest undo commands beyond 50 entries and disposes them', () => {
    const { manager } = createMockTextureManager();
    const store = new EditorStore(manager);
    const firstDispose = vi.fn();

    for (let i = 0; i < 51; i += 1) {
      store.executeCommand({
        label: `cmd-${i}`,
        execute: () => ({
          cubeDiffs: [],
          assetsChanged: false,
          materialChangedAssetIds: [],
          removedAssetIds: []
        }),
        undo: () => ({
          cubeDiffs: [],
          assetsChanged: false,
          materialChangedAssetIds: [],
          removedAssetIds: []
        }),
        dispose: i === 0 ? firstDispose : undefined
      });
    }

    expect(firstDispose).toHaveBeenCalledTimes(1);
  });

  it('initializes and updates custom keys (key0-key5) with sanitization and undo/redo (FR-016, AC-018)', () => {
    const { manager } = createMockTextureManager();
    const store = new EditorStore(manager);
    const asset = store.getSelectedAsset()!;

    expect(asset.keys).toEqual({
      key0: '',
      key1: '',
      key2: '',
      key3: '',
      key4: '',
      key5: ''
    });

    const longValue = `${'a'.repeat(120)}\n${'b'.repeat(20)}`;
    store.updateAsset(asset.id, {
      keys: {
        key0: 'ground',
        key3: longValue,
        key5: 'walkable'
      }
    });

    const updated = store.getSelectedAsset()!;
    expect(updated.keys.key0).toBe('ground');
    expect(updated.keys.key1).toBe('');
    expect(updated.keys.key3.length).toBe(MAX_ASSET_KEY_LENGTH);
    expect(updated.keys.key3.includes('\n')).toBe(false);
    expect(updated.keys.key5).toBe('walkable');
    expect(store.getSnapshot().canUndo).toBe(true);

    // Mutating the returned object must not mutate internal store state
    updated.keys.key0 = 'tampered';
    expect(store.getSelectedAsset()!.keys.key0).toBe('ground');

    // No-op update should not push another undo entry
    store.updateAsset(asset.id, { keys: { key0: 'ground' } });
    expect(store.undo()).toBe(true);
    expect(store.getSelectedAsset()!.keys.key0).toBe('');
    expect(store.getSnapshot().canUndo).toBe(false);

    // Redo restores custom keys
    expect(store.redo()).toBe(true);
    expect(store.getSelectedAsset()!.keys.key0).toBe('ground');
    expect(store.getSelectedAsset()!.keys.key5).toBe('walkable');

    // Empty string is allowed to clear a key
    store.updateAsset(asset.id, { keys: { key0: '' } });
    expect(store.getSelectedAsset()!.keys.key0).toBe('');

    // Delete + undo preserves custom keys on the restored asset
    const secondId = store.addAsset();
    store.updateAsset(secondId, { keys: { key2: 'hazard' } });
    store.deleteAsset(secondId);
    expect(store.undo()).toBe(true);
    const restored = store.getSnapshot().assets.find((a) => a.id === secondId)!;
    expect(restored.keys.key2).toBe('hazard');
  });

  it('tracks isDirty across edits, undo back to saved state, loadProject, and detached storage (CHG-0004)', () => {
    const { manager, revoked } = createMockTextureManager();
    const store = new EditorStore(manager);

    expect(store.getSnapshot().projectId).toBeNull();
    expect(store.getSnapshot().projectName).toBe('Untitled');
    expect(store.isDirty()).toBe(false);

    // Executing a command marks project dirty; undoing back to saved state clears isDirty
    const assetId = store.getSelectedAsset()!.id;
    store.updateAsset(assetId, { name: 'Stone' });
    expect(store.isDirty()).toBe(true);
    expect(store.undo()).toBe(true);
    expect(store.isDirty()).toBe(false);

    // Save marks current state clean and assigns projectId/name
    store.updateAsset(assetId, { name: 'Brick' });
    store.markSaved('proj-123', 'Castle Level', '2026-12-13T00:00:00.000Z');
    expect(store.isDirty()).toBe(false);
    expect(store.getSnapshot().projectId).toBe('proj-123');
    expect(store.getSnapshot().projectName).toBe('Castle Level');

    // Editing after save sets dirty; undoing past saved state into another branch stays dirty
    expect(store.undo()).toBe(true);
    expect(store.isDirty()).toBe(true);
    store.updateAsset(assetId, { name: 'Different Branch' });
    expect(store.isDirty()).toBe(true);

    // Loading a project clears history and releases old project textures safely
    store.loadProject({
      meta: { id: 'proj-999', name: 'Dungeon', updatedAt: '2026-12-13T01:00:00.000Z' },
      maxSize: { x: 8, y: 8, z: 8 },
      layers: [{ id: DEFAULT_LAYER_ID, name: DEFAULT_LAYER_NAME, visible: true }],
      assets: [
        {
          id: 'asset-5',
          name: 'Floor',
          color: '#223344',
          opacity: 100,
          texture: null,
          keys: { key0: 'floor', key1: '', key2: '', key3: '', key4: '', key5: '' },
          shape: 'cube',
          rotation: { x: 0, y: 0, z: 0 }
        }
      ],
      layerCubes: new Map([[DEFAULT_LAYER_ID, new Map([[toCoordKey({ x: 0, y: 0, z: 0 }), 'asset-5']])]])
    });

    expect(revoked).toEqual([]);
    expect(store.getSnapshot().canUndo).toBe(false);
    expect(store.getSnapshot().canRedo).toBe(false);
    expect(store.getSnapshot().projectName).toBe('Dungeon');
    expect(store.isDirty()).toBe(false);

    // Deleting current saved project from OPFS detaches it into unsaved memory state
    store.markDetachedFromStorage();
    expect(store.getSnapshot().projectId).toBeNull();
    expect(store.isDirty()).toBe(true);
  });

  it('supports layer CRUD, reorder, visibility, dimming toggle, last-layer guard, and undo/redo (CHG-0006)', () => {
    const { manager } = createMockTextureManager();
    const store = new EditorStore(manager);
    const assetA = store.getSnapshot().assets[0]!.id;

    // Starts with 1 default visible layer and dimming enabled
    expect(store.getSnapshot().layers).toHaveLength(1);
    expect(store.getSnapshot().layers[0]!.id).toBe(DEFAULT_LAYER_ID);
    expect(store.getSnapshot().dimInactiveLayers).toBe(true);

    // Last layer cannot be deleted
    expect(store.deleteLayer(DEFAULT_LAYER_ID)).toBe(false);
    expect(store.getSnapshot().layers).toHaveLength(1);

    // Add a second layer -> becomes active
    const layer2Id = store.addLayer();
    expect(store.getSnapshot().layers).toHaveLength(2);
    expect(store.getSnapshot().activeLayerId).toBe(layer2Id);

    // Rename layer 2 + Undo/Redo
    store.renameLayer(layer2Id, '  Props Layer  ');
    expect(store.getSnapshot().layers.find((l) => l.id === layer2Id)?.name).toBe('Props Layer');
    expect(store.undo()).toBe(true);
    expect(store.getSnapshot().layers.find((l) => l.id === layer2Id)?.name).toBe('Layer 2');
    expect(store.redo()).toBe(true);
    expect(store.getSnapshot().layers.find((l) => l.id === layer2Id)?.name).toBe('Props Layer');

    // Toggle visibility + Undo/Redo
    store.toggleLayerVisibility(layer2Id);
    expect(store.getSnapshot().layers.find((l) => l.id === layer2Id)?.visible).toBe(false);
    expect(store.undo()).toBe(true);
    expect(store.getSnapshot().layers.find((l) => l.id === layer2Id)?.visible).toBe(true);

    // Reorder layer 2 up (index 1 -> 0) + Undo/Redo
    store.moveLayer(layer2Id, 'up');
    expect(store.getSnapshot().layers.map((l) => l.id)).toEqual([layer2Id, DEFAULT_LAYER_ID]);
    expect(store.undo()).toBe(true);
    expect(store.getSnapshot().layers.map((l) => l.id)).toEqual([DEFAULT_LAYER_ID, layer2Id]);

    // Place a cube at the same coordinate on both layers
    const coord = { x: 2, y: 0, z: 2 };
    const key = toCoordKey(coord);
    store.executeCommand(
      new BatchCubeChangeCommand('Place overlap', [
        { layerId: DEFAULT_LAYER_ID, key, coord, prevAssetId: null, nextAssetId: assetA },
        { layerId: layer2Id, key, coord, prevAssetId: null, nextAssetId: assetA }
      ])
    );
    expect(store.countCubesUsingAsset(assetA)).toBe(2);
    expect(store.countCubesInLayer(layer2Id)).toBe(1);

    // Deleting layer 2 removes its cube, switches active layer, and Undo restores both
    expect(store.deleteLayer(layer2Id)).toBe(true);
    expect(store.getSnapshot().layers).toHaveLength(1);
    expect(store.getSnapshot().activeLayerId).toBe(DEFAULT_LAYER_ID);
    expect(store.countCubesUsingAsset(assetA)).toBe(1);

    expect(store.undo()).toBe(true);
    expect(store.getSnapshot().layers).toHaveLength(2);
    expect(store.countCubesInLayer(layer2Id)).toBe(1);
    expect(store.countCubesUsingAsset(assetA)).toBe(2);

    // Deleting asset removes its cubes across ALL layers and Undo restores all
    const assetB = store.addAsset();
    store.deleteAsset(assetA);
    expect(store.countCubesUsingAsset(assetA)).toBe(0);
    expect(store.getSnapshot().assets.some((a) => a.id === assetB)).toBe(true);
    expect(store.undo()).toBe(true);
    expect(store.countCubesUsingAsset(assetA)).toBe(2);

    // Dimming toggle is a view setting (does not pollute undo stack)
    store.setDimInactiveLayers(false);
    expect(store.getSnapshot().dimInactiveLayers).toBe(false);
  });

  it('duplicates assets below source with Copy numbering, ref-counted textures, shape/rotation, and Undo/Redo (CHG-0007)', async () => {
    const { manager, revoked } = createMockTextureManager();
    const store = new EditorStore(manager);
    const sourceId = store.getSelectedAsset()!.id;

    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
    const uploaded = await manager.loadFromFile(
      new File([pngBytes.buffer], 'slope.png', { type: 'image/png' })
    );
    expect(uploaded.ok).toBe(true);
    if (!uploaded.ok) return;

    store.updateAsset(sourceId, {
      name: 'Wall',
      color: '#336699',
      opacity: 85,
      texture: uploaded.texture,
      keys: { key0: 'solid', key1: 'slope' },
      shape: 'prism',
      rotation: { x: 0, y: 90, z: 180 }
    });

    // Place a cube using sourceId -> duplicating must NOT duplicate placed objects
    store.executeCommand(
      new BatchCubeChangeCommand('Place', [
        {
          layerId: DEFAULT_LAYER_ID,
          key: toCoordKey({ x: 1, y: 0, z: 1 }),
          coord: { x: 1, y: 0, z: 1 },
          prevAssetId: null,
          nextAssetId: sourceId
        }
      ])
    );

    const otherId = store.addAsset();
    const copy1Id = store.duplicateAsset(sourceId)!;
    expect(copy1Id).not.toBeNull();
    expect(store.getSnapshot().assets.map((a) => a.id)).toEqual([sourceId, copy1Id, otherId]);
    expect(store.getSnapshot().selectedAssetId).toBe(copy1Id);

    const copy1 = store.getSelectedAsset()!;
    expect(copy1.name).toBe('Wall Copy');
    expect(copy1.color).toBe('#336699');
    expect(copy1.opacity).toBe(85);
    expect(copy1.texture?.id).toBe(uploaded.texture.id);
    expect(copy1.keys.key0).toBe('solid');
    expect(copy1.shape).toBe('prism');
    expect(copy1.rotation).toEqual({ x: 0, y: 90, z: 180 });
    expect(store.countCubesUsingAsset(sourceId)).toBe(1);
    expect(store.countCubesUsingAsset(copy1Id)).toBe(0);

    // Second duplicate of the same source gets "Wall Copy 2"
    const copy2Id = store.duplicateAsset(sourceId)!;
    expect(store.getSnapshot().assets.find((a) => a.id === copy2Id)?.name).toBe('Wall Copy 2');

    // Editing copy1 does not mutate source
    store.updateAsset(copy1Id, { color: '#ff5500', rotation: { y: 270 } });
    expect(store.getSnapshot().assets.find((a) => a.id === sourceId)?.color).toBe('#336699');
    expect(store.getSnapshot().assets.find((a) => a.id === sourceId)?.rotation.y).toBe(90);

    // Deleting source keeps copy1 & copy2 textures alive (no premature revoke)
    store.deleteAsset(sourceId);
    expect(revoked).toEqual([]);
    expect(store.getSnapshot().assets.find((a) => a.id === copy1Id)?.texture?.id).toBe(
      uploaded.texture.id
    );

    // Undo deletion restores source & cube, undo edit restores copy1 rotation
    expect(store.undo()).toBe(true);
    expect(store.getSnapshot().assets.some((a) => a.id === sourceId)).toBe(true);
    expect(store.countCubesUsingAsset(sourceId)).toBe(1);

    // Geometry-changed event fires when rotation or shape changes
    const geomEvents: Array<readonly string[] | undefined> = [];
    const unsub = store.subscribe((ev) => {
      if (ev.type === 'assets-updated') {
        geomEvents.push(ev.geometryChangedAssetIds);
      }
    });
    store.updateAsset(copy1Id, { shape: 'cube' });
    unsub();
    expect(geomEvents[0]).toEqual([copy1Id]);
  });
});
