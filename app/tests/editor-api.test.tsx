// @vitest-environment happy-dom
import { StrictMode } from 'react';
import { render, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  API_GUIDE_TOPICS,
  EditorApi,
  type GuideTopic,
  type ViewportApiAdapter
} from '../src/core/editor-api.ts';
import { EditorStore } from '../src/core/editor-store.ts';
import { GridController } from '../src/core/grid-controller.ts';
import { EN_DICTIONARY } from '../src/i18n/en.ts';
import { GlbExporter } from '../src/io/glb-exporter.ts';
import {
  OpfsProjectRepository,
  type OpfsDirectoryHandleLike,
  type OpfsFileHandleLike
} from '../src/io/opfs-repository.ts';
import { ProjectJsonCodec, uint8ArrayToBase64 } from '../src/io/project-json-codec.ts';
import { TextureAssetManager, type TextureUrlAdapter } from '../src/model/texture-manager.ts';
import { MAX_TEXTURE_BYTES } from '../src/model/types.ts';
import { EditorProvider } from '../src/ui/editor-context.tsx';

const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52
]);

class MemoryFileHandle implements OpfsFileHandleLike {
  readonly kind = 'file' as const;
  readonly name: string;
  private blob: Blob = new Blob([]);

  constructor(name: string) {
    this.name = name;
  }

  async getFile(): Promise<Blob> {
    return this.blob;
  }

  async createWritable() {
    let nextBlob: Blob = new Blob([]);
    return {
      write: async (data: Blob | Uint8Array | string) => {
        if (typeof data === 'string') {
          nextBlob = new Blob([data], { type: 'application/json' });
        } else if (data instanceof Uint8Array) {
          const copy = new Uint8Array(data.byteLength);
          copy.set(data);
          nextBlob = new Blob([copy.buffer]);
        } else {
          nextBlob = data;
        }
      },
      close: async () => {
        this.blob = nextBlob;
      }
    };
  }
}

class MemoryDirectoryHandle implements OpfsDirectoryHandleLike {
  readonly kind = 'directory' as const;
  readonly name: string;
  private readonly children = new Map<string, MemoryDirectoryHandle | MemoryFileHandle>();

  constructor(name: string) {
    this.name = name;
  }

  async getDirectoryHandle(
    name: string,
    options?: { create?: boolean }
  ): Promise<OpfsDirectoryHandleLike> {
    const existing = this.children.get(name);
    if (existing) {
      if (existing.kind !== 'directory') {
        throw new Error(`Not a directory: ${name}`);
      }
      return existing;
    }
    if (!options?.create) {
      throw new DOMException(`Missing directory: ${name}`, 'NotFoundError');
    }
    const created = new MemoryDirectoryHandle(name);
    this.children.set(name, created);
    return created;
  }

  async getFileHandle(name: string, options?: { create?: boolean }): Promise<OpfsFileHandleLike> {
    const existing = this.children.get(name);
    if (existing) {
      if (existing.kind !== 'file') {
        throw new Error(`Not a file: ${name}`);
      }
      return existing;
    }
    if (!options?.create) {
      throw new DOMException(`Missing file: ${name}`, 'NotFoundError');
    }
    const created = new MemoryFileHandle(name);
    this.children.set(name, created);
    return created;
  }

  async removeEntry(name: string): Promise<void> {
    if (!this.children.has(name)) {
      throw new DOMException(`Missing entry: ${name}`, 'NotFoundError');
    }
    this.children.delete(name);
  }

  async *entries(): AsyncIterableIterator<[string, OpfsDirectoryHandleLike | OpfsFileHandleLike]> {
    for (const entry of this.children.entries()) {
      yield entry;
    }
  }
}

function createHarness(options?: { opfsAvailable?: boolean }) {
  const revokedUrls: string[] = [];
  let urlSeq = 1;
  const texAdapter: TextureUrlAdapter = {
    createObjectUrl: () => `blob:test-${urlSeq++}`,
    revokeObjectUrl: (url) => revokedUrls.push(url),
    verifyImageDecode: async () => true
  };
  const textureManager = new TextureAssetManager(texAdapter, EN_DICTIONARY);
  const store = new EditorStore(textureManager, EN_DICTIONARY);
  const gridController = new GridController(store.getSnapshot().maxSize);
  const rootDir = new MemoryDirectoryHandle('root');
  const opfsAvailable = options?.opfsAvailable ?? true;
  const opfsRepository = new OpfsProjectRepository(
    {
      getRootDirectory: async () => {
        if (!opfsAvailable) {
          throw new Error('OPFS unavailable');
        }
        return rootDir;
      },
      createObjectUrl: () => `blob:thumb-${urlSeq++}`,
      revokeObjectUrl: (url) => revokedUrls.push(url)
    },
    EN_DICTIONARY
  );
  const jsonCodec = new ProjectJsonCodec(EN_DICTIONARY);
  const glbExporter = new GlbExporter(EN_DICTIONARY);
  const api = new EditorApi({
    store,
    textureManager,
    gridController,
    opfsRepository,
    jsonCodec,
    glbExporter,
    getOpfsAvailable: () => opfsAvailable,
    revokeObjectUrl: (url) => revokedUrls.push(url)
  });

  return {
    api,
    store,
    textureManager,
    gridController,
    opfsRepository,
    revokedUrls
  };
}

afterEach(() => {
  cleanup();
  delete window.cubeEdit;
});

