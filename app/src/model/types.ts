export const GRID_MIN_SIZE = 1;
export const GRID_MAX_SIZE = 64;
export const DEFAULT_GRID_SIZE: GridSize = { x: 16, y: 16, z: 16 };
export const DEFAULT_PROJECT_NAME = 'Untitled';
export const PROJECT_SCHEMA_VERSION = 2 as const;
export const LEGACY_PROJECT_SCHEMA_VERSION = 1 as const;
export const DEFAULT_LAYER_ID = 'layer-1';
export const DEFAULT_LAYER_NAME = 'Layer 1';
export const INACTIVE_LAYER_OPACITY_FACTOR = 0.4; // 60% transparent = 40% opaque (R003:FR-002)
export const PROJECT_THUMBNAIL_SIZE = 64;
export const MAX_HISTORY_LENGTH = 50;
export const MAX_TEXTURE_BYTES = 5 * 1024 * 1024;
export const MAX_ASSET_KEY_LENGTH = 128;

export const CUBE_ASSET_KEY_NAMES = ['key0', 'key1', 'key2', 'key3', 'key4', 'key5'] as const;
export type CubeAssetKeyName = (typeof CUBE_ASSET_KEY_NAMES)[number];
export type CubeAssetKeys = Record<CubeAssetKeyName, string>;

export const ASSET_SHAPES = ['cube', 'prism'] as const;
export type AssetShape = (typeof ASSET_SHAPES)[number];
export const DEFAULT_ASSET_SHAPE: AssetShape = 'cube';

export const RIGHT_ANGLE_DEGREES = [0, 90, 180, 270] as const;
export type RightAngleDegrees = (typeof RIGHT_ANGLE_DEGREES)[number];

export interface AssetRotation {
  readonly x: RightAngleDegrees;
  readonly y: RightAngleDegrees;
  readonly z: RightAngleDegrees;
}

export type AxisName = 'x' | 'y' | 'z';
export type GridPlane = 'XZ' | 'XY' | 'YZ';
export type ToolType = 'brush' | 'bucket' | 'eraser' | 'pick';

