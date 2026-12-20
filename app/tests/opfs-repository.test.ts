import { describe, expect, it } from 'vitest';
import {
  OpfsProjectRepository,
  type OpfsDirectoryHandleLike,
  type OpfsFileHandleLike
} from '../src/io/opfs-repository.ts';
import { TextureAssetManager, type TextureUrlAdapter } from '../src/model/texture-manager.ts';
import { DEFAULT_LAYER_ID, DEFAULT_LAYER_NAME, toCoordKey } from '../src/model/types.ts';

class MemoryFileHandle implements OpfsFileHandleLike {
  readonly kind = 'file' as const;
  readonly name: string;
  private blob: Blob = new Blob([]);

  constructor(name: string, initial?: Blob | string) {
    this.name = name;
    if (typeof initial === 'string') {
      this.blob = new Blob([initial], { type: 'application/json' });
    } else if (initial) {
      this.blob = initial;
    }
  }

  async getFile(): Promise<Blob> {
    return this.blob;
  }

  async createWritable() {
    let buffer: Blob = new Blob([]);
    return {
      write: async (data: Blob | Uint8Array | string) => {
        if (typeof data === 'string') {
          buffer = new Blob([data], { type: 'application/json' });
        } else if (data instanceof Uint8Array) {
          const copy = new Uint8Array(data.byteLength);
          copy.set(data);
          buffer = new Blob([copy.buffer]);
        } else {
          buffer = data;
        }
      },
      close: async () => {
        this.blob = buffer;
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

  async getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<OpfsDirectoryHandleLike> {
    const existing = this.children.get(name);
    if (existing) {
      if (existing.kind !== 'directory') {
        throw new Error(`Not a directory: ${name}`);
      }
      return existing;
    }
    if (!options?.create) {
      throw new Error(`Missing directory: ${name}`);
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
      throw new Error(`Missing file: ${name}`);
    }
    const created = new MemoryFileHandle(name);
    this.children.set(name, created);
    return created;
  }

  async removeEntry(name: string): Promise<void> {
    if (!this.children.has(name)) {
      throw new Error(`Missing entry: ${name}`);
    }
    this.children.delete(name);
  }

  async *entries(): AsyncIterableIterator<[string, OpfsDirectoryHandleLike | OpfsFileHandleLike]> {
    for (const pair of this.children.entries()) {
      yield pair;
    }
  }
}

function createMockTextureManager() {
  let seq = 1;
  const revoked: string[] = [];
  const adapter: TextureUrlAdapter = {
    createObjectUrl: () => `blob:opfs-tex-${seq++}`,
    revokeObjectUrl: (url) => revoked.push(url),
    verifyImageDecode: async () => true
  };
  return { manager: new TextureAssetManager(adapter), revoked };
}

describe('OpfsProjectRepository (R002:FR-001..FR-004, NFR-002)', () => {
  it('saves, lists with 64x64 thumbnail, loads with textures and custom keys, and deletes projects', async () => {
    const root = new MemoryDirectoryHandle('opfs-root');
    const thumbUrls: string[] = [];
    const repo = new OpfsProjectRepository({
      getRootDirectory: async () => root,
      createObjectUrl: (blob) => {
        const u = `blob:thumb-${thumbUrls.length + 1}-${blob.size}`;
        thumbUrls.push(u);
        return u;
      }
    });

    expect(await repo.isAvailable()).toBe(true);

    const { manager } = createMockTextureManager();
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
    const texUpload = await manager.loadFromFile(
      new File([pngBytes.buffer], 'grass.png', { type: 'image/png' })
    );
    expect(texUpload.ok).toBe(true);
    if (!texUpload.ok) return;

    const thumbBlob = new Blob([pngBytes.buffer], { type: 'image/png' });
    const cubeCoord = toCoordKey({ x: 2, y: 1, z: 3 });

    await repo.saveProject(
      {
        id: 'uuid-1',
        name: 'Meadow',
        maxSize: { x: 16, y: 12, z: 16 },
        layers: [
          { id: DEFAULT_LAYER_ID, name: DEFAULT_LAYER_NAME, visible: true },
          { id: 'layer-2', name: 'Props', visible: false }
        ],
        assets: [
          {
            id: 'asset-1',
            name: 'Grass',
            color: '#44aa55',
            opacity: 90,
            texture: texUpload.texture,
            keys: { key0: 'spawn', key1: '', key2: '', key3: '', key4: '', key5: 'safe' },
            shape: 'prism',
            rotation: { x: 90, y: 180, z: 270 }
          }
        ],
        layerCubes: new Map([
          [DEFAULT_LAYER_ID, new Map([[cubeCoord, 'asset-1']])],
          ['layer-2', new Map([[cubeCoord, 'asset-1']])]
        ]),
        thumbnailBlob: thumbBlob
      },
      manager
    );

    const list = await repo.listProjects();
    expect(list).toHaveLength(1);
    expect(list[0]!.id).toBe('uuid-1');
    expect(list[0]!.name).toBe('Meadow');
    expect(list[0]!.maxSize).toEqual({ x: 16, y: 12, z: 16 });
    expect(list[0]!.thumbnailUrl).toMatch(/^blob:thumb-/);

    // Load into a fresh TextureAssetManager and verify full v2 round-trip (layers + overlap)
    const { manager: loadMgr } = createMockTextureManager();
    const loaded = await repo.loadProject('uuid-1', loadMgr);
    expect(loaded.meta.name).toBe('Meadow');
    expect(loaded.maxSize).toEqual({ x: 16, y: 12, z: 16 });
    expect(loaded.layers).toEqual([
      { id: DEFAULT_LAYER_ID, name: DEFAULT_LAYER_NAME, visible: true },
      { id: 'layer-2', name: 'Props', visible: false }
    ]);
    expect(loaded.assets[0]!.keys.key0).toBe('spawn');
    expect(loaded.assets[0]!.keys.key5).toBe('safe');
    expect(loaded.assets[0]!.shape).toBe('prism');
    expect(loaded.assets[0]!.rotation).toEqual({ x: 90, y: 180, z: 270 });
    expect(loaded.assets[0]!.texture?.fileName).toBe('grass.png');
    expect(loaded.layerCubes.get(DEFAULT_LAYER_ID)?.get(cubeCoord)).toBe('asset-1');
    expect(loaded.layerCubes.get('layer-2')?.get(cubeCoord)).toBe('asset-1');

    // Delete removes project permanently from OPFS
    await repo.deleteProject('uuid-1');
    expect(await repo.listProjects()).toHaveLength(0);
  });

  it('reports unavailable cleanly when OPFS access throws (AC-011)', async () => {
    const repo = new OpfsProjectRepository({
      getRootDirectory: async () => {
        throw new Error('SecurityError: OPFS unavailable');
      }
    });
    expect(await repo.isAvailable()).toBe(false);
  });
});
