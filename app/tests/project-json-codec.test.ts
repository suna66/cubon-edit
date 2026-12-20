import { describe, expect, it } from 'vitest';
import { ProjectJsonCodec } from '../src/io/project-json-codec.ts';
import { TextureAssetManager, type TextureUrlAdapter } from '../src/model/texture-manager.ts';
import { DEFAULT_LAYER_ID, DEFAULT_LAYER_NAME, toCoordKey, type CubeAsset } from '../src/model/types.ts';

function createMockTextureManager(decodeResult = true) {
  let seq = 1;
  const revoked: string[] = [];
  const adapter: TextureUrlAdapter = {
    createObjectUrl: () => `blob:json-tex-${seq++}`,
    revokeObjectUrl: (url) => revoked.push(url),
    verifyImageDecode: async () => decodeResult
  };
  return { manager: new TextureAssetManager(adapter), revoked };
}

describe('ProjectJsonCodec (R002:FR-005..FR-007, NFR-003)', () => {
  it('exports with embedded Base64 textures and re-imports full assets, keys, and cubes (AC-005, AC-007)', async () => {
    const { manager } = createMockTextureManager();
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 5, 6, 7, 8]);
    const uploaded = await manager.loadFromFile(
      new File([pngBytes.buffer], 'wall.png', { type: 'image/png' })
    );
    expect(uploaded.ok).toBe(true);
    if (!uploaded.ok) return;

    const assets: CubeAsset[] = [
      {
        id: 'asset-1',
        name: 'Wall',
        color: '#8899aa',
        opacity: 80,
        texture: uploaded.texture,
        keys: { key0: 'solid', key1: 'destructible', key2: '', key3: '', key4: '', key5: '' },
        shape: 'prism',
        rotation: { x: 0, y: 90, z: 270 }
      }
    ];
    const coord = toCoordKey({ x: 3, y: 2, z: 1 });
    const codec = new ProjectJsonCodec();
    const jsonText = await codec.serialize(
      {
        projectName: 'Fortress',
        maxSize: { x: 20, y: 10, z: 20 },
        layers: [
          { id: DEFAULT_LAYER_ID, name: DEFAULT_LAYER_NAME, visible: true },
          { id: 'layer-2', name: 'Overlay', visible: false }
        ],
        assets,
        layerCubes: new Map([
          [DEFAULT_LAYER_ID, new Map([[coord, 'asset-1']])],
          ['layer-2', new Map([[coord, 'asset-1']])]
        ])
      },
      manager,
      { embedTextures: true }
    );

    const parsedObj = JSON.parse(jsonText) as Record<string, unknown>;
    expect(parsedObj.schemaVersion).toBe(2);

    const { manager: importMgr } = createMockTextureManager();
    const imported = await codec.parseAndValidate(jsonText, 'fallback', importMgr);
    expect(imported.ok).toBe(true);
    if (!imported.ok) return;

    expect(imported.projectName).toBe('Fortress');
    expect(imported.maxSize).toEqual({ x: 20, y: 10, z: 20 });
    expect(imported.layers).toEqual([
      { id: DEFAULT_LAYER_ID, name: DEFAULT_LAYER_NAME, visible: true },
      { id: 'layer-2', name: 'Overlay', visible: false }
    ]);
    expect(imported.assets[0]!.keys.key0).toBe('solid');
    expect(imported.assets[0]!.keys.key1).toBe('destructible');
    expect(imported.assets[0]!.shape).toBe('prism');
    expect(imported.assets[0]!.rotation).toEqual({ x: 0, y: 90, z: 270 });
    expect(imported.assets[0]!.texture?.fileName).toBe('wall.png');
    expect(imported.layerCubes.get(DEFAULT_LAYER_ID)?.get(coord)).toBe('asset-1');
    expect(imported.layerCubes.get('layer-2')?.get(coord)).toBe('asset-1');
    expect(imported.missingTextureFileNames).toEqual([]);
  });

  it('exports filename-only when embedTextures=false and restores solid color with warning on import (AC-006, AC-008)', async () => {
    const { manager } = createMockTextureManager();
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
    const uploaded = await manager.loadFromFile(
      new File([pngBytes.buffer], 'oak.png', { type: 'image/png' })
    );
    expect(uploaded.ok).toBe(true);
    if (!uploaded.ok) return;

    const codec = new ProjectJsonCodec();
    const jsonText = await codec.serialize(
      {
        projectName: 'Cabin',
        maxSize: { x: 16, y: 16, z: 16 },
        layers: [{ id: DEFAULT_LAYER_ID, name: DEFAULT_LAYER_NAME, visible: true }],
        assets: [
          {
            id: 'asset-1',
            name: 'Wood',
            color: '#aa7744',
            opacity: 100,
            texture: uploaded.texture,
            keys: { key0: '', key1: '', key2: '', key3: '', key4: '', key5: '' },
            shape: 'cube',
            rotation: { x: 0, y: 0, z: 0 }
          }
        ],
        layerCubes: new Map([[DEFAULT_LAYER_ID, new Map()]])
      },
      manager,
      { embedTextures: false }
    );

    expect(jsonText).toContain('"fileName": "oak.png"');
    expect(jsonText).not.toContain('dataBase64');

    const { manager: importMgr } = createMockTextureManager();
    const imported = await codec.parseAndValidate(jsonText, 'Cabin', importMgr);
    expect(imported.ok).toBe(true);
    if (!imported.ok) return;

    expect(imported.assets[0]!.texture).toBeNull();
    expect(imported.missingTextureFileNames).toEqual(['oak.png']);
  });

  it('rejects prototype pollution, invalid schema/refs, and rolls back decoded textures on failure (AC-009)', async () => {
    const codec = new ProjectJsonCodec();
    const { manager } = createMockTextureManager();

    const badJson = await codec.parseAndValidate('{invalid', 'fallback', manager);
    expect(badJson.ok).toBe(false);
    if (!badJson.ok) expect(badJson.errorCode).toBe('INVALID_JSON');

    const protoPollution = await codec.parseAndValidate(
      JSON.stringify({
        schemaVersion: 1,
        projectName: 'Evil',
        maxSize: { x: 16, y: 16, z: 16 },
        assets: [],
        cubes: [],
        __proto__: { polluted: true }
      }).replace('"__proto__"', '"__proto__"'),
      'fallback',
      manager
    );
    // Test raw JSON string containing __proto__ key explicitly
    const protoRaw = await codec.parseAndValidate(
      '{"schemaVersion":1,"projectName":"Evil","maxSize":{"x":16,"y":16,"z":16},"assets":[],"cubes":[],"__proto__":{"polluted":true}}',
      'fallback',
      manager
    );
    expect(protoPollution.ok).toBe(true); // Note: JSON.stringify omits Object.prototype.__proto__
    expect(protoRaw.ok).toBe(false);
    if (!protoRaw.ok) expect(protoRaw.errorCode).toBe('INVALID_STRUCTURE');

    const badRef = await codec.parseAndValidate(
      JSON.stringify({
        schemaVersion: 1,
        maxSize: { x: 8, y: 8, z: 8 },
        assets: [],
        cubes: [{ x: 0, y: 0, z: 0, assetId: 'missing' }]
      }),
      'fallback',
      manager
    );
    expect(badRef.ok).toBe(false);
    if (!badRef.ok) expect(badRef.errorCode).toBe('INVALID_CUBE_REF');

    // First valid texture followed by corrupted second texture must revoke first texture URL
    const validBase64 = 'iVBORw0KGgoAAAANSUhEUg==';
    const { manager: rollbackMgr, revoked } = createMockTextureManager(true);
    const badSecondTex = await codec.parseAndValidate(
      JSON.stringify({
        schemaVersion: 1,
        maxSize: { x: 8, y: 8, z: 8 },
        assets: [
          {
            id: 'a1',
            name: 'Valid',
            color: '#ffffff',
            opacity: 100,
            texture: { fileName: 'a.png', mimeType: 'image/png', dataBase64: validBase64 }
          },
          {
            id: 'a2',
            name: 'Corrupt',
            color: '#ffffff',
            opacity: 100,
            texture: { fileName: 'b.png', mimeType: 'image/png', dataBase64: '!!!not-base64!!!' }
          }
        ],
        cubes: []
      }),
      'fallback',
      rollbackMgr
    );
    expect(badSecondTex.ok).toBe(false);
    expect(revoked).toContain('blob:json-tex-1');
  });

  it('auto-migrates legacy schemaVersion 1 JSON into Layer 1 and rejects duplicate/invalid layer refs (CHG-0006)', async () => {
    const codec = new ProjectJsonCodec();
    const { manager } = createMockTextureManager();

    const v1Json = JSON.stringify({
      schemaVersion: 1,
      projectName: 'Legacy Map',
      maxSize: { x: 8, y: 8, z: 8 },
      assets: [{ id: 'a1', name: 'Block', color: '#445566', opacity: 100, texture: null }],
      cubes: [{ x: 1, y: 2, z: 3, assetId: 'a1' }]
    });
    const migrated = await codec.parseAndValidate(v1Json, 'fallback', manager);
    expect(migrated.ok).toBe(true);
    if (!migrated.ok) return;
    expect(migrated.layers).toEqual([
      { id: DEFAULT_LAYER_ID, name: DEFAULT_LAYER_NAME, visible: true }
    ]);
    expect(migrated.layerCubes.get(DEFAULT_LAYER_ID)?.get(toCoordKey({ x: 1, y: 2, z: 3 }))).toBe(
      'a1'
    );

    const invalidLayerRef = await codec.parseAndValidate(
      JSON.stringify({
        schemaVersion: 2,
        maxSize: { x: 8, y: 8, z: 8 },
        layers: [{ id: 'layer-1', name: 'Layer 1', visible: true }],
        assets: [{ id: 'a1', name: 'Block', color: '#ffffff', opacity: 100, texture: null }],
        cubes: [{ layerId: 'layer-missing', x: 0, y: 0, z: 0, assetId: 'a1' }]
      }),
      'fallback',
      manager
    );
    expect(invalidLayerRef.ok).toBe(false);
    if (!invalidLayerRef.ok) expect(invalidLayerRef.errorCode).toBe('INVALID_CUBE_REF');

    const dupCoordSameLayer = await codec.parseAndValidate(
      JSON.stringify({
        schemaVersion: 2,
        maxSize: { x: 8, y: 8, z: 8 },
        layers: [{ id: 'layer-1', name: 'Layer 1', visible: true }],
        assets: [{ id: 'a1', name: 'Block', color: '#ffffff', opacity: 100, texture: null }],
        cubes: [
          { layerId: 'layer-1', x: 0, y: 0, z: 0, assetId: 'a1' },
          { layerId: 'layer-1', x: 0, y: 0, z: 0, assetId: 'a1' }
        ]
      }),
      'fallback',
      manager
    );
    expect(dupCoordSameLayer.ok).toBe(false);
    if (!dupCoordSameLayer.ok) expect(dupCoordSameLayer.errorCode).toBe('INVALID_CUBE_REF');
  });

  it('defaults omitted shape/rotation on legacy v1/v2 JSON and rejects invalid shape/rotation values (CHG-0007)', async () => {
    const codec = new ProjectJsonCodec();
    const { manager } = createMockTextureManager();

    const legacyV2 = await codec.parseAndValidate(
      JSON.stringify({
        schemaVersion: 2,
        maxSize: { x: 8, y: 8, z: 8 },
        layers: [{ id: 'layer-1', name: 'Layer 1', visible: true }],
        assets: [{ id: 'a1', name: 'Old', color: '#112233', opacity: 100, texture: null }],
        cubes: []
      }),
      'fallback',
      manager
    );
    expect(legacyV2.ok).toBe(true);
    if (legacyV2.ok) {
      expect(legacyV2.assets[0]!.shape).toBe('cube');
      expect(legacyV2.assets[0]!.rotation).toEqual({ x: 0, y: 0, z: 0 });
    }

    const badShape = await codec.parseAndValidate(
      JSON.stringify({
        schemaVersion: 2,
        maxSize: { x: 8, y: 8, z: 8 },
        layers: [{ id: 'layer-1', name: 'Layer 1', visible: true }],
        assets: [
          { id: 'a1', name: 'Bad', color: '#112233', opacity: 100, texture: null, shape: 'sphere' }
        ],
        cubes: []
      }),
      'fallback',
      manager
    );
    expect(badShape.ok).toBe(false);
    if (!badShape.ok) expect(badShape.errorCode).toBe('INVALID_ASSET');

    const badRotAngle = await codec.parseAndValidate(
      JSON.stringify({
        schemaVersion: 2,
        maxSize: { x: 8, y: 8, z: 8 },
        layers: [{ id: 'layer-1', name: 'Layer 1', visible: true }],
        assets: [
          {
            id: 'a1',
            name: 'BadRot',
            color: '#112233',
            opacity: 100,
            texture: null,
            rotation: { x: 45, y: 0, z: 0 }
          }
        ],
        cubes: []
      }),
      'fallback',
      manager
    );
    expect(badRotAngle.ok).toBe(false);
    if (!badRotAngle.ok) expect(badRotAngle.errorCode).toBe('INVALID_ASSET');

    const nullRot = await codec.parseAndValidate(
      JSON.stringify({
        schemaVersion: 2,
        maxSize: { x: 8, y: 8, z: 8 },
        layers: [{ id: 'layer-1', name: 'Layer 1', visible: true }],
        assets: [
          { id: 'a1', name: 'NullRot', color: '#112233', opacity: 100, texture: null, rotation: null }
        ],
        cubes: []
      }),
      'fallback',
      manager
    );
    expect(nullRot.ok).toBe(false);
    if (!nullRot.ok) expect(nullRot.errorCode).toBe('INVALID_ASSET');
  });
});
