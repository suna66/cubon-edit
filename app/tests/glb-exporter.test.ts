// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { GlbExporter } from '../src/io/glb-exporter.ts';
import { TextureAssetManager, type TextureUrlAdapter } from '../src/model/texture-manager.ts';
import { DEFAULT_LAYER_ID, DEFAULT_LAYER_NAME, toCoordKey } from '../src/model/types.ts';

function createMockTextureManager() {
  let seq = 1;
  const adapter: TextureUrlAdapter = {
    createObjectUrl: () => `blob:glb-tex-${seq++}`,
    revokeObjectUrl: () => {},
    verifyImageDecode: async () => true
  };
  return new TextureAssetManager(adapter);
}

function extractGltfJsonChunk(glbBuffer: ArrayBuffer): Record<string, unknown> {
  const view = new DataView(glbBuffer);
  // Header: magic (0..4) = 'glTF', version (4..8) = 2, length (8..12)
  const magic = String.fromCharCode(
    view.getUint8(0),
    view.getUint8(1),
    view.getUint8(2),
    view.getUint8(3)
  );
  expect(magic).toBe('glTF');
  expect(view.getUint32(4, true)).toBe(2);

  // First chunk at byte 12: chunkLength (12..16), chunkType (16..20) = 0x4E4F534A ('JSON')
  const jsonLength = view.getUint32(12, true);
  expect(view.getUint32(16, true)).toBe(0x4e4f534a);
  const jsonBytes = new Uint8Array(glbBuffer, 20, jsonLength);
  return JSON.parse(new TextDecoder().decode(jsonBytes)) as Record<string, unknown>;
}