describe('EditorApi (CHG-0008 / R005)', () => {
  it('returns capabilities and domain constraints (AC-001)', () => {
    const { api } = createHarness();
    const res = api.getCapabilities();
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.constraints.gridMinSize).toBe(1);
    expect(res.data.constraints.gridMaxSize).toBe(64);
    expect(res.data.constraints.shapes).toEqual(['cube', 'prism']);
    expect(res.data.constraints.rotations).toEqual([0, 90, 180, 270]);
    expect(res.data.constraints.maxTextureBytes).toBe(MAX_TEXTURE_BYTES);
    expect(res.data.opfsAvailable).toBe(true);
    expect(res.data.namespaces.opfs).toContain('saveProject');
  });

  it('creates a new project immediately even when dirty and resets grid (AC-002)', () => {
    const { api, store, gridController } = createHarness();
    api.assets.create({ name: 'DirtyMarker' });
    expect(store.isDirty()).toBe(true);

    gridController.setPlane('XY');
    gridController.moveOffset(1);

    const res = api.project.create({ size: { x: 20, y: 12, z: 20 }, name: 'Forest' });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.projectName).toBe('Forest');
    expect(res.data.maxSize).toEqual({ x: 20, y: 12, z: 20 });
    expect(res.data.isDirty).toBe(false);
    expect(gridController.getGridState()).toEqual({ plane: 'XZ', offset: 0 });
  });

  it('creates, updates, duplicates, selects, and deletes assets with full attributes (AC-003)', () => {
    const { api } = createHarness();
    const ground = api.assets.create({ name: 'Ground', color: '#5ec269', shape: 'cube' });
    const wall = api.assets.create({ name: 'Wall', color: '#8c8c8c', shape: 'cube' });
    const rock = api.assets.create({
      name: 'Rock',
      color: '#666666',
      shape: 'prism',
      rotation: { x: 0, y: 90, z: 0 },
      opacity: 80,
      keys: { key0: 'terrain' }
    });
    expect(ground.ok && wall.ok && rock.ok).toBe(true);
    if (!ground.ok || !wall.ok || !rock.ok) return;

    expect(rock.data.shape).toBe('prism');
    expect(rock.data.rotation).toEqual({ x: 0, y: 90, z: 0 });
    expect(rock.data.opacity).toBe(80);
    expect(rock.data.keys.key0).toBe('terrain');

    const dup = api.assets.duplicate(rock.data.id);
    expect(dup.ok).toBe(true);
    if (!dup.ok) return;
    expect(dup.data.name).toBe('Rock Copy');
    expect(dup.data.shape).toBe('prism');

    const upd = api.assets.update(dup.data.id, { color: '#abcdef', rotation: { y: 180 } });
    expect(upd.ok).toBe(true);
    if (!upd.ok) return;
    expect(upd.data.color).toBe('#abcdef');
    expect(upd.data.rotation).toEqual({ x: 0, y: 180, z: 0 });

    const sel = api.assets.select(wall.data.id);
    expect(sel.ok).toBe(true);
    const info = api.project.getInfo();
    expect(info.ok && info.data.selectedAssetId).toBe(wall.data.id);

    const del = api.assets.delete(dup.data.id);
    expect(del.ok).toBe(true);
    expect(api.assets.get(dup.data.id).ok).toBe(false);
  });

  it('supports texture attachment via base64, data URL, Uint8Array, Blob, and clearing (AC-004)', async () => {
    const { api, revokedUrls } = createHarness();
    const wall = api.assets.create({ name: 'Wall', color: '#8c8c8c' });
    expect(wall.ok).toBe(true);
    if (!wall.ok) return;

    const base64 = uint8ArrayToBase64(PNG_BYTES);

    const r1 = await api.assets.setTexture(wall.data.id, { fileName: 'b64.png', data: base64 });
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.data.hasTexture).toBe(true);
    expect(r1.data.textureMeta?.mimeType).toBe('image/png');

    const r2 = await api.assets.setTexture(wall.data.id, {
      fileName: 'dataurl.png',
      data: `data:image/png;base64,${base64}`
    });
    expect(r2.ok).toBe(true);

    const r3 = await api.assets.setTexture(wall.data.id, {
      fileName: 'bytes.png',
      data: PNG_BYTES
    });
    expect(r3.ok).toBe(true);

    const r4 = await api.assets.setTexture(wall.data.id, {
      fileName: 'blob.png',
      data: new Blob([PNG_BYTES], { type: 'image/png' })
    });
    expect(r4.ok).toBe(true);

    const cleared = await api.assets.setTexture(wall.data.id, null);
    expect(cleared.ok).toBe(true);
    if (!cleared.ok) return;
    expect(cleared.data.hasTexture).toBe(false);

    // Undo restores previous texture, redo clears it again without throwing
    expect(api.history.undo().ok).toBe(true);
    const restored = api.assets.get(wall.data.id);
    expect(restored.ok && restored.data.hasTexture).toBe(true);
    expect(api.history.redo().ok).toBe(true);
    expect(revokedUrls.length).toBeGreaterThanOrEqual(0);
  });

  it('rejects external URLs, oversized textures, invalid formats, and bad base64 (AC-005)', async () => {
    const { api } = createHarness();
    const wall = api.assets.create({ name: 'Wall' });
    expect(wall.ok).toBe(true);
    if (!wall.ok) return;

    const extUrl = await api.assets.setTexture(wall.data.id, {
      fileName: 'evil.png',
      data: 'https://example.com/tex.png'
    });
    expect(extUrl.ok).toBe(false);
    if (!extUrl.ok) expect(extUrl.error.code).toBe('INVALID_ARGUMENT');

    const badFormat = await api.assets.setTexture(wall.data.id, {
      fileName: 'bad.svg',
      data: new TextEncoder().encode('<svg></svg>')
    });
    expect(badFormat.ok).toBe(false);
    if (!badFormat.ok) expect(badFormat.error.code).toBe('TEXTURE_INVALID');

    const badBase64 = await api.assets.setTexture(wall.data.id, {
      fileName: 'bad.png',
      data: '%%%not-base64%%%'
    });
    expect(badBase64.ok).toBe(false);
    if (!badBase64.ok) expect(badBase64.error.code).toBe('TEXTURE_INVALID');

    const bigBytes = new Uint8Array(MAX_TEXTURE_BYTES + 1);
    bigBytes.set(PNG_BYTES, 0);
    const bigRes = await api.assets.setTexture(wall.data.id, {
      fileName: 'huge.png',
      data: bigBytes
    });
    expect(bigRes.ok).toBe(false);
    if (!bigRes.ok) expect(bigRes.error.code).toBe('TEXTURE_INVALID');

    const after = api.assets.get(wall.data.id);
    expect(after.ok && after.data.hasTexture).toBe(false);
  });

  it('forbids deleting the last remaining layer (AC-008)', () => {
    const { api } = createHarness();
    const layers = api.layers.list();
    expect(layers.ok).toBe(true);
    if (!layers.ok) return;
    expect(layers.data).toHaveLength(1);

    const del = api.layers.delete(layers.data[0]!.id);
    expect(del.ok).toBe(false);
    if (!del.ok) expect(del.error.code).toBe('LAST_LAYER_DELETE_FORBIDDEN');
  });

  it('supports batch primitives, hidden-layer explicit writes, filtering, and single Undo (AC-006)', () => {
    const { api } = createHarness();
    const ground = api.assets.create({ name: 'Ground', color: '#5ec269' });
    const wall = api.assets.create({ name: 'Wall', color: '#8c8c8c' });
    const hiddenLayer = api.layers.create({ name: 'Hidden Props', visible: false, select: false });
    expect(ground.ok && wall.ok && hiddenLayer.ok).toBe(true);
    if (!ground.ok || !wall.ok || !hiddenLayer.ok) return;

    const batchRes = api.history.batch(
      () => {
        const floor = api.cubes.fillBox({
          min: { x: 0, y: 0, z: 0 },
          max: { x: 3, y: 0, z: 3 },
          assetId: ground.data.id
        });
        const enclosure = api.cubes.fillHollowBox({
          min: { x: 0, y: 1, z: 0 },
          max: { x: 3, y: 2, z: 3 },
          assetId: wall.data.id,
          includeFloor: false,
          includeCeiling: false
        });
        const prop = api.cubes.set({
          layerId: hiddenLayer.data.id,
          cubes: [{ x: 1, y: 1, z: 1, assetId: wall.data.id }]
        });
        return { floor, enclosure, prop };
      },
      { label: 'Generate Room' }
    );
    expect(batchRes.ok).toBe(true);

    const all = api.cubes.get({ layerId: 'all' });
    expect(all.ok).toBe(true);
    if (!all.ok) return;
    // 16 floor + 24 walls (12 per row * 2) + 1 hidden prop = 41
    expect(all.data.count).toBe(41);

    const filtered = api.cubes.get({
      layerId: 'all',
      bounds: { min: { x: 1, y: 1, z: 1 }, max: { x: 1, y: 1, z: 1 } },
      assetId: wall.data.id
    });
    expect(filtered.ok && filtered.data.count).toBe(1);

    // One undo reverts the entire batch
    const undoRes = api.history.undo();
    expect(undoRes.ok && undoRes.data.undone).toBe(true);
    const afterUndo = api.cubes.get({ layerId: 'all' });
    expect(afterUndo.ok && afterUndo.data.count).toBe(0);
  });

  it('enforces strict atomic validation and full batch rollback on error (AC-007)', () => {
    const { api } = createHarness();
    const a1 = api.assets.create({ name: 'Stone' });
    expect(a1.ok).toBe(true);
    if (!a1.ok) return;

    const badSet = api.cubes.set({
      cubes: [
        { x: 0, y: 0, z: 0, assetId: a1.data.id },
        { x: 16, y: 0, z: 0, assetId: a1.data.id }
      ]
    });
    expect(badSet.ok).toBe(false);
    if (!badSet.ok) expect(badSet.error.code).toBe('OUT_OF_BOUNDS');
    const afterBadSet = api.cubes.get();
    expect(afterBadSet.ok && afterBadSet.data.count).toBe(0);

    const nonInt = api.cubes.set({
      cubes: [{ x: 1.5, y: 0, z: 0, assetId: a1.data.id }]
    });
    expect(nonInt.ok).toBe(false);
    if (!nonInt.ok) expect(nonInt.error.code).toBe('INVALID_ARGUMENT');

    const badAsset = api.cubes.set({
      cubes: [{ x: 0, y: 0, z: 0, assetId: 'missing-id' }]
    });
    expect(badAsset.ok).toBe(false);
    if (!badAsset.ok) expect(badAsset.error.code).toBe('ASSET_NOT_FOUND');

    const protoObj = JSON.parse('{"__proto__":{"polluted":true},"name":"Evil"}');
    const protoRes = api.assets.create(protoObj);
    expect(protoRes.ok).toBe(false);
    if (!protoRes.ok) expect(protoRes.error.code).toBe('INVALID_ARGUMENT');

    // Batch rollback when step 2 fails
    const assetsBefore = api.assets.list();
    expect(assetsBefore.ok).toBe(true);
    const failedBatch = api.history.batch(() => {
      api.assets.create({ name: 'TempAsset' });
      api.cubes.set({ cubes: [{ x: 0, y: 0, z: 0, assetId: a1.data.id }] });
      return api.cubes.set({ cubes: [{ x: -1, y: 0, z: 0, assetId: a1.data.id }] });
    });
    expect(failedBatch.ok).toBe(false);
    if (!failedBatch.ok) expect(failedBatch.error.code).toBe('OUT_OF_BOUNDS');
    const afterRollback = api.cubes.get();
    expect(afterRollback.ok && afterRollback.data.count).toBe(0);
    const assetsAfter = api.assets.list();
    expect(assetsAfter.ok && assetsBefore.ok && assetsAfter.data.length).toBe(
      assetsBefore.ok ? assetsBefore.data.length : -1
    );

    // Nested batch rejected
    const nested = api.history.batch(() => api.history.batch(() => 123));
    expect(nested.ok).toBe(false);
    if (!nested.ok) expect(nested.error.code).toBe('INVALID_ARGUMENT');
  });

  it('handles 10,000 cubes in a single fillBox call quickly (R005:NFR-002)', () => {
    const { api } = createHarness();
    api.project.create({ size: { x: 64, y: 64, z: 64 }, name: 'Large' });
    const stone = api.assets.create({ name: 'Stone' });
    expect(stone.ok).toBe(true);
    if (!stone.ok) return;

    const start = performance.now();
    const res = api.cubes.fillBox({
      min: { x: 0, y: 0, z: 0 },
      max: { x: 24, y: 15, z: 24 }, // 25 * 16 * 25 = 10,000 cells
      assetId: stone.data.id
    });
    const elapsed = performance.now() - start;

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.changedCount).toBe(10000);
    expect(elapsed).toBeLessThan(1000);
  });

  it('supports viewport camera control and screenshot capture, or reports unavailable (AC-009)', async () => {
    const { api } = createHarness();
    expect(api.viewport.getCamera().ok).toBe(false);
    const unavail = await api.viewport.captureScreenshot();
    expect(unavail.ok).toBe(false);
    if (!unavail.ok) expect(unavail.error.code).toBe('VIEWPORT_UNAVAILABLE');

    let camState = { position: { x: 1, y: 2, z: 3 }, target: { x: 4, y: 5, z: 6 } };
    const adapter: ViewportApiAdapter = {
      getCameraState: () => camState,
      setCameraState: (next) => {
        camState = next;
      },
      setCameraPreset: (preset) => {
        camState = {
          position: preset === 'top' ? { x: 8, y: 30, z: 8 } : { x: 20, y: 16, z: 20 },
          target: { x: 8, y: 8, z: 8 }
        };
        return camState;
      },
      captureScreenshot: vi.fn(async () => 'data:image/png;base64,ZmFrZQ=='),
      captureThumbnail: async () => null
    };
    api.setViewportAdapter(adapter);

    const setRes = api.viewport.setCameraPreset('top');
    expect(setRes.ok && setRes.data.position.y).toBe(30);

    const shot = await api.viewport.captureScreenshot({ width: 256, height: 256 });
    expect(shot.ok).toBe(true);
    if (!shot.ok) return;
    expect(shot.data.dataUrl.startsWith('data:image/png;base64,')).toBe(true);
  });

  it('exports/imports JSON v2 and rejects invalid/polluted JSON (AC-010)', async () => {
    const { api } = createHarness();
    const rock = api.assets.create({
      name: 'Rock',
      color: '#666666',
      shape: 'prism',
      rotation: { x: 0, y: 90, z: 0 }
    });
    expect(rock.ok).toBe(true);
    if (!rock.ok) return;
    api.cubes.set({ cubes: [{ x: 2, y: 0, z: 3, assetId: rock.data.id }] });

    const exp = await api.io.exportJson({ includeTextures: true });
    expect(exp.ok).toBe(true);
    if (!exp.ok) return;
    expect(exp.data.document.schemaVersion).toBe(2);

    api.project.create({ size: { x: 4, y: 4, z: 4 }, name: 'Empty' });
    const imp = await api.io.importJson(exp.data.json);
    expect(imp.ok).toBe(true);
    if (!imp.ok) return;
    expect(imp.data.project.maxSize).toEqual({ x: 16, y: 16, z: 16 });
    expect(imp.data.project.totalCubeCount).toBe(1);

    const bad = await api.io.importJson('{"__proto__":{"x":1},"schemaVersion":2}');
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error.code).toBe('INVALID_PROJECT_JSON');

    const emptyGlb = await api.io.exportGlb({ format: 'base64' });
    expect(emptyGlb.ok).toBe(true);
    if (!emptyGlb.ok) return;
    expect(emptyGlb.data.format).toBe('base64');
    expect(emptyGlb.data.byteLength).toBeGreaterThan(0);
  });

  it('supports OPFS save/list/load/delete and rejects invalid or unavailable calls (AC-011)', async () => {
    const { api } = createHarness({ opfsAvailable: true });
    const saved = await api.opfs.saveProject({ name: 'SavedMap', id: 'proj-alpha_1' });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    expect(saved.data.id).toBe('proj-alpha_1');

    const list = await api.opfs.listProjects();
    expect(list.ok).toBe(true);
    if (!list.ok) return;
    expect(list.data.map((p) => p.id)).toEqual(['proj-alpha_1']);

    api.project.create({ size: { x: 8, y: 8, z: 8 }, name: 'Other' });
    const loaded = await api.opfs.loadProject({ projectId: 'proj-alpha_1' });
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.data.projectName).toBe('SavedMap');

    const badId = await api.opfs.loadProject({ projectId: '../evil' });
    expect(badId.ok).toBe(false);
    if (!badId.ok) expect(badId.error.code).toBe('INVALID_ARGUMENT');

    const missing = await api.opfs.loadProject({ projectId: 'does-not-exist' });
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.error.code).toBe('PROJECT_NOT_FOUND');

    const deleted = await api.opfs.deleteProject({ projectId: 'proj-alpha_1' });
    expect(deleted.ok).toBe(true);
    const infoAfterDelete = api.project.getInfo();
    expect(infoAfterDelete.ok && infoAfterDelete.data.projectId).toBeNull();

    const unavail = createHarness({ opfsAvailable: false });
    const listUnavail = await unavail.api.opfs.listProjects();
    expect(listUnavail.ok).toBe(false);
    if (!listUnavail.ok) expect(listUnavail.error.code).toBe('OPFS_UNAVAILABLE');
  });

  it('exposes and cleans up window.cubeEdit safely under React StrictMode', () => {
    const { unmount } = render(
      <StrictMode>
        <EditorProvider>
          <div />
        </EditorProvider>
      </StrictMode>
    );
    expect(window.cubeEdit).toBeDefined();
    expect(window.cubeEdit?.getCapabilities().ok).toBe(true);
    unmount();
    expect(window.cubeEdit).toBeUndefined();
  });

  it('returns AI usage guides for overview and every topic without mutating state (AC-012 / CHG-0009)', () => {
    const { api, store } = createHarness();
    const before = store.getSnapshot();

    const overview = api.getGuide();
    expect(overview.ok).toBe(true);
    if (!overview.ok) return;
    expect(overview.data.topic).toBe('overview');
    expect(overview.data.availableTopics).toEqual([...API_GUIDE_TOPICS]);
    expect(overview.data.markdown).toContain('Y-up right-handed');
    expect(overview.data.markdown).toContain('history.batch');
    expect(overview.data.examples.length).toBeGreaterThan(0);

    for (const topic of API_GUIDE_TOPICS) {
      const res = api.getGuide(topic);
      expect(res.ok).toBe(true);
      if (!res.ok) continue;
      expect(res.data.topic).toBe(topic);
      expect(res.data.title.length).toBeGreaterThan(0);
      expect(res.data.markdown.length).toBeGreaterThan(0);
      // Confirm pure JSON serializability
      expect(() => JSON.stringify(res)).not.toThrow();
    }

    const invalid = api.getGuide('unknown-topic' as GuideTopic);
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.error.code).toBe('INVALID_ARGUMENT');
      expect(invalid.error.details?.availableTopics).toEqual([...API_GUIDE_TOPICS]);
    }

    expect(store.getSnapshot()).toBe(before);
  });

  it('reports apiVersion 1.3.0, capabilities, clean public surface, and updated guidance (AC-06, AC-11, AC-17 / QA-01, QA-02)', () => {
    const { api } = createHarness();
    const caps = api.getCapabilities();
    expect(caps.ok).toBe(true);
    if (!caps.ok) return;
    expect(caps.data.apiVersion).toBe('1.3.0');
    expect(caps.data.namespaces.cubes).toContain('drawLine');
    expect(caps.data.namespaces.cubes).toContain('copyBox');
    expect(caps.data.namespaces.cubes).toContain('moveBox');
    expect(caps.data.namespaces.inspect).toContain('checkIntegrity');
    expect(caps.data.namespaces.assets).toContain('createBatch');
    expect(caps.data.namespaces.assets).toContain('ensureVariant');
    expect(caps.data.namespaces.assets).toContain('pruneUnused');
    expect(caps.data.namespaces.viewport).toContain('frameBounds');
    expect(caps.data.namespaces.viewport).toContain('captureViews');
    expect(caps.data.constraints.minFov).toBe(15);
    expect(caps.data.constraints.maxFov).toBe(120);
    expect(caps.data.constraints.defaultFov).toBe(50);
    expect(caps.data.constraints.maxCaptureViews).toBe(12);
    expect(caps.data.constraints.prismOrientations).toHaveLength(12);
    expect(caps.data.constraints.integrityConnectivities).toEqual([6, 18, 26]);

    // Public surface only: no internal dependency fields exposed
    const ownKeys = Object.keys(api);
    expect(ownKeys).not.toContain('store');
    expect(ownKeys).not.toContain('textureManager');
    expect(ownKeys).not.toContain('gridController');
    expect(ownKeys).not.toContain('viewportAdapter');
    expect(ownKeys).not.toContain('txFirstError');
    expect(ownKeys).toContain('getCapabilities');
    expect(ownKeys).toContain('getGuide');
    expect(ownKeys).toContain('inspect');

    const assetsGuide = api.getGuide('assets');
    expect(assetsGuide.ok).toBe(true);
    if (!assetsGuide.ok) return;
    expect(assetsGuide.data.apiVersion).toBe('1.3.0');
    expect(assetsGuide.data.markdown).toContain('(+1/√2, 0, +1/√2)');
    expect(assetsGuide.data.markdown).toContain('{ x: 0, y: 0, z: 90 }');
    expect(assetsGuide.data.markdown).toContain('{ x: 90, y: 180, z: 0 }');
    expect(assetsGuide.data.markdown).toContain('assets.duplicate(assetId, patch?)');
    expect(assetsGuide.data.markdown).toContain('prismOrientation');
    expect(assetsGuide.data.markdown).toContain('byKey');
    expect(assetsGuide.data.markdown).toContain('deletedAssetIds');

    const cubesGuide = api.getGuide('cubes');
    expect(cubesGuide.ok).toBe(true);
    if (!cubesGuide.ok) return;
    expect(cubesGuide.data.markdown).toContain('moveBox');
    expect(cubesGuide.data.markdown).toContain('movedCount');
    expect(cubesGuide.data.markdown).toContain('origin?');

    const viewportGuide = api.getGuide('viewport');
    expect(viewportGuide.ok).toBe(true);
    if (!viewportGuide.ok) return;
    expect(viewportGuide.data.markdown).toContain('(+X, +Y, +Z)');
    expect(viewportGuide.data.markdown).toContain('background');
    expect(viewportGuide.data.markdown).toContain('showAxes');
    expect(viewportGuide.data.markdown).toContain('frameBounds');
    expect(viewportGuide.data.markdown).toContain('captureViews');
    expect(viewportGuide.data.markdown).toContain('camera');

    const inspectGuide = api.getGuide('inspect');
    expect(inspectGuide.ok).toBe(true);
    if (!inspectGuide.ok) return;
    expect(inspectGuide.data.markdown).toContain('checkIntegrity');
    expect(inspectGuide.data.markdown).toContain('anchorAxes');
    expect(inspectGuide.data.markdown).toContain('connectivity');
  });

  it('supports project.create includeDefaultAsset and dimInactiveLayers options (AC-08 / QA-03, QA-04)', () => {
    const { api } = createHarness();
    const custom = api.project.create({
      size: { x: 12, y: 8, z: 12 },
      name: 'EmptyStart',
      includeDefaultAsset: false,
      dimInactiveLayers: false
    });
    expect(custom.ok).toBe(true);
    if (!custom.ok) return;
    expect(custom.data.selectedAssetId).toBeNull();
    expect(custom.data.dimInactiveLayers).toBe(false);
    const list = api.assets.list();
    expect(list.ok && list.data).toHaveLength(0);

    // Defaults remain backward-compatible when omitted
    const defaults = api.project.create({ size: { x: 8, y: 8, z: 8 }, name: 'Defaults' });
    expect(defaults.ok).toBe(true);
    if (!defaults.ok) return;
    expect(defaults.data.selectedAssetId).toBe('asset-1');
    expect(defaults.data.dimInactiveLayers).toBe(true);
    const defaultList = api.assets.list();
    expect(defaultList.ok && defaultList.data).toHaveLength(1);

    // Non-boolean option rejected without mutating state
    const badInclude = api.project.create({
      size: { x: 4, y: 4, z: 4 },
      includeDefaultAsset: 'no' as unknown as boolean
    });
    expect(badInclude.ok).toBe(false);
    if (!badInclude.ok) expect(badInclude.error.code).toBe('INVALID_ARGUMENT');

    const badDim = api.project.create({
      size: { x: 4, y: 4, z: 4 },
      dimInactiveLayers: 0 as unknown as boolean
    });
    expect(badDim.ok).toBe(false);
    if (!badDim.ok) expect(badDim.error.code).toBe('INVALID_ARGUMENT');
    const infoAfterBad = api.project.getInfo();
    expect(infoAfterBad.ok && infoAfterBad.data.projectName).toBe('Defaults');
  });

  it('duplicates assets with optional patch in a single undoable step (AC-07 / QA-05, QA-06)', async () => {
    const { api } = createHarness();
    const base = api.assets.create({
      name: 'Roof',
      color: '#b85c38',
      shape: 'prism',
      rotation: { x: 0, y: 0, z: 90 },
      keys: { key0: 'structure', key1: 'roof' }
    });
    expect(base.ok).toBe(true);
    if (!base.ok) return;

    const tex = await api.assets.setTexture(base.data.id, { fileName: 'tile.png', data: PNG_BYTES });
    expect(tex.ok).toBe(true);

    const dupPatched = api.assets.duplicate(base.data.id, {
      name: 'Roof North',
      color: '#a04e2c',
      rotation: { y: 180 },
      keys: { key2: 'north' }
    });
    expect(dupPatched.ok).toBe(true);
    if (!dupPatched.ok) return;
    expect(dupPatched.data.name).toBe('Roof North');
    expect(dupPatched.data.color).toBe('#a04e2c');
    expect(dupPatched.data.shape).toBe('prism');
    expect(dupPatched.data.rotation).toEqual({ x: 0, y: 180, z: 90 });
    expect(dupPatched.data.keys.key0).toBe('structure');
    expect(dupPatched.data.keys.key1).toBe('roof');
    expect(dupPatched.data.keys.key2).toBe('north');
    expect(dupPatched.data.hasTexture).toBe(true);

    // Single undo removes the duplicated asset cleanly
    expect(api.history.undo().ok).toBe(true);
    expect(api.assets.get(dupPatched.data.id).ok).toBe(false);
    expect(api.history.redo().ok).toBe(true);
    expect(api.assets.get(dupPatched.data.id).ok).toBe(true);

    // Invalid patch / forbidden key leaves state untouched
    const countBefore = api.assets.list();
    const badColor = api.assets.duplicate(base.data.id, { color: 'invalid' });
    expect(badColor.ok).toBe(false);
    if (!badColor.ok) expect(badColor.error.code).toBe('INVALID_ARGUMENT');

    const protoPatch = JSON.parse('{"__proto__":{"polluted":true},"name":"Bad"}');
    const badProto = api.assets.duplicate(base.data.id, protoPatch);
    expect(badProto.ok).toBe(false);
    if (!badProto.ok) expect(badProto.error.code).toBe('INVALID_ARGUMENT');

    const countAfter = api.assets.list();
    expect(countAfter.ok && countBefore.ok && countAfter.data.length).toBe(
      countBefore.ok ? countBefore.data.length : -1
    );
  });

  it('draws 3D lines deterministically with single Undo and strict validation (AC-09 / QA-07, QA-08)', () => {
    const { api } = createHarness();
    const wood = api.assets.create({ name: 'Wood', color: '#8b5a2b' });
    expect(wood.ok).toBe(true);
    if (!wood.ok) return;

    const line = api.cubes.drawLine({
      from: { x: 1, y: 1, z: 1 },
      to: { x: 5, y: 3, z: 4 },
      assetId: wood.data.id
    });
    expect(line.ok).toBe(true);
    if (!line.ok) return;
    expect(line.data.changedCount).toBe(5);

    const placed = api.cubes.get();
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;
    const coords = placed.data.cubes.map((c) => `${c.x},${c.y},${c.z}`);
    expect(coords).toContain('1,1,1');
    expect(coords).toContain('5,3,4');

    // Single undo removes all line cubes
    expect(api.history.undo().ok).toBe(true);
    const afterLineUndo = api.cubes.get();
    expect(afterLineUndo.ok && afterLineUndo.data.count).toBe(0);

    // Single-point boundary (from === to)
    const dot = api.cubes.drawLine({
      from: { x: 2, y: 2, z: 2 },
      to: { x: 2, y: 2, z: 2 },
      assetId: wood.data.id
    });
    expect(dot.ok && dot.data.changedCount).toBe(1);

    // Y-dominant and Z-dominant negative-direction lines
    const yLine = api.cubes.drawLine({
      from: { x: 3, y: 6, z: 3 },
      to: { x: 2, y: 1, z: 2 },
      assetId: wood.data.id
    });
    expect(yLine.ok && yLine.data.pointCount).toBe(6);

    const zLine = api.cubes.drawLine({
      from: { x: 4, y: 2, z: 8 },
      to: { x: 3, y: 3, z: 3 },
      assetId: wood.data.id
    });
    expect(zLine.ok && zLine.data.pointCount).toBe(6);
    expect(api.history.undo().ok).toBe(true);
    expect(api.history.undo().ok).toBe(true);

    // Error cases leave state untouched
    const oob = api.cubes.drawLine({
      from: { x: 0, y: 0, z: 0 },
      to: { x: 16, y: 0, z: 0 },
      assetId: wood.data.id
    });
    expect(oob.ok).toBe(false);
    if (!oob.ok) expect(oob.error.code).toBe('OUT_OF_BOUNDS');

    const badAsset = api.cubes.drawLine({
      from: { x: 0, y: 0, z: 0 },
      to: { x: 2, y: 0, z: 0 },
      assetId: 'missing-asset'
    });
    expect(badAsset.ok).toBe(false);
    if (!badAsset.ok) expect(badAsset.error.code).toBe('ASSET_NOT_FOUND');

    const badLayer = api.cubes.drawLine({
      layerId: 'missing-layer',
      from: { x: 0, y: 0, z: 0 },
      to: { x: 2, y: 0, z: 0 },
      assetId: wood.data.id
    });
    expect(badLayer.ok).toBe(false);
    if (!badLayer.ok) expect(badLayer.error.code).toBe('LAYER_NOT_FOUND');

    const afterErrors = api.cubes.get();
    expect(afterErrors.ok && afterErrors.data.count).toBe(1);
  });

  it('copies boxes across overlapping regions and layers with skipEmpty toggle and batch rollback (AC-09 / QA-09..QA-12)', () => {
    const { api } = createHarness();
    const a1 = api.assets.create({ name: 'A1', color: '#4488cc' });
    const a2 = api.assets.create({ name: 'A2', color: '#cc4444' });
    const layer2 = api.layers.create({ name: 'Layer 2', select: false });
    expect(a1.ok && a2.ok && layer2.ok).toBe(true);
    if (!a1.ok || !a2.ok || !layer2.ok) return;
    const initInfo = api.project.getInfo();
    expect(initInfo.ok).toBe(true);
    if (!initInfo.ok) return;
    const layer1Id = initInfo.data.activeLayerId;

    // Place a sparse pattern in (1..3, 1, 1..2) and an existing cube in destination empty slot
    api.cubes.set({
      layerId: layer1Id,
      cubes: [
        { x: 1, y: 1, z: 1, assetId: a1.data.id },
        { x: 2, y: 1, z: 1, assetId: a2.data.id },
        { x: 3, y: 1, z: 2, assetId: a2.data.id } // sits where (2,1,2) is empty
      ]
    });

    // Overlapping same-layer copy shifted by (+1, 0, 0), default skipEmpty: true
    const overlapCopy = api.cubes.copyBox({
      sourceLayerId: layer1Id,
      targetLayerId: layer1Id,
      min: { x: 1, y: 1, z: 1 },
      max: { x: 2, y: 1, z: 2 },
      offset: { x: 1, y: 0, z: 0 }
    });
    expect(overlapCopy.ok).toBe(true);
    const l1After = api.cubes.get({ layerId: layer1Id });
    expect(l1After.ok).toBe(true);
    if (!l1After.ok) return;
    const byCoord = new Map(l1After.data.cubes.map((c) => [`${c.x},${c.y},${c.z}`, c.assetId]));
    expect(byCoord.get('1,1,1')).toBe(a1.data.id);
    expect(byCoord.get('2,1,1')).toBe(a1.data.id); // copied from (1,1,1)
    expect(byCoord.get('3,1,1')).toBe(a2.data.id); // copied from original (2,1,1) snapshot!
    expect(byCoord.get('3,1,2')).toBe(a2.data.id); // preserved because skipEmpty defaults to true

    // Single undo restores pre-copy state
    expect(api.history.undo().ok).toBe(true);
    const l1Restored = api.cubes.get({ layerId: layer1Id });
    expect(l1Restored.ok && l1Restored.data.count).toBe(3);

    // Cross-layer copy with skipEmpty: false clears empty destination slots
    api.cubes.set({
      layerId: layer2.data.id,
      cubes: [{ x: 2, y: 1, z: 2, assetId: a2.data.id }]
    });
    const replaceCopy = api.cubes.copyBox({
      sourceLayerId: layer1Id,
      targetLayerId: layer2.data.id,
      min: { x: 1, y: 1, z: 1 },
      max: { x: 2, y: 1, z: 2 },
      offset: { x: 0, y: 0, z: 0 },
      skipEmpty: false
    });
    expect(replaceCopy.ok).toBe(true);
    const l2After = api.cubes.get({ layerId: layer2.data.id });
    expect(l2After.ok).toBe(true);
    if (!l2After.ok) return;
    const l2Coords = l2After.data.cubes.map((c) => `${c.x},${c.y},${c.z}`);
    expect(l2Coords).toContain('1,1,1');
    expect(l2Coords).toContain('2,1,1');
    expect(l2Coords).not.toContain('2,1,2');

    // Validation errors
    const oobDest = api.cubes.copyBox({
      min: { x: 14, y: 0, z: 0 },
      max: { x: 15, y: 0, z: 0 },
      offset: { x: 1, y: 0, z: 0 }
    });
    expect(oobDest.ok).toBe(false);
    if (!oobDest.ok) expect(oobDest.error.code).toBe('OUT_OF_BOUNDS');

    const inverted = api.cubes.copyBox({
      min: { x: 5, y: 0, z: 0 },
      max: { x: 2, y: 0, z: 0 },
      offset: { x: 0, y: 0, z: 0 }
    });
    expect(inverted.ok).toBe(false);
    if (!inverted.ok) expect(inverted.error.code).toBe('INVALID_ARGUMENT');

    // Batch rollback rolls back duplicate(patch) + drawLine + copyBox together
    const beforeBatch = api.cubes.get({ layerId: 'all' });
    expect(beforeBatch.ok).toBe(true);
    if (!beforeBatch.ok) return;
    const beforeBatchCount = beforeBatch.data.count;
    const failedBatch = api.history.batch(() => {
      const d = api.assets.duplicate(a1.data.id, { name: 'BatchDup', color: '#112233' });
      if (!d.ok) return d;
      api.cubes.drawLine({
        from: { x: 0, y: 5, z: 0 },
        to: { x: 3, y: 5, z: 0 },
        assetId: d.data.id
      });
      return api.cubes.copyBox({
        min: { x: 0, y: 5, z: 0 },
        max: { x: 3, y: 5, z: 0 },
        offset: { x: 20, y: 0, z: 0 }
      });
    });
    expect(failedBatch.ok).toBe(false);
    if (!failedBatch.ok) expect(failedBatch.error.code).toBe('OUT_OF_BOUNDS');
    const afterFailedBatch = api.cubes.get({ layerId: 'all' });
    expect(afterFailedBatch.ok && afterFailedBatch.data.count).toBe(beforeBatchCount);
  });

  it('forwards and validates captureScreenshot background and showAxes options (AC-10 / QA-13, QA-14)', async () => {
    const { api } = createHarness();
    const captureSpy = vi.fn(async () => 'data:image/png;base64,ZmFrZQ==');
    const adapter: ViewportApiAdapter = {
      getCameraState: () => ({ position: { x: 0, y: 0, z: 10 }, target: { x: 0, y: 0, z: 0 } }),
      setCameraState: () => {},
      setCameraPreset: () => ({ position: { x: 0, y: 0, z: 10 }, target: { x: 0, y: 0, z: 0 } }),
      captureScreenshot: captureSpy,
      captureThumbnail: async () => null
    };
    api.setViewportAdapter(adapter);

    const hexShot = await api.viewport.captureScreenshot({
      width: 320,
      height: 240,
      background: '#FFFFFF',
      showAxes: true
    });
    expect(hexShot.ok).toBe(true);
    expect(captureSpy).toHaveBeenLastCalledWith({
      width: 320,
      height: 240,
      includeGrid: false,
      background: '#ffffff',
      showAxes: true
    });

    const transparentShot = await api.viewport.captureScreenshot({
      background: 'transparent'
    });
    expect(transparentShot.ok).toBe(true);
    expect(captureSpy).toHaveBeenLastCalledWith({
      width: 512,
      height: 512,
      includeGrid: false,
      background: 'transparent',
      showAxes: false
    });

    const badBg = await api.viewport.captureScreenshot({ background: 'red' });
    expect(badBg.ok).toBe(false);
    if (!badBg.ok) expect(badBg.error.code).toBe('INVALID_ARGUMENT');

    const badAxes = await api.viewport.captureScreenshot({
      showAxes: 'yes' as unknown as boolean
    });
    expect(badAxes.ok).toBe(false);
    if (!badAxes.ok) expect(badAxes.error.code).toBe('INVALID_ARGUMENT');
  });

  it('supports assets.list().cubeCount, assets.pruneUnused(), and duplicate select:false (AC-11, AC-12 / QA-16, QA-17)', () => {
    const { api } = createHarness();
    api.project.create({ size: { x: 8, y: 8, z: 8 }, includeDefaultAsset: false });
    const a = api.assets.create({ name: 'Used', color: '#4488cc', select: true });
    const b = api.assets.create({ name: 'Unused1', color: '#cc4444', select: false });
    const c = api.assets.create({ name: 'Unused2', color: '#44cc44', select: false });
    const l2 = api.layers.create({ name: 'L2', select: false });
    expect(a.ok && b.ok && c.ok && l2.ok).toBe(true);
    if (!a.ok || !b.ok || !c.ok || !l2.ok) return;

    // duplicate with select: false preserves selectedAssetId
    const dupNoSel = api.assets.duplicate(a.data.id, { name: 'DupUnused', select: false });
    expect(dupNoSel.ok).toBe(true);
    if (!dupNoSel.ok) return;
    const infoAfterDup = api.project.getInfo();
    expect(infoAfterDup.ok && infoAfterDup.data.selectedAssetId).toBe(a.data.id);

    const badSelect = api.assets.duplicate(a.data.id, { select: 'no' as unknown as boolean });
    expect(badSelect.ok).toBe(false);
    if (!badSelect.ok) expect(badSelect.error.code).toBe('INVALID_ARGUMENT');

    // Place cubes of A across 2 layers
    api.cubes.set({ cubes: [{ x: 0, y: 0, z: 0, assetId: a.data.id }, { x: 1, y: 0, z: 0, assetId: a.data.id }] });
    api.cubes.set({ layerId: l2.data.id, cubes: [{ x: 2, y: 0, z: 0, assetId: a.data.id }] });

    const listed = api.assets.list();
    expect(listed.ok).toBe(true);
    if (!listed.ok) return;
    const usedDto = listed.data.find((x) => x.id === a.data.id);
    const unusedDto = listed.data.find((x) => x.id === b.data.id);
    expect(usedDto?.cubeCount).toBe(3);
    expect(usedDto?.placedCount).toBe(3);
    expect(unusedDto?.cubeCount).toBe(0);

    // pruneUnused removes all 3 unused assets in a single Undo step
    const pruned = api.assets.pruneUnused();
    expect(pruned.ok).toBe(true);
    if (!pruned.ok) return;
    expect(pruned.data.deletedCount).toBe(3);
    expect(pruned.data.deletedAssetIds).toHaveLength(3);
    const afterPrune = api.assets.list();
    expect(afterPrune.ok && afterPrune.data.map((x) => x.id)).toEqual([a.data.id]);

    // 0 unused succeeds cleanly
    const prunedAgain = api.assets.pruneUnused();
    expect(prunedAgain.ok && prunedAgain.data.deletedCount).toBe(0);

    // Single undo restores all 3 pruned assets
    expect(api.history.undo().ok).toBe(true);
    const afterUndo = api.assets.list();
    expect(afterUndo.ok && afterUndo.data).toHaveLength(4);
  });

  it('supports prismOrientation (12 presets) and assets.ensureVariant (AC-13 / QA-18)', () => {
    const { api } = createHarness();
    api.project.create({ size: { x: 8, y: 8, z: 8 }, includeDefaultAsset: false });

    const slope = api.assets.create({
      name: 'Roof Z',
      color: '#b85c38',
      shape: 'prism',
      prismOrientation: 'slope+z',
      keys: { key0: 'roof' }
    });
    expect(slope.ok).toBe(true);
    if (!slope.ok) return;
    expect(slope.data.rotation).toEqual({ x: 0, y: 0, z: 90 });

    // Rejects rotation + prismOrientation together, unknown orientation, and cube mismatch
    const conflict = api.assets.create({
      name: 'Conflict',
      shape: 'prism',
      rotation: { y: 90 },
      prismOrientation: 'slope+z'
    });
    expect(conflict.ok).toBe(false);
    if (!conflict.ok) expect(conflict.error.code).toBe('INVALID_ARGUMENT');

    const badCube = api.assets.create({
      name: 'CubeBad',
      shape: 'cube',
      prismOrientation: 'slope+z'
    });
    expect(badCube.ok).toBe(false);
    if (!badCube.ok) expect(badCube.error.code).toBe('INVALID_ARGUMENT');

    const badOrient = api.assets.create({
      name: 'UnknownOrient',
      shape: 'prism',
      prismOrientation: 'diagonal-up' as unknown as 'slope+z'
    });
    expect(badOrient.ok).toBe(false);
    if (!badOrient.ok) expect(badOrient.error.code).toBe('INVALID_ARGUMENT');

    // ensureVariant reuses exact match (created: false)
    const same = api.assets.ensureVariant(slope.data.id, { prismOrientation: 'slope+z' });
    expect(same.ok).toBe(true);
    if (!same.ok) return;
    expect(same.data.created).toBe(false);
    expect(same.data.asset.id).toBe(slope.data.id);

    // ensureVariant creates new variant once, then reuses it
    const opp = api.assets.ensureVariant(slope.data.id, {
      prismOrientation: 'invertedSlope+x',
      select: false
    });
    expect(opp.ok).toBe(true);
    if (!opp.ok) return;
    expect(opp.data.created).toBe(true);
    expect(opp.data.asset.rotation).toEqual({ x: 90, y: 0, z: 0 });
    expect(opp.data.asset.keys.key0).toBe('roof');

    const oppReuse = api.assets.ensureVariant(slope.data.id, { prismOrientation: 'invertedSlope+x' });
    expect(oppReuse.ok && oppReuse.data.created === false && oppReuse.data.asset.id === opp.data.asset.id).toBe(true);

    // Single undo removes newly created variant
    expect(api.history.undo().ok).toBe(true);
    expect(api.assets.get(opp.data.asset.id).ok).toBe(false);

    // Unknown baseAssetId returns ASSET_NOT_FOUND
    const missing = api.assets.ensureVariant('missing-id', { prismOrientation: 'slope+x' });
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.error.code).toBe('ASSET_NOT_FOUND');
  });

  it('supports assets.createBatch with atomic validation and single Undo (AC-16 / QA-19)', () => {
    const { api } = createHarness();
    api.project.create({ size: { x: 8, y: 8, z: 8 }, includeDefaultAsset: false });

    const created = api.assets.createBatch({
      floor: { name: 'Floor', color: '#cccccc' },
      roof: { name: 'Roof', color: '#aa4422', shape: 'prism', prismOrientation: 'slope+x' }
    }, { select: false });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.data.byKey.floor?.color).toBe('#cccccc');
    expect(created.data.byKey.roof?.rotation).toEqual({ x: 270, y: 0, z: 0 });
    expect(created.data.assets).toHaveLength(2);
    const infoAfterBatch = api.project.getInfo();
    expect(infoAfterBatch.ok && infoAfterBatch.data.selectedAssetId).toBeNull();

    // Single undo removes all batch-created assets
    expect(api.history.undo().ok).toBe(true);
    const listAfterUndo = api.assets.list();
    expect(listAfterUndo.ok && listAfterUndo.data.length).toBe(0);

    // Atomic failure creates 0 assets on invalid item or duplicate key
    const badColor = api.assets.createBatch([
      { key: 'ok1', name: 'Valid', color: '#112233' },
      { key: 'bad1', name: 'Bad', color: 'not-a-hex' }
    ]);
    expect(badColor.ok).toBe(false);
    if (!badColor.ok) expect(badColor.error.code).toBe('INVALID_ARGUMENT');
    const listAfterBad = api.assets.list();
    expect(listAfterBad.ok && listAfterBad.data.length).toBe(0);

    const dupKey = api.assets.createBatch([
      { key: 'same', name: 'A', color: '#111111' },
      { key: 'same', name: 'B', color: '#222222' }
    ]);
    expect(dupKey.ok).toBe(false);
    if (!dupKey.ok) expect(dupKey.error.code).toBe('INVALID_ARGUMENT');

    const empty = api.assets.createBatch([]);
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.error.code).toBe('INVALID_ARGUMENT');
  });

  it('supports cubes.fillBox patterns and cubes.copyBox mirror/rotateY/autoCreateVariants (AC-14 / QA-20, QA-21)', () => {
    const { api } = createHarness();
    api.project.create({ size: { x: 12, y: 8, z: 12 }, includeDefaultAsset: false });
    const a = api.assets.create({ name: 'A', color: '#aaaaaa' });
    const b = api.assets.create({ name: 'B', color: '#555555' });
    const p = api.assets.create({ name: 'RampX', color: '#bb6633', shape: 'prism', prismOrientation: 'slope+x' });
    expect(a.ok && b.ok && p.ok).toBe(true);
    if (!a.ok || !b.ok || !p.ok) return;

    // fillBox checker pattern
    const checker = api.cubes.fillBox({
      min: { x: 0, y: 0, z: 0 },
      max: { x: 1, y: 0, z: 1 },
      assetId: a.data.id,
      pattern: 'checker',
      altAssetId: b.data.id
    });
    expect(checker.ok && checker.data.changedCount).toBe(4);
    const gotChecker = api.cubes.get();
    expect(gotChecker.ok).toBe(true);
    if (!gotChecker.ok) return;
    const cmap = new Map(gotChecker.data.cubes.map((c) => [`${c.x},${c.y},${c.z}`, c.assetId]));
    expect(cmap.get('0,0,0')).toBe(a.data.id);
    expect(cmap.get('1,0,0')).toBe(b.data.id);
    expect(cmap.get('0,0,1')).toBe(b.data.id);
    expect(cmap.get('1,0,1')).toBe(a.data.id);

    // stripeZ pattern
    const stripe = api.cubes.fillBox({
      min: { x: 0, y: 1, z: 2 },
      max: { x: 1, y: 1, z: 3 },
      assetId: a.data.id,
      pattern: 'stripeZ',
      altAssetId: b.data.id
    });
    expect(stripe.ok && stripe.data.changedCount).toBe(4);
    const gotStripe = api.cubes.get({ bounds: { min: { x: 0, y: 1, z: 2 }, max: { x: 1, y: 1, z: 3 } } });
    expect(gotStripe.ok).toBe(true);
    if (!gotStripe.ok) return;
    for (const c of gotStripe.data.cubes) {
      expect(c.assetId).toBe(c.z === 2 ? a.data.id : b.data.id);
    }

    // Missing altAssetId for non-solid pattern fails atomically
    const missingAlt = api.cubes.fillBox({
      min: { x: 0, y: 2, z: 0 },
      max: { x: 1, y: 2, z: 1 },
      assetId: a.data.id,
      pattern: 'checker'
    });
    expect(missingAlt.ok).toBe(false);
    if (!missingAlt.ok) expect(missingAlt.error.code).toBe('INVALID_ARGUMENT');

    // copyBox with mirror: 'x' and autoCreateVariants: true transforms prism slope+x -> slope-x
    api.cubes.set({
      cubes: [
        { x: 1, y: 2, z: 1, assetId: p.data.id },
        { x: 2, y: 2, z: 1, assetId: a.data.id }
      ]
    });
    const mirrored = api.cubes.copyBox({
      min: { x: 1, y: 2, z: 1 },
      max: { x: 2, y: 2, z: 1 },
      offset: { x: 4, y: 0, z: 0 },
      mirror: 'x'
    });
    expect(mirrored.ok).toBe(true);
    const afterMirror = api.cubes.get({ bounds: { min: { x: 5, y: 2, z: 1 }, max: { x: 6, y: 2, z: 1 } } });
    expect(afterMirror.ok).toBe(true);
    if (!afterMirror.ok) return;
    const mMap = new Map(afterMirror.data.cubes.map((c) => [`${c.x},${c.y},${c.z}`, c.assetId]));
    expect(mMap.get('5,2,1')).toBe(a.data.id); // swapped x=2 -> local 0 -> x=5
    const mirroredPrismId = mMap.get('6,2,1'); // swapped x=1 -> local 1 -> x=6
    expect(mirroredPrismId).toBeDefined();
    expect(mirroredPrismId).not.toBe(p.data.id);
    const mirroredAsset = api.assets.get(mirroredPrismId!);
    expect(mirroredAsset.ok && mirroredAsset.data.rotation).toEqual({ x: 90, y: 180, z: 0 }); // slope-x!

    // Single undo rolls back BOTH copied cubes and auto-created prism variant!
    expect(api.history.undo().ok).toBe(true);
    expect(api.assets.get(mirroredPrismId!).ok).toBe(false);

    // rotateY: 90 with autoCreateVariants: false keeps original prism asset
    const rotNoVar = api.cubes.copyBox({
      min: { x: 1, y: 2, z: 1 },
      max: { x: 2, y: 2, z: 1 },
      offset: { x: 5, y: 0, z: 5 },
      rotateY: 90,
      autoCreateVariants: false
    });
    expect(rotNoVar.ok).toBe(true);
    // Box (dx=1, dz=0) rotated 90 deg becomes (dx'=0, dz'=1) at x=6, z=6..7:
    // (lx=0,lz=0)->(rx=0,rz=1)->(6,2,7)=p; (lx=1,lz=0)->(rx=0,rz=0)->(6,2,6)=a
    const rotCubes = api.cubes.get({ bounds: { min: { x: 6, y: 2, z: 6 }, max: { x: 6, y: 2, z: 7 } } });
    expect(rotCubes.ok).toBe(true);
    if (!rotCubes.ok) return;
    const rMap = new Map(rotCubes.data.cubes.map((c) => [`${c.x},${c.y},${c.z}`, c.assetId]));
    expect(rMap.get('6,2,6')).toBe(a.data.id);
    expect(rMap.get('6,2,7')).toBe(p.data.id);

    // Rotated box exceeding bounds fails with OUT_OF_BOUNDS
    const oobRot = api.cubes.copyBox({
      min: { x: 1, y: 2, z: 1 },
      max: { x: 4, y: 2, z: 1 },
      offset: { x: 0, y: 0, z: 9 },
      rotateY: 90
    });
    expect(oobRot.ok).toBe(false);
    if (!oobRot.ok) expect(oobRot.error.code).toBe('OUT_OF_BOUNDS');
  });

  it('diagnoses floating clusters, wall anchors, layer overlaps, unused assets, and bounds via inspect.checkIntegrity (AC-12 / QA-22)', () => {
    const { api } = createHarness();
    api.project.create({ size: { x: 8, y: 8, z: 8 }, includeDefaultAsset: false });

    // Empty project is clean with null bounds
    const emptyDiag = api.inspect.checkIntegrity();
    expect(emptyDiag.ok).toBe(true);
    if (!emptyDiag.ok) return;
    expect(emptyDiag.data.isClean).toBe(true);
    expect(emptyDiag.data.bounds.all).toBeNull();

    const a = api.assets.create({ name: 'Solid', color: '#888888' });
    const unused = api.assets.create({ name: 'Unused', color: '#ff0000' });
    const l2 = api.layers.create({ name: 'Layer 2', select: false });
    expect(a.ok && unused.ok && l2.ok).toBe(true);
    if (!a.ok || !unused.ok || !l2.ok) return;

    // Grounded pillar (1,0,1)-(1,1,1), wall-attached shelf (0,5,2)-(1,5,2), floating island (5,5,5)-(6,5,5)
    api.cubes.set({
      cubes: [
        { x: 1, y: 0, z: 1, assetId: a.data.id },
        { x: 1, y: 1, z: 1, assetId: a.data.id },
        { x: 0, y: 5, z: 2, assetId: a.data.id },
        { x: 1, y: 5, z: 2, assetId: a.data.id },
        { x: 5, y: 5, z: 5, assetId: a.data.id },
        { x: 6, y: 5, z: 5, assetId: a.data.id }
      ]
    });
    // Cross-layer overlap at (1,0,1)
    api.cubes.set({
      layerId: l2.data.id,
      cubes: [{ x: 1, y: 0, z: 1, assetId: a.data.id }]
    });

    // Without anchorAxes: both shelf and island float (2 clusters)
    const diagNoWall = api.inspect.checkIntegrity();
    expect(diagNoWall.ok).toBe(true);
    if (!diagNoWall.ok) return;
    expect(diagNoWall.data.isClean).toBe(false);
    expect(diagNoWall.data.floatingClusters).toHaveLength(2);
    expect(diagNoWall.data.layerOverlaps).toHaveLength(1);
    expect(diagNoWall.data.layerOverlaps[0]?.coord).toEqual({ x: 1, y: 0, z: 1 });
    expect(diagNoWall.data.unusedAssetIds).toEqual([unused.data.id]);
    expect(diagNoWall.data.bounds.all).toEqual({ min: { x: 0, y: 0, z: 1 }, max: { x: 6, y: 5, z: 5 } });

    // With anchorAxes: ['minX']: wall-attached shelf is anchored, only island (2 cubes) floats
    const diagWall = api.inspect.checkIntegrity({ groundY: 0, anchorAxes: ['minX'] });
    expect(diagWall.ok).toBe(true);
    if (!diagWall.ok) return;
    expect(diagWall.data.floatingClusters).toHaveLength(1);
    expect(diagWall.data.floatingClusters[0]?.cubeCount).toBe(2);

    // Invalid arguments rejected
    const badGround = api.inspect.checkIntegrity({ groundY: 99 });
    expect(badGround.ok).toBe(false);
    if (!badGround.ok) expect(badGround.error.code).toBe('INVALID_ARGUMENT');

    const badAnchor = api.inspect.checkIntegrity({ anchorAxes: ['roof' as unknown as 'minX'] });
    expect(badAnchor.ok).toBe(false);
    if (!badAnchor.ok) expect(badAnchor.error.code).toBe('INVALID_ARGUMENT');
  });

  it('supports viewport fov control, frameBounds, and captureViews with restoreCamera and validation (AC-15 / QA-23..QA-25)', async () => {
    const { api } = createHarness();
    let camState: { position: { x: number; y: number; z: number }; target: { x: number; y: number; z: number }; fov: number } = {
      position: { x: 10, y: 10, z: 10 },
      target: { x: 4, y: 4, z: 4 },
      fov: 50
    };
    let failOnCall = -1;
    let callIdx = 0;
    const captureSpy = vi.fn(async () => {
      callIdx += 1;
      if (callIdx === failOnCall) return null;
      return `data:image/png;base64,shot${callIdx}`;
    });
    const adapter: ViewportApiAdapter = {
      getCameraState: () => ({ position: { ...camState.position }, target: { ...camState.target }, fov: camState.fov }),
      setCameraState: (next) => {
        camState = {
          position: { ...next.position },
          target: { ...next.target },
          fov: next.fov ?? camState.fov
        };
      },
      setCameraPreset: (preset) => {
        camState = {
          position: preset === 'top' ? { x: 8, y: 30, z: 8 } : { x: 20, y: 16, z: 20 },
          target: { x: 8, y: 8, z: 8 },
          fov: 50
        };
        return { ...camState };
      },
      captureScreenshot: captureSpy,
      captureThumbnail: async () => null
    };
    api.setViewportAdapter(adapter);

    // FOV set + get + reset on preset and project.create
    const setFov = api.viewport.setCamera({ position: { x: 1, y: 2, z: 3 }, target: { x: 0, y: 0, z: 0 }, fov: 75 });
    expect(setFov.ok && setFov.data.fov).toBe(75);
    const gotFov = api.viewport.getCamera();
    expect(gotFov.ok && gotFov.data.fov).toBe(75);

    const presetReset = api.viewport.setCameraPreset('isometric');
    expect(presetReset.ok && presetReset.data.fov).toBe(50);

    api.viewport.setCamera({ position: { x: 1, y: 2, z: 3 }, target: { x: 0, y: 0, z: 0 }, fov: 85 });
    api.project.create({ size: { x: 10, y: 10, z: 10 }, name: 'ResetFov' });
    const afterResetFov = api.viewport.getCamera();
    expect(afterResetFov.ok && afterResetFov.data.fov).toBe(50);

    const lowFov = api.viewport.setCamera({ position: { x: 1, y: 1, z: 1 }, target: { x: 0, y: 0, z: 0 }, fov: 10 });
    expect(lowFov.ok).toBe(false);
    if (!lowFov.ok) expect(lowFov.error.code).toBe('INVALID_ARGUMENT');

    const highFov = api.viewport.setCamera({ position: { x: 1, y: 1, z: 1 }, target: { x: 0, y: 0, z: 0 }, fov: 130 });
    expect(highFov.ok).toBe(false);
    if (!highFov.ok) expect(highFov.error.code).toBe('INVALID_ARGUMENT');

    // frameBounds moves camera to frame target box
    const framed = api.viewport.frameBounds({
      min: { x: 1, y: 1, z: 1 },
      max: { x: 5, y: 3, z: 5 },
      direction: 'isometric',
      padding: 1.2
    });
    expect(framed.ok).toBe(true);
    if (!framed.ok) return;
    expect(framed.data.target).toEqual({ x: 3.5, y: 2.5, z: 3.5 });

    const badFrame = api.viewport.frameBounds({
      min: { x: 5, y: 1, z: 1 },
      max: { x: 1, y: 3, z: 5 }
    });
    expect(badFrame.ok).toBe(false);
    if (!badFrame.ok) expect(badFrame.error.code).toBe('INVALID_ARGUMENT');

    // captureViews captures multiple views independently (without leaking FOV across views) and restores original camera
    api.viewport.setCamera({ position: { x: 9, y: 8, z: 7 }, target: { x: 1, y: 2, z: 3 }, fov: 62 });
    const viewsRes = await api.viewport.captureViews([
      { name: 'iso', preset: 'isometric', width: 256, height: 256 },
      { name: 'custom', camera: { position: { x: 4, y: 5, z: 6 }, target: { x: 0, y: 0, z: 0 }, fov: 70 } },
      { name: 'box', frameBounds: { min: { x: 0, y: 0, z: 0 }, max: { x: 3, y: 3, z: 3 } } },
      { name: 'camNoFov', camera: { position: { x: 2, y: 3, z: 4 }, target: { x: 0, y: 0, z: 0 } } }
    ]);
    expect(viewsRes.ok).toBe(true);
    if (!viewsRes.ok) return;
    expect(viewsRes.data.views).toHaveLength(4);
    expect(viewsRes.data.views.map((v) => v.name)).toEqual(['iso', 'custom', 'box', 'camNoFov']);
    // AC-18: each captured view reports its applied camera state and does not inherit previous view FOV
    expect(viewsRes.data.views[0]?.camera).toEqual({
      position: { x: 20, y: 16, z: 20 },
      target: { x: 8, y: 8, z: 8 },
      fov: 50
    });
    expect(viewsRes.data.views[1]?.camera).toEqual({
      position: { x: 4, y: 5, z: 6 },
      target: { x: 0, y: 0, z: 0 },
      fov: 70
    });
    expect(viewsRes.data.views[2]?.camera.target).toEqual({ x: 2, y: 2, z: 2 });
    expect(viewsRes.data.views[2]?.camera.fov).toBe(62);
    expect(viewsRes.data.views[3]?.camera).toEqual({
      position: { x: 2, y: 3, z: 4 },
      target: { x: 0, y: 0, z: 0 },
      fov: 62
    });
    const restored = api.viewport.getCamera();
    expect(restored.ok && restored.data).toEqual({
      position: { x: 9, y: 8, z: 7 },
      target: { x: 1, y: 2, z: 3 },
      fov: 62
    });

    // Failure mid-capture returns ok: false AND restores camera
    callIdx = 0;
    failOnCall = 2;
    const midFail = await api.viewport.captureViews([
      { name: 'v1', preset: 'front' },
      { name: 'v2', preset: 'top' }
    ]);
    expect(midFail.ok).toBe(false);
    if (!midFail.ok) expect(midFail.error.code).toBe('VIEWPORT_UNAVAILABLE');
    const afterMidFailCam = api.viewport.getCamera();
    expect(afterMidFailCam.ok && afterMidFailCam.data.fov).toBe(62);
    failOnCall = -1;

    // Validation: empty, >12 views, duplicate name, inside history.batch()
    const emptyViews = await api.viewport.captureViews([]);
    expect(emptyViews.ok).toBe(false);
    const tooMany = await api.viewport.captureViews(
      Array.from({ length: 13 }, (_, i) => ({ name: `v${i}`, preset: 'front' as const }))
    );
    expect(tooMany.ok).toBe(false);
    if (!tooMany.ok) expect(tooMany.error.code).toBe('INVALID_ARGUMENT');

    const dupName = await api.viewport.captureViews([
      { name: 'same', preset: 'front' },
      { name: 'same', preset: 'top' }
    ]);
    expect(dupName.ok).toBe(false);
    if (!dupName.ok) expect(dupName.error.code).toBe('INVALID_ARGUMENT');

    const batchAsync = api.history.batch(() => {
      void api.viewport.captureViews([{ name: 'a', preset: 'front' }]);
      return true;
    });
    expect(batchAsync.ok).toBe(false);
    if (!batchAsync.ok) expect(batchAsync.error.code).toBe('INVALID_ARGUMENT');
  });

  it('supports cubes.moveBox with overlap, cross-layer, skipEmpty, mirror/rotateY/autoCreateVariants, and atomic rollback (AC-19)', () => {
    const { api } = createHarness();
    api.project.create({ size: { x: 12, y: 8, z: 12 }, includeDefaultAsset: false });
    const a = api.assets.create({ name: 'A', color: '#aaaaaa' });
    const b = api.assets.create({ name: 'B', color: '#444444' });
    const p = api.assets.create({ name: 'RampX', color: '#bb6633', shape: 'prism', prismOrientation: 'slope+x' });
    const l2 = api.layers.create({ name: 'Layer 2', select: false });
    expect(a.ok && b.ok && p.ok && l2.ok).toBe(true);
    if (!a.ok || !b.ok || !p.ok || !l2.ok) return;

    // Place 2x1x1 furniture piece at (1,1,1)-(2,1,1)
    api.cubes.set({
      cubes: [
        { x: 1, y: 1, z: 1, assetId: p.data.id },
        { x: 2, y: 1, z: 1, assetId: a.data.id }
      ]
    });

    // Overlapping move by +1 on X with mirror:'x' and autoCreateVariants:true
    const moved = api.cubes.moveBox({
      min: { x: 1, y: 1, z: 1 },
      max: { x: 2, y: 1, z: 1 },
      offset: { x: 1, y: 0, z: 0 },
      mirror: 'x'
    });
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    expect(moved.data.movedCount).toBe(2);
    // (1,1,1): p->null, (2,1,1): a->a (unchanged), (3,1,1): null->p' => 2 changed cells
    expect(moved.data.changedCount).toBe(2);

    const afterMove = api.cubes.get();
    expect(afterMove.ok).toBe(true);
    if (!afterMove.ok) return;
    const map1 = new Map(afterMove.data.cubes.map((c) => [`${c.x},${c.y},${c.z}`, c.assetId]));
    expect(map1.has('1,1,1')).toBe(false); // vacated
    expect(map1.get('2,1,1')).toBe(a.data.id); // swapped x=2 -> lx=0 -> x=2
    const derivedId = map1.get('3,1,1'); // swapped x=1 -> lx=1 -> x=3
    expect(derivedId).toBeDefined();
    expect(derivedId).not.toBe(p.data.id);
    const derivedAsset = api.assets.get(derivedId!);
    expect(derivedAsset.ok && derivedAsset.data.rotation).toEqual({ x: 90, y: 180, z: 0 }); // slope-x

    // Single Undo restores source positions AND removes auto-derived prism variant
    expect(api.history.undo().ok).toBe(true);
    expect(api.assets.get(derivedId!).ok).toBe(false);
    const afterUndo = api.cubes.get();
    expect(afterUndo.ok).toBe(true);
    if (!afterUndo.ok) return;
    const undoMap = new Map(afterUndo.data.cubes.map((c) => [`${c.x},${c.y},${c.z}`, c.assetId]));
    expect(undoMap.get('1,1,1')).toBe(p.data.id);
    expect(undoMap.get('2,1,1')).toBe(a.data.id);
    expect(undoMap.size).toBe(2);

    // Cross-layer move with rotateY:90, skipEmpty:false clears destination empty slots too
    api.cubes.set({
      layerId: l2.data.id,
      cubes: [{ x: 6, y: 1, z: 6, assetId: b.data.id }]
    });
    const crossMove = api.cubes.moveBox({
      targetLayerId: l2.data.id,
      min: { x: 1, y: 1, z: 1 },
      max: { x: 2, y: 1, z: 2 },
      offset: { x: 4, y: 0, z: 4 },
      skipEmpty: false,
      rotateY: 90,
      autoCreateVariants: false
    });
    expect(crossMove.ok).toBe(true);
    if (!crossMove.ok) return;
    expect(crossMove.data.movedCount).toBe(2);
    const l1After = api.cubes.get();
    expect(l1After.ok && l1After.data.count).toBe(0);
    const l2After = api.cubes.get({ layerId: l2.data.id });
    expect(l2After.ok).toBe(true);
    if (!l2After.ok) return;
    const l2Map = new Map(l2After.data.cubes.map((c) => [`${c.x},${c.y},${c.z}`, c.assetId]));
    // (1,1,1) lx=0,lz=0 -> rx=0,rz=1 -> (5,1,6)=p; (2,1,1) lx=1,lz=0 -> rx=0,rz=0 -> (5,1,5)=a
    // (6,1,6) was covered by empty source cell (1,1,2) so skipEmpty:false cleared it!
    expect(l2Map.get('5,1,5')).toBe(a.data.id);
    expect(l2Map.get('5,1,6')).toBe(p.data.id);
    expect(l2Map.has('6,1,6')).toBe(false);

    // Out-of-bounds move fails atomically leaving source intact
    const oob = api.cubes.moveBox({
      sourceLayerId: l2.data.id,
      min: { x: 5, y: 1, z: 5 },
      max: { x: 5, y: 1, z: 6 },
      offset: { x: 10, y: 0, z: 0 }
    });
    expect(oob.ok).toBe(false);
    if (!oob.ok) expect(oob.error.code).toBe('OUT_OF_BOUNDS');
    const l2StillIntact = api.cubes.get({ layerId: l2.data.id });
    expect(l2StillIntact.ok && l2StillIntact.data.count).toBe(2);
  });

  it('supports cubes.set optional origin, mirror, rotateY, and autoCreateVariants (AC-20)', () => {
    const { api } = createHarness();
    api.project.create({ size: { x: 12, y: 8, z: 12 }, includeDefaultAsset: false });
    const a = api.assets.create({ name: 'A', color: '#aaaaaa' });
    const p = api.assets.create({ name: 'RampZ', color: '#3366bb', shape: 'prism', prismOrientation: 'slope+z' });
    expect(a.ok && p.ok).toBe(true);
    if (!a.ok || !p.ok) return;

    // Place local-space 2x1x1 furniture with origin + rotateY:90 + autoCreateVariants:true
    // Local: (0,0,0)=p(slope+z), (1,0,0)=a -> dx=1, dz=0
    // rotateY:90: (lx=0,lz=0)->(0,1), (lx=1,lz=0)->(0,0); origin(4,1,3) -> (4,1,4)=p'(slope+x), (4,1,3)=a
    const placed = api.cubes.set({
      origin: { x: 4, y: 1, z: 3 },
      rotateY: 90,
      cubes: [
        { x: 0, y: 0, z: 0, assetId: p.data.id },
        { x: 1, y: 0, z: 0, assetId: a.data.id }
      ]
    });
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;
    expect(placed.data.changedCount).toBe(2);

    const got = api.cubes.get();
    expect(got.ok).toBe(true);
    if (!got.ok) return;
    const gmap = new Map(got.data.cubes.map((c) => [`${c.x},${c.y},${c.z}`, c.assetId]));
    expect(gmap.get('4,1,3')).toBe(a.data.id);
    const rotPrismId = gmap.get('4,1,4');
    expect(rotPrismId).toBeDefined();
    expect(rotPrismId).not.toBe(p.data.id);
    const rotPrism = api.assets.get(rotPrismId!);
    expect(rotPrism.ok && rotPrism.data.rotation).toEqual({ x: 270, y: 0, z: 0 }); // slope+x

    // Single Undo rolls back both cubes and auto-derived prism
    expect(api.history.undo().ok).toBe(true);
    expect(api.assets.get(rotPrismId!).ok).toBe(false);
    const afterUndo = api.cubes.get();
    expect(afterUndo.ok && afterUndo.data.count).toBe(0);

    // Out of bounds after applying origin fails atomically
    const oob = api.cubes.set({
      origin: { x: 11, y: 0, z: 0 },
      cubes: [
        { x: 0, y: 0, z: 0, assetId: a.data.id },
        { x: 1, y: 0, z: 0, assetId: a.data.id }
      ]
    });
    expect(oob.ok).toBe(false);
    if (!oob.ok) expect(oob.error.code).toBe('OUT_OF_BOUNDS');
    const stillEmpty = api.cubes.get();
    expect(stillEmpty.ok && stillEmpty.data.count).toBe(0);

    // Invalid option fails with INVALID_ARGUMENT
    const badRot = api.cubes.set({
      rotateY: 45 as unknown as 90,
      cubes: [{ x: 0, y: 0, z: 0, assetId: a.data.id }]
    });
    expect(badRot.ok).toBe(false);
    if (!badRot.ok) expect(badRot.error.code).toBe('INVALID_ARGUMENT');
  });

  it('supports inspect.checkIntegrity connectivity 6, 18, and 26 (AC-21)', () => {
    const { api } = createHarness();
    api.project.create({ size: { x: 8, y: 8, z: 8 }, includeDefaultAsset: false });
    const a = api.assets.create({ name: 'Beam', color: '#cccccc' });
    expect(a.ok).toBe(true);
    if (!a.ok) return;

    // Ground anchor at (0,0,0)
    // Edge-diagonal step (planar diagonal) at (1,1,0) -> Manhattan=2 (connected in 18 & 26, floating in 6)
    // Vertex-diagonal step (3D diagonal) at (2,2,1) -> Manhattan=3 from (1,1,0) (connected in 26 only)
    api.cubes.set({
      cubes: [
        { x: 0, y: 0, z: 0, assetId: a.data.id },
        { x: 1, y: 1, z: 0, assetId: a.data.id },
        { x: 2, y: 2, z: 1, assetId: a.data.id }
      ]
    });

    const diag6 = api.inspect.checkIntegrity({ connectivity: 6 });
    expect(diag6.ok).toBe(true);
    if (!diag6.ok) return;
    expect(diag6.data.isClean).toBe(false);
    expect(diag6.data.floatingClusters).toHaveLength(2);

    const diag18 = api.inspect.checkIntegrity({ connectivity: 18 });
    expect(diag18.ok).toBe(true);
    if (!diag18.ok) return;
    expect(diag18.data.isClean).toBe(false);
    expect(diag18.data.floatingClusters).toHaveLength(1);
    expect(diag18.data.floatingClusters[0]?.coords).toEqual([{ x: 2, y: 2, z: 1 }]);

    const diag26 = api.inspect.checkIntegrity({ connectivity: 26 });
    expect(diag26.ok).toBe(true);
    if (!diag26.ok) return;
    expect(diag26.data.isClean).toBe(true);
    expect(diag26.data.floatingClusters).toHaveLength(0);

    // Invalid connectivity rejected
    const badConn = api.inspect.checkIntegrity({ connectivity: 12 as unknown as 6 });
    expect(badConn.ok).toBe(false);
    if (!badConn.ok) expect(badConn.error.code).toBe('INVALID_ARGUMENT');
  });
});
