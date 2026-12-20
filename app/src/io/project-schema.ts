import {
  clampOpacity,
  cloneAssetKeys,
  cloneAssetRotation,
  createDefaultAssetKeys,
  createDefaultAssetRotation,
  DEFAULT_ASSET_SHAPE,
  DEFAULT_LAYER_ID,
  DEFAULT_LAYER_NAME,
  GRID_MAX_SIZE,
  GRID_MIN_SIZE,
  isRightAngleDegrees,
  isValidAssetShape,
  isWithinBounds,
  LEGACY_PROJECT_SCHEMA_VERSION,
  normalizeHexColor,
  PROJECT_SCHEMA_VERSION,
  sanitizeAssetKeys,
  toCoordKey,
  type AssetId,
  type AssetRotation,
  type AssetShape,
  type CoordKey,
  type CubeAsset,
  type CubeAssetKeys,
  type CubeLayer,
  type GridSize,
  type LayerId,
  type SerializedCubeV2,
  type SerializedLayer,
  type SupportedTextureMime
} from '../model/types.ts';

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const SUPPORTED_MIMES = new Set<SupportedTextureMime>([
  'image/png',
  'image/jpeg',
  'image/webp'
]);

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function hasDangerousKeys(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.some((item) => hasDangerousKeys(item));
  }
  if (typeof value === 'object' && value !== null) {
    for (const key of Object.getOwnPropertyNames(value)) {
      if (DANGEROUS_KEYS.has(key)) {
        return true;
      }
      const desc = Object.getOwnPropertyDescriptor(value, key);
      if (desc && 'value' in desc && hasDangerousKeys(desc.value)) {
        return true;
      }
    }
  }
  return false;
}

export function isSupportedTextureMime(value: unknown): value is SupportedTextureMime {
  return typeof value === 'string' && SUPPORTED_MIMES.has(value as SupportedTextureMime);
}

export type SchemaValidationErrorCode =
  | 'UNSUPPORTED_SCHEMA_VERSION'
  | 'INVALID_STRUCTURE'
  | 'INVALID_DIMENSIONS'
  | 'INVALID_ASSET'
  | 'INVALID_CUBE_REF';

export interface ValidatedRawAsset {
  readonly id: AssetId;
  readonly name: string;
  readonly color: string;
  readonly opacity: number;
  readonly keys: CubeAssetKeys;
  readonly shape: AssetShape;
  readonly rotation: AssetRotation;
  readonly rawTexture: unknown;
}

export type ValidatedBasePayloadResult =
  | {
      readonly ok: true;
      readonly maxSize: GridSize;
      readonly layers: readonly CubeLayer[];
      readonly rawAssets: readonly ValidatedRawAsset[];
      readonly layerCubes: ReadonlyMap<LayerId, ReadonlyMap<CoordKey, AssetId>>;
    }
  | {
      readonly ok: false;
      readonly errorCode: SchemaValidationErrorCode;
    };