describe('GlbExporter (R002:FR-008, AC-010)', () => {
  it('returns EMPTY_MAP when no cubes are placed', async () => {
    const exporter = new GlbExporter();
    const manager = createMockTextureManager();
    const res = await exporter.exportToGlb(
      {
        maxSize: { x: 16, y: 16, z: 16 },
        layers: [{ id: DEFAULT_LAYER_ID, name: DEFAULT_LAYER_NAME, visible: true }],
        assets: [
          {
            id: 'asset-1',
            name: 'Cube 1',
            color: '#ffffff',
            opacity: 100,
            texture: null,
            keys: { key0: '', key1: '', key2: '', key3: '', key4: '', key5: '' },
            shape: 'cube',
            rotation: { x: 0, y: 0, z: 0 }
          }
        ],
        layerCubes: new Map([[DEFAULT_LAYER_ID, new Map()]])
      },
      manager
    );
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.errorCode).toBe('EMPTY_MAP');
    }
  });

  it('exports valid binary GLB merging cubes per asset with BLEND alpha and custom key extras', async () => {
    const exporter = new GlbExporter();
    const manager = createMockTextureManager();

    const cubes = new Map<string, string>([
      [toCoordKey({ x: 0, y: 0, z: 0 }), 'asset-solid'],
      [toCoordKey({ x: 1, y: 0, z: 0 }), 'asset-solid'],
      [toCoordKey({ x: 2, y: 1, z: 0 }), 'asset-glass']
    ]);

    const res = await exporter.exportToGlb(
      {
        maxSize: { x: 16, y: 16, z: 16 },
        layers: [{ id: DEFAULT_LAYER_ID, name: DEFAULT_LAYER_NAME, visible: true }],
        assets: [
          {
            id: 'asset-solid',
            name: 'Stone',
            color: '#ff0000',
            opacity: 100,
            texture: null,
            keys: { key0: 'wall', key1: '', key2: '', key3: '', key4: '', key5: 'solid' },
            shape: 'cube',
            rotation: { x: 0, y: 0, z: 0 }
          },
          {
            id: 'asset-glass',
            name: 'Glass',
            color: '#00aaff',
            opacity: 50,
            texture: null,
            keys: { key0: 'window', key1: '', key2: '', key3: '', key4: '', key5: '' },
            shape: 'cube',
            rotation: { x: 0, y: 0, z: 0 }
          }
        ],
        layerCubes: new Map([[DEFAULT_LAYER_ID, cubes]])
      },
      manager
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const buffer = await res.blob.arrayBuffer();
    const gltf = extractGltfJsonChunk(buffer);
    const nodes = gltf.nodes as Array<Record<string, unknown>>;
    const meshes = gltf.meshes as Array<Record<string, unknown>>;
    const materials = gltf.materials as Array<Record<string, unknown>>;

    // 2 assets used -> 2 merged meshes (3 cubes total combined by asset)
    expect(meshes).toHaveLength(2);
    expect(materials).toHaveLength(2);

    const glassMat = materials.find((m) => m.name === 'Glass')!;
    expect(glassMat.alphaMode).toBe('BLEND');
    const glassExtras = glassMat.extras as { assetId: string; keys: Record<string, string> };
    expect(glassExtras.keys.key0).toBe('window');

    const stoneNode = nodes.find((n) => n.name === 'Stone')!;
    const extras = stoneNode.extras as { assetId: string; keys: Record<string, string> };
    expect(extras.assetId).toBe('asset-solid');
    expect(extras.keys.key0).toBe('wall');
    expect(extras.keys.key5).toBe('solid');
  });

  it('exports only visible layers at full asset opacity without inactive-layer dimming (CHG-0006)', async () => {
    const exporter = new GlbExporter();
    const manager = createMockTextureManager();

    const res = await exporter.exportToGlb(
      {
        maxSize: { x: 8, y: 8, z: 8 },
        layers: [
          { id: 'layer-1', name: 'Layer 1', visible: true },
          { id: 'layer-2', name: 'Hidden', visible: false }
        ],
        assets: [
          {
            id: 'visible-asset',
            name: 'Visible',
            color: '#ffffff',
            opacity: 100,
            texture: null,
            keys: { key0: '', key1: '', key2: '', key3: '', key4: '', key5: '' },
            shape: 'cube',
            rotation: { x: 0, y: 0, z: 0 }
          },
          {
            id: 'hidden-asset',
            name: 'HiddenAsset',
            color: '#000000',
            opacity: 100,
            texture: null,
            keys: { key0: '', key1: '', key2: '', key3: '', key4: '', key5: '' },
            shape: 'cube',
            rotation: { x: 0, y: 0, z: 0 }
          }
        ],
        layerCubes: new Map([
          ['layer-1', new Map([[toCoordKey({ x: 0, y: 0, z: 0 }), 'visible-asset']])],
          ['layer-2', new Map([[toCoordKey({ x: 1, y: 0, z: 0 }), 'hidden-asset']])]
        ])
      },
      manager
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const gltf = extractGltfJsonChunk(await res.blob.arrayBuffer());
    const materials = gltf.materials as Array<Record<string, unknown>>;
    expect(materials).toHaveLength(1);
    expect(materials[0]!.name).toBe('Visible');
    expect(materials[0]!.alphaMode).toBeUndefined();
  });

  it('exports rotated prism geometry with 18 vertices / 24 indices inside cell bounds (CHG-0007)', async () => {
    const exporter = new GlbExporter();
    const manager = createMockTextureManager();

    const res = await exporter.exportToGlb(
      {
        maxSize: { x: 4, y: 4, z: 4 },
        layers: [{ id: 'layer-1', name: 'Layer 1', visible: true }],
        assets: [
          {
            id: 'prism-1',
            name: 'Ramp',
            color: '#33aaee',
            opacity: 100,
            texture: null,
            keys: { key0: 'ramp', key1: '', key2: '', key3: '', key4: '', key5: '' },
            shape: 'prism',
            rotation: { x: 0, y: 90, z: 0 }
          }
        ],
        layerCubes: new Map([['layer-1', new Map([[toCoordKey({ x: 2, y: 0, z: 1 }), 'prism-1']])]])
      },
      manager
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const gltf = extractGltfJsonChunk(await res.blob.arrayBuffer());
    const accessors = gltf.accessors as Array<Record<string, unknown>>;
    const posAccessor = accessors.find((a) => a.type === 'VEC3' && a.count === 18)!;
    const idxAccessor = accessors.find((a) => a.type === 'SCALAR' && a.count === 24)!;
    expect(posAccessor).toBeDefined();
    expect(idxAccessor).toBeDefined();
    const min = posAccessor.min as number[];
    const max = posAccessor.max as number[];
    expect(min[0]!).toBeCloseTo(2, 5);
    expect(max[0]!).toBeCloseTo(3, 5);
    expect(min[1]!).toBeCloseTo(0, 5);
    expect(max[1]!).toBeCloseTo(1, 5);
    expect(min[2]!).toBeCloseTo(1, 5);
    expect(max[2]!).toBeCloseTo(2, 5);
  });
});
