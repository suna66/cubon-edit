import {
  clampOpacity,
  cloneAssetKeys,
  createDefaultAssetKeys,
  GRID_MAX_SIZE,
  GRID_MIN_SIZE,
  isWithinBounds,
  normalizeHexColor,
  PROJECT_SCHEMA_VERSION,
  sanitizeAssetKeys,
  toCoordKey,
  type AssetId,
  type CoordKey,
  type CubeAsset,
  type CubeAssetKeys,
  type GridSize,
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
  readonly rawTexture: unknown;
}

export type ValidatedBasePayloadResult =
  | {
      readonly ok: true;
      readonly maxSize: GridSize;
      readonly rawAssets: readonly ValidatedRawAsset[];
      readonly cubes: ReadonlyMap<CoordKey, AssetId>;
    }
  | {
      readonly ok: false;
      readonly errorCode: SchemaValidationErrorCode;
    };

export function validateCommonProjectPayload(root: unknown): ValidatedBasePayloadResult {
  if (!isPlainRecord(root) || hasDangerousKeys(root)) {
    return { ok: false, errorCode: 'INVALID_STRUCTURE' };
  }

  if (root.schemaVersion !== PROJECT_SCHEMA_VERSION) {
    return { ok: false, errorCode: 'UNSUPPORTED_SCHEMA_VERSION' };
  }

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

    assetIds.add(item.id);
    rawAssets.push({
      id: item.id,
      name: item.name.trim(),
      color: normalizedColor,
      opacity: clampOpacity(item.opacity),
      keys: cloneAssetKeys(keys),
      rawTexture: item.texture ?? null
    });
  }

  const cubes = new Map<CoordKey, AssetId>();
  for (const cube of root.cubes) {
    if (!isPlainRecord(cube)) {
      return { ok: false, errorCode: 'INVALID_CUBE_REF' };
    }
    const { x: cx, y: cy, z: cz, assetId } = cube;
    if (
      typeof cx !== 'number' ||
      typeof cy !== 'number' ||
      typeof cz !== 'number' ||
      typeof assetId !== 'string' ||
      !assetIds.has(assetId) ||
      !isWithinBounds({ x: cx, y: cy, z: cz }, maxSize)
    ) {
      return { ok: false, errorCode: 'INVALID_CUBE_REF' };
    }
    const coordKey = toCoordKey({ x: cx, y: cy, z: cz });
    if (cubes.has(coordKey)) {
      return { ok: false, errorCode: 'INVALID_CUBE_REF' };
    }
    cubes.set(coordKey, assetId);
  }

  return { ok: true, maxSize, rawAssets, cubes };
}

export function serializeCubesArray(
  cubes: ReadonlyMap<CoordKey, AssetId>
): Array<{ readonly x: number; readonly y: number; readonly z: number; readonly assetId: AssetId }> {
  const result: Array<{ readonly x: number; readonly y: number; readonly z: number; readonly assetId: AssetId }> = [];
  for (const [key, assetId] of cubes.entries()) {
    const parts = key.split(',');
    result.push({
      x: Number(parts[0]),
      y: Number(parts[1]),
      z: Number(parts[2]),
      assetId
    });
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
      texture: await mapTexture(asset, index)
    }))
  );
}