export function validateCommonProjectPayload(root: unknown): ValidatedBasePayloadResult {
  if (!isPlainRecord(root) || hasDangerousKeys(root)) {
    return { ok: false, errorCode: 'INVALID_STRUCTURE' };
  }

  const version = root.schemaVersion;
  if (version !== PROJECT_SCHEMA_VERSION && version !== LEGACY_PROJECT_SCHEMA_VERSION) {
    return { ok: false, errorCode: 'UNSUPPORTED_SCHEMA_VERSION' };
  }
  const isV1 = version === LEGACY_PROJECT_SCHEMA_VERSION;

  const rawSize = root.maxSize;
  if (!isPlainRecord(rawSize)) {
    return { ok: false, errorCode: 'INVALID_DIMENSIONS' };
  }
  const { x, y, z } = rawSize;
  if (
    typeof x !== 'number' ||
    typeof y !== 'number' ||
    typeof z !== 'number' ||
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    !Number.isInteger(z) ||
    x < GRID_MIN_SIZE ||
    x > GRID_MAX_SIZE ||
    y < GRID_MIN_SIZE ||
    y > GRID_MAX_SIZE ||
    z < GRID_MIN_SIZE ||
    z > GRID_MAX_SIZE
  ) {
    return { ok: false, errorCode: 'INVALID_DIMENSIONS' };
  }
  const maxSize: GridSize = { x, y, z };

  if (!Array.isArray(root.assets) || !Array.isArray(root.cubes)) {
    return { ok: false, errorCode: 'INVALID_STRUCTURE' };
  }

  // Layers validation (v1 auto-migrates into a single default Layer 1)
  const layers: CubeLayer[] = [];
  const layerIds = new Set<LayerId>();
  const layerCubes = new Map<LayerId, Map<CoordKey, AssetId>>();

  if (isV1) {
    layers.push({ id: DEFAULT_LAYER_ID, name: DEFAULT_LAYER_NAME, visible: true });
    layerIds.add(DEFAULT_LAYER_ID);
    layerCubes.set(DEFAULT_LAYER_ID, new Map());
  } else {
    if (!Array.isArray(root.layers) || root.layers.length === 0) {
      return { ok: false, errorCode: 'INVALID_STRUCTURE' };
    }
    for (const rawLayer of root.layers) {
      if (!isPlainRecord(rawLayer)) {
        return { ok: false, errorCode: 'INVALID_STRUCTURE' };
      }
      if (
        typeof rawLayer.id !== 'string' ||
        rawLayer.id.trim().length === 0 ||
        layerIds.has(rawLayer.id)
      ) {
        return { ok: false, errorCode: 'INVALID_STRUCTURE' };
      }
      if (typeof rawLayer.name !== 'string' || rawLayer.name.trim().length === 0) {
        return { ok: false, errorCode: 'INVALID_STRUCTURE' };
      }
      if (typeof rawLayer.visible !== 'boolean') {
        return { ok: false, errorCode: 'INVALID_STRUCTURE' };
      }
      layerIds.add(rawLayer.id);
      layers.push({
        id: rawLayer.id,
        name: rawLayer.name.trim(),
        visible: rawLayer.visible
      });
      layerCubes.set(rawLayer.id, new Map());
    }
  }

  const assetIds = new Set<AssetId>();
  const rawAssets: ValidatedRawAsset[] = [];

  for (const item of root.assets) {
    if (!isPlainRecord(item)) {
      return { ok: false, errorCode: 'INVALID_ASSET' };
    }
    if (typeof item.id !== 'string' || item.id.trim().length === 0 || assetIds.has(item.id)) {
      return { ok: false, errorCode: 'INVALID_ASSET' };
    }
    if (typeof item.name !== 'string' || item.name.trim().length === 0) {
      return { ok: false, errorCode: 'INVALID_ASSET' };
    }
    if (typeof item.color !== 'string') {
      return { ok: false, errorCode: 'INVALID_ASSET' };
    }
    const normalizedColor = normalizeHexColor(item.color);
    if (!normalizedColor) {
      return { ok: false, errorCode: 'INVALID_ASSET' };
    }
    if (
      typeof item.opacity !== 'number' ||
      !Number.isFinite(item.opacity) ||
      item.opacity < 0 ||
      item.opacity > 100
    ) {
      return { ok: false, errorCode: 'INVALID_ASSET' };
    }

    let keys = createDefaultAssetKeys();
    if (item.keys !== undefined) {
      if (!isPlainRecord(item.keys)) {
        return { ok: false, errorCode: 'INVALID_ASSET' };
      }
      keys = sanitizeAssetKeys(item.keys as Partial<CubeAssetKeys>);
    }

    let shape: AssetShape = DEFAULT_ASSET_SHAPE;
    if (item.shape !== undefined) {
      if (!isValidAssetShape(item.shape)) {
        return { ok: false, errorCode: 'INVALID_ASSET' };
      }
      shape = item.shape;
    }

    let rotation: AssetRotation = createDefaultAssetRotation();
    if (item.rotation !== undefined) {
      if (!isPlainRecord(item.rotation)) {
        return { ok: false, errorCode: 'INVALID_ASSET' };
      }
      const { x: rx, y: ry, z: rz } = item.rotation;
      if (!isRightAngleDegrees(rx) || !isRightAngleDegrees(ry) || !isRightAngleDegrees(rz)) {
        return { ok: false, errorCode: 'INVALID_ASSET' };
      }
      rotation = { x: rx, y: ry, z: rz };
    }

    assetIds.add(item.id);
    rawAssets.push({
      id: item.id,
      name: item.name.trim(),
      color: normalizedColor,
      opacity: clampOpacity(item.opacity),
      keys: cloneAssetKeys(keys),
      shape,
      rotation,
      rawTexture: item.texture ?? null
    });
  }

  for (const cube of root.cubes) {
    if (!isPlainRecord(cube)) {
      return { ok: false, errorCode: 'INVALID_CUBE_REF' };
    }
    const { x: cx, y: cy, z: cz, assetId } = cube;
    const layerId = isV1 ? DEFAULT_LAYER_ID : cube.layerId;
    if (
      typeof layerId !== 'string' ||
      !layerIds.has(layerId) ||
      typeof cx !== 'number' ||
      typeof cy !== 'number' ||
      typeof cz !== 'number' ||
      typeof assetId !== 'string' ||
      !assetIds.has(assetId) ||
      !isWithinBounds({ x: cx, y: cy, z: cz }, maxSize)
    ) {
      return { ok: false, errorCode: 'INVALID_CUBE_REF' };
    }
    const targetMap = layerCubes.get(layerId)!;
    const coordKey = toCoordKey({ x: cx, y: cy, z: cz });
    if (targetMap.has(coordKey)) {
      return { ok: false, errorCode: 'INVALID_CUBE_REF' };
    }
    targetMap.set(coordKey, assetId);
  }

  return { ok: true, maxSize, layers, rawAssets, layerCubes };
}