export interface GridSize {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface GridCoord {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export type CoordKey = string;
export type AssetId = string;
export type LayerId = string;

export interface CubeLayer {
  readonly id: LayerId;
  name: string;
  visible: boolean;
}

export type SupportedTextureMime = 'image/png' | 'image/jpeg' | 'image/webp';

export interface TextureRef {
  readonly id: string;
  readonly fileName: string;
  readonly mimeType: SupportedTextureMime;
  readonly byteSize: number;
  readonly objectUrl: string;
}

export interface CubeAsset {
  readonly id: AssetId;
  name: string;
  color: string;
  opacity: number;
  texture: TextureRef | null;
  keys: CubeAssetKeys;
  shape: AssetShape;
  rotation: AssetRotation;
}

export interface ProjectMetadata {
  readonly id: string | null;
  readonly name: string;
  readonly updatedAt: string | null;
}

export interface ProjectData {
  readonly meta: ProjectMetadata;
  readonly maxSize: GridSize;
  readonly assets: Map<AssetId, CubeAsset>;
  readonly assetOrder: AssetId[];
  readonly layers: Map<LayerId, CubeLayer>;
  readonly layerOrder: LayerId[];
  readonly layerCubes: Map<LayerId, Map<CoordKey, AssetId>>;
}

export interface SerializedLayer {
  readonly id: LayerId;
  readonly name: string;
  readonly visible: boolean;
}

export interface SerializedCubeV2 {
  readonly layerId: LayerId;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly assetId: AssetId;
}

export interface ProjectSummary {
  readonly id: string;
  readonly name: string;
  readonly maxSize: GridSize;
  readonly updatedAt: string;
  readonly thumbnailUrl: string | null;
}

export interface OpfsTextureEntry {
  readonly fileName: string;
  readonly mimeType: SupportedTextureMime;
  readonly storageFile: string;
}

export interface OpfsProjectDocument {
  readonly schemaVersion: 2;
  readonly id: string;
  readonly name: string;
  readonly updatedAt: string;
  readonly maxSize: GridSize;
  readonly layers: ReadonlyArray<SerializedLayer>;
  readonly assets: ReadonlyArray<{
    readonly id: AssetId;
    readonly name: string;
    readonly color: string;
    readonly opacity: number;
    readonly keys: CubeAssetKeys;
    readonly shape: AssetShape;
    readonly rotation: AssetRotation;
    readonly texture: OpfsTextureEntry | null;
  }>;
  readonly cubes: ReadonlyArray<SerializedCubeV2>;
}

export type ExportedTexture =
  | {
      readonly fileName: string;
      readonly mimeType: SupportedTextureMime;
      readonly dataBase64: string;
    }
  | {
      readonly fileName: string;
    };

export interface ProjectExportJsonV2 {
  readonly schemaVersion: 2;
  readonly projectName: string;
  readonly maxSize: GridSize;
  readonly layers: ReadonlyArray<SerializedLayer>;
  readonly assets: ReadonlyArray<{
    readonly id: AssetId;
    readonly name: string;
    readonly color: string;
    readonly opacity: number;
    readonly keys: CubeAssetKeys;
    readonly shape: AssetShape;
    readonly rotation: AssetRotation;
    readonly texture: ExportedTexture | null;
  }>;
  readonly cubes: ReadonlyArray<SerializedCubeV2>;
}

export interface LoadedProjectInput {
  readonly meta: ProjectMetadata;
  readonly maxSize: GridSize;
  readonly layers: readonly CubeLayer[];
  readonly assets: readonly CubeAsset[];
  readonly layerCubes: ReadonlyMap<LayerId, ReadonlyMap<CoordKey, AssetId>>;
}

export interface ActiveGridState {
  readonly plane: GridPlane;
  readonly offset: number;
}

export interface CubeDiff {
  readonly layerId: LayerId;
  readonly key: CoordKey;
  readonly coord: GridCoord;
  readonly prevAssetId: AssetId | null;
  readonly nextAssetId: AssetId | null;
}

export interface CommandDiff {
  readonly cubeDiffs: readonly CubeDiff[];
  readonly assetsChanged: boolean;
  readonly layersChanged?: boolean;
  readonly materialChangedAssetIds: readonly AssetId[];
  readonly geometryChangedAssetIds?: readonly AssetId[];
  readonly removedAssetIds: readonly AssetId[];
  readonly removedLayerIds?: readonly LayerId[];
  readonly selectedAssetId?: AssetId | null;
  readonly activeLayerId?: LayerId;
}

export interface EditorCommand {
  readonly label: string;
  execute(project: ProjectData): CommandDiff;
  undo(project: ProjectData): CommandDiff;
  dispose?(): void;
}

export interface EditorSnapshot {
  readonly projectId: string | null;
  readonly projectName: string;
  readonly isDirty: boolean;
  readonly maxSize: GridSize;
  readonly layers: readonly CubeLayer[];
  readonly activeLayerId: LayerId;
  readonly dimInactiveLayers: boolean;
  readonly layerCubes: ReadonlyMap<LayerId, ReadonlyMap<CoordKey, AssetId>>;
  readonly assets: readonly CubeAsset[];
  /** Convenience view of the active layer's cube map */
  readonly cubes: ReadonlyMap<CoordKey, AssetId>;
  readonly selectedAssetId: AssetId | null;
  readonly activeTool: ToolType;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
}

export type StoreChangeEvent =
  | { readonly type: 'project-reset'; readonly snapshot: EditorSnapshot }
  | { readonly type: 'cubes-diff'; readonly diffs: readonly CubeDiff[]; readonly snapshot: EditorSnapshot }
  | { readonly type: 'asset-material'; readonly assetId: AssetId; readonly snapshot: EditorSnapshot }
  | { readonly type: 'assets-updated'; readonly removedAssetIds: readonly AssetId[]; readonly geometryChangedAssetIds?: readonly AssetId[]; readonly rebuildCubes: boolean; readonly snapshot: EditorSnapshot }
  | { readonly type: 'layers-updated'; readonly removedLayerIds: readonly LayerId[]; readonly rebuildCubes: boolean; readonly snapshot: EditorSnapshot }
  | { readonly type: 'selection-changed'; readonly snapshot: EditorSnapshot }
  | { readonly type: 'tool-changed'; readonly snapshot: EditorSnapshot };

export function toCoordKey(coord: GridCoord): CoordKey {
  return `${coord.x},${coord.y},${coord.z}`;
}

export function parseCoordKey(key: CoordKey): GridCoord {
  const parts = key.split(',');
  return {
    x: Number(parts[0]),
    y: Number(parts[1]),
    z: Number(parts[2])
  };
}

export function isWithinBounds(coord: GridCoord, maxSize: GridSize): boolean {
  return (
    Number.isInteger(coord.x) &&
    Number.isInteger(coord.y) &&
    Number.isInteger(coord.z) &&
    coord.x >= 0 &&
    coord.x < maxSize.x &&
    coord.y >= 0 &&
    coord.y < maxSize.y &&
    coord.z >= 0 &&
    coord.z < maxSize.z
  );
}

export function getNormalAxis(plane: GridPlane): AxisName {
  switch (plane) {
    case 'XZ':
      return 'y';
    case 'XY':
      return 'z';
    case 'YZ':
      return 'x';
  }
}

export function getPlaneAxes(plane: GridPlane): readonly [AxisName, AxisName] {
  switch (plane) {
    case 'XZ':
      return ['x', 'z'];
    case 'XY':
      return ['x', 'y'];
    case 'YZ':
      return ['y', 'z'];
  }
}

export function normalizeHexColor(value: string): string | null {
  const trimmed = value.trim();
  const match = /^#?([0-9a-fA-F]{6})$/.exec(trimmed);
  if (!match || !match[1]) {
    return null;
  }
  return `#${match[1].toLowerCase()}`;
}

export function clampOpacity(value: number): number {
  if (!Number.isFinite(value)) {
    return 100;
  }
  return Math.round(Math.min(100, Math.max(0, value)));
}

export function createDefaultAssetKeys(): CubeAssetKeys {
  return {
    key0: '',
    key1: '',
    key2: '',
    key3: '',
    key4: '',
    key5: ''
  };
}

export function cloneAssetKeys(keys: CubeAssetKeys): CubeAssetKeys {
  return {
    key0: keys.key0,
    key1: keys.key1,
    key2: keys.key2,
    key3: keys.key3,
    key4: keys.key4,
    key5: keys.key5
  };
}

export function sanitizeAssetKeys(
  input: Partial<CubeAssetKeys>,
  fallback: CubeAssetKeys = createDefaultAssetKeys()
): CubeAssetKeys {
  const result = cloneAssetKeys(fallback);
  for (const keyName of CUBE_ASSET_KEY_NAMES) {
    const raw = input[keyName];
    if (typeof raw === 'string') {
      result[keyName] = raw.replace(/[\r\n]+/g, ' ').slice(0, MAX_ASSET_KEY_LENGTH);
    }
  }
  return result;
}

export function areAssetKeysEqual(a: CubeAssetKeys, b: CubeAssetKeys): boolean {
  for (const keyName of CUBE_ASSET_KEY_NAMES) {
    if (a[keyName] !== b[keyName]) {
      return false;
    }
  }
  return true;
}

export function createDefaultAssetRotation(): AssetRotation {
  return { x: 0, y: 0, z: 0 };
}

export function cloneAssetRotation(rotation: AssetRotation): AssetRotation {
  return { x: rotation.x, y: rotation.y, z: rotation.z };
}

export function areAssetRotationsEqual(a: AssetRotation, b: AssetRotation): boolean {
  return a.x === b.x && a.y === b.y && a.z === b.z;
}

export function isValidAssetShape(value: unknown): value is AssetShape {
  return value === 'cube' || value === 'prism';
}

export function isRightAngleDegrees(value: unknown): value is RightAngleDegrees {
  return value === 0 || value === 90 || value === 180 || value === 270;
}

export function cloneCubeAsset(asset: CubeAsset): CubeAsset {
  return {
    ...asset,
    keys: cloneAssetKeys(asset.keys),
    rotation: cloneAssetRotation(asset.rotation)
  };
}