export function serializeLayersArray(layers: readonly CubeLayer[]): SerializedLayer[] {
  return layers.map((layer) => ({
    id: layer.id,
    name: layer.name,
    visible: layer.visible
  }));
}

export function serializeLayerCubesArray(
  layers: readonly CubeLayer[],
  layerCubes: ReadonlyMap<LayerId, ReadonlyMap<CoordKey, AssetId>>
): SerializedCubeV2[] {
  const result: SerializedCubeV2[] = [];
  for (const layer of layers) {
    const map = layerCubes.get(layer.id);
    if (!map) {
      continue;
    }
    for (const [key, assetId] of map.entries()) {
      const parts = key.split(',');
      result.push({
        layerId: layer.id,
        x: Number(parts[0]),
        y: Number(parts[1]),
        z: Number(parts[2]),
        assetId
      });
    }
  }
  return result;
}

export function buildCubeAssetListForSerialization<TTexture>(
  assets: readonly CubeAsset[],
  mapTexture: (asset: CubeAsset, index: number) => Promise<TTexture | null> | TTexture | null
): Promise<
  Array<{
    readonly id: AssetId;
    readonly name: string;
    readonly color: string;
    readonly opacity: number;
    readonly keys: CubeAssetKeys;
    readonly shape: AssetShape;
    readonly rotation: AssetRotation;
    readonly texture: TTexture | null;
  }>
> {
  return Promise.all(
    assets.map(async (asset, index) => ({
      id: asset.id,
      name: asset.name,
      color: asset.color,
      opacity: asset.opacity,
      keys: cloneAssetKeys(asset.keys),
      shape: asset.shape,
      rotation: cloneAssetRotation(asset.rotation),
      texture: await mapTexture(asset, index)
    }))
  );
}
