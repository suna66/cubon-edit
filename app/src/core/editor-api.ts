import { GlbExporter } from '../io/glb-exporter.ts';
import {
  generateProjectId,
  OpfsProjectRepository
} from '../io/opfs-repository.ts';
import {
  base64ToUint8Array,
  ProjectJsonCodec,
  uint8ArrayToBase64
} from '../io/project-json-codec.ts';
import type { TextureAssetManager } from '../model/texture-manager.ts';
import {
  ASSET_SHAPES,
  CUBE_ASSET_KEY_NAMES,
  DEFAULT_ASSET_SHAPE,
  DEFAULT_PROJECT_NAME,
  GRID_MAX_SIZE,
  GRID_MIN_SIZE,
  isRightAngleDegrees,
  isValidAssetShape,
  isWithinBounds,
  MAX_ASSET_KEY_LENGTH,
  MAX_HISTORY_LENGTH,
  MAX_TEXTURE_BYTES,
  normalizeHexColor,
  parseCoordKey,
  PROJECT_THUMBNAIL_SIZE,
  RIGHT_ANGLE_DEGREES,
  toCoordKey,
  type AssetId,
  type AssetRotation,
  type AssetShape,
  type CubeAsset,
  type CubeAssetKeyName,
  type CubeAssetKeys,
  type CubeDiff,
  type CubeLayer,
  type GridCoord,
  type GridSize,
  type LayerId,
  type ProjectExportJsonV2,
  type SupportedTextureMime,
  type ToolType
} from '../model/types.ts';
import type { EditorStore } from './editor-store.ts';
import {
  API_GUIDE_TOPICS,
  buildApiGuide,
  isGuideTopic,
  type ApiGuideDto,
  type GuideTopic
} from './editor-api-guide.ts';
import type { GridController } from './grid-controller.ts';

export type { ApiGuideDto, GuideExample, GuideTopic } from './editor-api-guide.ts';
export { API_GUIDE_TOPICS } from './editor-api-guide.ts';

export const EDITOR_API_VERSION = '1.1.0' as const;
const SAFE_PROJECT_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const SUPPORTED_TEXTURE_MIMES: readonly SupportedTextureMime[] = [
  'image/png',
  'image/jpeg',
  'image/webp'
];
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const URL_SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;
const DATA_URL_IMAGE_RE = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\s]+)$/i;
const MIN_SCREENSHOT_SIZE = 64;
const MAX_SCREENSHOT_SIZE = 2048;
const DEFAULT_SCREENSHOT_SIZE = 512;

export type ApiErrorCode =
  | 'INVALID_ARGUMENT'
  | 'OUT_OF_BOUNDS'
  | 'ASSET_NOT_FOUND'
  | 'LAYER_NOT_FOUND'
  | 'LAST_LAYER_DELETE_FORBIDDEN'
  | 'TEXTURE_INVALID'
  | 'VIEWPORT_UNAVAILABLE'
  | 'OPFS_UNAVAILABLE'
  | 'PROJECT_NOT_FOUND'
  | 'INVALID_PROJECT_JSON'
  | 'EXPORT_FAILED'
  | 'INTERNAL_ERROR';

export interface ApiErrorBody {
  readonly code: ApiErrorCode;
  readonly message: string;
  readonly details?: Readonly<Record<string, unknown>>;
}

export type ApiResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: ApiErrorBody };

export type CameraPreset = 'isometric' | 'front' | 'back' | 'left' | 'right' | 'top';

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface CameraState {
  readonly position: Vec3;
  readonly target: Vec3;
}

export interface TextureInput {
  readonly fileName: string;
  /** Pure base64, data:image/(png|jpeg|webp);base64,..., Uint8Array, or Blob. External URLs are forbidden. */
  readonly data: string | Uint8Array | Blob;
}

export interface ViewportApiAdapter {
  getCameraState(): CameraState;
  setCameraState(state: CameraState): void;
  setCameraPreset(preset: CameraPreset): CameraState;
  captureScreenshot(options?: {
    readonly width?: number;
    readonly height?: number;
    readonly includeGrid?: boolean;
    readonly background?: string;
    readonly showAxes?: boolean;
  }): Promise<string | null>;
  captureThumbnail(size?: number): Promise<Blob | null>;
}

export interface ApiCapabilities {
  readonly apiVersion: string;
  readonly namespaces: Readonly<Record<string, readonly string[]>>;
  readonly constraints: {
    readonly gridMinSize: number;
    readonly gridMaxSize: number;
    readonly shapes: readonly AssetShape[];
    readonly rotations: readonly number[];
    readonly maxTextureBytes: number;
    readonly supportedTextureMimes: readonly SupportedTextureMime[];
    readonly maxAssetKeyLength: number;
    readonly maxHistoryLength: number;
    readonly minScreenshotSize: number;
    readonly maxScreenshotSize: number;
  };
  readonly opfsAvailable: boolean;
}

export interface ProjectInfoDto {
  readonly projectId: string | null;
  readonly projectName: string;
  readonly maxSize: GridSize;
  readonly isDirty: boolean;
  readonly activeLayerId: LayerId;
  readonly selectedAssetId: AssetId | null;
  readonly activeTool: ToolType;
  readonly dimInactiveLayers: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly totalCubeCount: number;
  readonly layerCounts: Readonly<Record<LayerId, number>>;
}

export interface AssetDto {
  readonly id: AssetId;
  readonly name: string;
  readonly color: string;
  readonly opacity: number;
  readonly shape: AssetShape;
  readonly rotation: AssetRotation;
  readonly keys: CubeAssetKeys;
  readonly hasTexture: boolean;
  readonly textureMeta: {
    readonly fileName: string;
    readonly mimeType: SupportedTextureMime;
    readonly byteSize: number;
  } | null;
  readonly placedCount: number;
}

export interface LayerDto {
  readonly id: LayerId;
  readonly name: string;
  readonly visible: boolean;
  readonly cubeCount: number;
}

export interface PlacedCubeDto {
  readonly layerId: LayerId;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly assetId: AssetId;
}

export interface OpfsProjectSummaryDto {
  readonly id: string;
  readonly name: string;
  readonly maxSize: GridSize;
  readonly updatedAt: string;
}

export interface CreateAssetInput {
  readonly name: string;
  readonly color?: string;
  readonly opacity?: number;
  readonly shape?: AssetShape;
  readonly rotation?: Partial<AssetRotation>;
  readonly keys?: Partial<CubeAssetKeys>;
  readonly select?: boolean;
}

export interface UpdateAssetInput {
  readonly name?: string;
  readonly color?: string;
  readonly opacity?: number;
  readonly shape?: AssetShape;
  readonly rotation?: Partial<AssetRotation>;
  readonly keys?: Partial<CubeAssetKeys>;
}

export interface CubeEditApi {
  getCapabilities(): ApiResult<ApiCapabilities>;
  getGuide(topic?: GuideTopic): ApiResult<ApiGuideDto>;
  readonly project: {
    getInfo(): ApiResult<ProjectInfoDto>;
    create(input: {
      readonly size: GridSize;
      readonly name?: string;
      readonly includeDefaultAsset?: boolean;
      readonly dimInactiveLayers?: boolean;
    }): ApiResult<ProjectInfoDto>;
  };
  readonly assets: {
    list(): ApiResult<readonly AssetDto[]>;
    get(assetId: AssetId): ApiResult<AssetDto>;
    create(input: CreateAssetInput): ApiResult<AssetDto>;
    update(assetId: AssetId, patch: UpdateAssetInput): ApiResult<AssetDto>;
    duplicate(assetId: AssetId, patch?: UpdateAssetInput): ApiResult<AssetDto>;
    delete(assetId: AssetId): ApiResult<{ readonly deletedAssetId: AssetId; readonly removedCubeCount: number }>;
    select(assetId: AssetId): ApiResult<{ readonly selectedAssetId: AssetId }>;
    setTexture(assetId: AssetId, input: TextureInput | null): Promise<ApiResult<AssetDto>>;
  };
  readonly layers: {
    list(): ApiResult<readonly LayerDto[]>;
    create(input?: { readonly name?: string; readonly visible?: boolean; readonly select?: boolean }): ApiResult<LayerDto>;
    rename(layerId: LayerId, name: string): ApiResult<LayerDto>;
    setVisibility(layerId: LayerId, visible: boolean): ApiResult<LayerDto>;
    reorder(
      layerId: LayerId,
      target: { readonly direction: 'up' | 'down' } | { readonly index: number }
    ): ApiResult<readonly LayerDto[]>;
    delete(layerId: LayerId): ApiResult<{ readonly deletedLayerId: LayerId; readonly removedCubeCount: number }>;
    setActive(layerId: LayerId): ApiResult<{ readonly activeLayerId: LayerId }>;
    setDimInactive(dim: boolean): ApiResult<{ readonly dimInactiveLayers: boolean }>;
  };
  readonly cubes: {
    get(filter?: {
      readonly layerId?: LayerId | 'all';
      readonly bounds?: { readonly min: GridCoord; readonly max: GridCoord };
      readonly assetId?: AssetId;
    }): ApiResult<{ readonly count: number; readonly cubes: readonly PlacedCubeDto[] }>;
    set(input: {
      readonly layerId?: LayerId;
      readonly cubes: readonly { readonly x: number; readonly y: number; readonly z: number; readonly assetId: AssetId }[];
    }): ApiResult<{ readonly layerId: LayerId; readonly changedCount: number }>;
    remove(input: {
      readonly layerId?: LayerId;
      readonly coords: readonly GridCoord[];
    }): ApiResult<{ readonly layerId: LayerId; readonly removedCount: number }>;
    fillBox(input: {
      readonly layerId?: LayerId;
      readonly min: GridCoord;
      readonly max: GridCoord;
      readonly assetId: AssetId;
    }): ApiResult<{ readonly layerId: LayerId; readonly changedCount: number }>;
    fillHollowBox(input: {
      readonly layerId?: LayerId;
      readonly min: GridCoord;
      readonly max: GridCoord;
      readonly assetId: AssetId;
      readonly includeFloor?: boolean;
      readonly includeCeiling?: boolean;
    }): ApiResult<{ readonly layerId: LayerId; readonly changedCount: number }>;
    drawLine(input: {
      readonly layerId?: LayerId;
      readonly from: GridCoord;
      readonly to: GridCoord;
      readonly assetId: AssetId;
    }): ApiResult<{ readonly layerId: LayerId; readonly changedCount: number; readonly pointCount: number }>;
    copyBox(input: {
      readonly sourceLayerId?: LayerId;
      readonly targetLayerId?: LayerId;
      readonly min: GridCoord;
      readonly max: GridCoord;
      readonly offset: GridCoord;
      readonly skipEmpty?: boolean;
    }): ApiResult<{
      readonly sourceLayerId: LayerId;
      readonly targetLayerId: LayerId;
      readonly changedCount: number;
    }>;
    clearBox(input: {
      readonly layerId?: LayerId;
      readonly min: GridCoord;
      readonly max: GridCoord;
    }): ApiResult<{ readonly layerId: LayerId; readonly removedCount: number }>;
    clearLayer(input?: { readonly layerId?: LayerId }): ApiResult<{ readonly layerId: LayerId; readonly removedCount: number }>;
  };
  readonly history: {
    undo(): ApiResult<{ readonly undone: boolean; readonly canUndo: boolean; readonly canRedo: boolean }>;
    redo(): ApiResult<{ readonly redone: boolean; readonly canUndo: boolean; readonly canRedo: boolean }>;
    batch<T>(fn: () => T, options?: { readonly label?: string }): ApiResult<T>;
  };
  readonly viewport: {
    getCamera(): ApiResult<CameraState>;
    setCamera(input: CameraState): ApiResult<CameraState>;
    setCameraPreset(preset: CameraPreset): ApiResult<CameraState>;
    captureScreenshot(options?: {
      readonly width?: number;
      readonly height?: number;
      readonly includeGrid?: boolean;
      readonly background?: string;
      readonly showAxes?: boolean;
    }): Promise<ApiResult<{ readonly dataUrl: string; readonly width: number; readonly height: number }>>;
  };
  readonly io: {
    exportJson(options?: { readonly includeTextures?: boolean }): Promise<
      ApiResult<{ readonly json: string; readonly document: ProjectExportJsonV2 }>
    >;
    importJson(input: string | Record<string, unknown>): Promise<
      ApiResult<{ readonly project: ProjectInfoDto; readonly missingTextureFileNames: readonly string[] }>
    >;
    exportGlb(options?: { readonly format?: 'uint8array' | 'base64' }): Promise<
      ApiResult<
        | { readonly format: 'uint8array'; readonly bytes: Uint8Array; readonly byteLength: number }
        | { readonly format: 'base64'; readonly base64: string; readonly byteLength: number }
      >
    >;
  };
  readonly opfs: {
    isAvailable(): Promise<ApiResult<{ readonly available: boolean }>>;
    listProjects(): Promise<ApiResult<readonly OpfsProjectSummaryDto[]>>;
    saveProject(input?: { readonly name?: string; readonly id?: string }): Promise<ApiResult<OpfsProjectSummaryDto>>;
    loadProject(input: { readonly projectId: string }): Promise<ApiResult<ProjectInfoDto>>;
    deleteProject(input: { readonly projectId: string }): Promise<ApiResult<{ readonly deletedProjectId: string }>>;
  };
}

export interface EditorApiDependencies {
  readonly store: EditorStore;
  readonly textureManager: TextureAssetManager;
  readonly gridController: GridController;
  readonly opfsRepository: OpfsProjectRepository;
  readonly jsonCodec: ProjectJsonCodec;
  readonly glbExporter: GlbExporter;
  readonly getOpfsAvailable?: () => boolean;
  readonly revokeObjectUrl?: (url: string) => void;
}

declare global {
  interface Window {
    cubeEdit?: CubeEditApi;
  }
}

function ok<T>(data: T): ApiResult<T> {
  return { ok: true, data };
}

function fail<T = never>(
  code: ApiErrorCode,
  message: string,
  details?: Readonly<Record<string, unknown>>
): ApiResult<T> {
  return {
    ok: false,
    error: details ? { code, message, details } : { code, message }
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasForbiddenKeys(value: unknown, seen = new Set<unknown>()): boolean {
  if (value === null || typeof value !== 'object') {
    return false;
  }
  if (value instanceof Uint8Array || (typeof Blob !== 'undefined' && value instanceof Blob)) {
    return false;
  }
  if (seen.has(value)) {
    return false;
  }
  seen.add(value);
  if (Array.isArray(value)) {
    for (const item of value) {
      if (hasForbiddenKeys(item, seen)) {
        return true;
      }
    }
    return false;
  }
  for (const key of Object.getOwnPropertyNames(value)) {
    if (FORBIDDEN_KEYS.has(key)) {
      return true;
    }
    if (hasForbiddenKeys((value as Record<string, unknown>)[key], seen)) {
      return true;
    }
  }
  return false;
}

function isFiniteVec3(value: unknown): value is Vec3 {
  return (
    isRecord(value) &&
    typeof value.x === 'number' &&
    Number.isFinite(value.x) &&
    typeof value.y === 'number' &&
    Number.isFinite(value.y) &&
    typeof value.z === 'number' &&
    Number.isFinite(value.z)
  );
}

function isIntegerCoord(value: unknown): value is GridCoord {
  return (
    isRecord(value) &&
    typeof value.x === 'number' &&
    Number.isInteger(value.x) &&
    typeof value.y === 'number' &&
    Number.isInteger(value.y) &&
    typeof value.z === 'number' &&
    Number.isInteger(value.z)
  );
}

function isCameraPreset(value: unknown): value is CameraPreset {
  return (
    value === 'isometric' ||
    value === 'front' ||
    value === 'back' ||
    value === 'left' ||
    value === 'right' ||
    value === 'top'
  );
}

function isValidKeyName(key: string): key is CubeAssetKeyName {
  return (CUBE_ASSET_KEY_NAMES as readonly string[]).includes(key);
}

/**
 * Pure integer 3D Bresenham line rasterizer inclusive of both endpoints.
 * Guarantees deterministic output and stays strictly within [min(from, to), max(from, to)].
 */
export function rasterizeLine3D(from: GridCoord, to: GridCoord): GridCoord[] {
  const points: GridCoord[] = [];
  let x = from.x;
  let y = from.y;
  let z = from.z;
  const dx = Math.abs(to.x - from.x);
  const dy = Math.abs(to.y - from.y);
  const dz = Math.abs(to.z - from.z);
  const xs = to.x >= from.x ? 1 : -1;
  const ys = to.y >= from.y ? 1 : -1;
  const zs = to.z >= from.z ? 1 : -1;

  points.push({ x, y, z });

  if (dx >= dy && dx >= dz) {
    let p1 = 2 * dy - dx;
    let p2 = 2 * dz - dx;
    while (x !== to.x) {
      x += xs;
      if (p1 >= 0) {
        y += ys;
        p1 -= 2 * dx;
      }
      if (p2 >= 0) {
        z += zs;
        p2 -= 2 * dx;
      }
      p1 += 2 * dy;
      p2 += 2 * dz;
      points.push({ x, y, z });
    }
  } else if (dy >= dx && dy >= dz) {
    let p1 = 2 * dx - dy;
    let p2 = 2 * dz - dy;
    while (y !== to.y) {
      y += ys;
      if (p1 >= 0) {
        x += xs;
        p1 -= 2 * dy;
      }
      if (p2 >= 0) {
        z += zs;
        p2 -= 2 * dy;
      }
      p1 += 2 * dx;
      p2 += 2 * dz;
      points.push({ x, y, z });
    }
  } else {
    let p1 = 2 * dy - dz;
    let p2 = 2 * dx - dz;
    while (z !== to.z) {
      z += zs;
      if (p1 >= 0) {
        y += ys;
        p1 -= 2 * dz;
      }
      if (p2 >= 0) {
        x += xs;
        p2 -= 2 * dz;
      }
      p1 += 2 * dy;
      p2 += 2 * dx;
      points.push({ x, y, z });
    }
  }
  return points;
}

export class EditorApi implements CubeEditApi {
  private readonly store: EditorStore;
  private readonly textureManager: TextureAssetManager;
  private readonly gridController: GridController;
  private readonly opfsRepository: OpfsProjectRepository;
  private readonly jsonCodec: ProjectJsonCodec;
  private readonly glbExporter: GlbExporter;
  private readonly getOpfsAvailable?: () => boolean;
  private readonly revokeObjectUrl: (url: string) => void;
  private viewportAdapter: ViewportApiAdapter | null = null;
  private txFirstError: ApiResult<never> | null = null;

  constructor(deps: EditorApiDependencies) {
    this.store = deps.store;
    this.textureManager = deps.textureManager;
    this.gridController = deps.gridController;
    this.opfsRepository = deps.opfsRepository;
    this.jsonCodec = deps.jsonCodec;
    this.glbExporter = deps.glbExporter;
    this.getOpfsAvailable = deps.getOpfsAvailable;
    this.revokeObjectUrl =
      deps.revokeObjectUrl ??
      ((url: string) => {
        if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
          URL.revokeObjectURL(url);
        }
      });
  }

  setViewportAdapter(adapter: ViewportApiAdapter | null): void {
    this.viewportAdapter = adapter;
  }

  private recordFailure<T>(
    code: ApiErrorCode,
    message: string,
    details?: Readonly<Record<string, unknown>>
  ): ApiResult<T> {
    const err = fail<never>(code, message, details);
    if (this.store.isInTransaction() && this.txFirstError === null) {
      this.txFirstError = err;
    }
    return err;
  }

  private wrapSync<T>(fn: () => ApiResult<T>): ApiResult<T> {
    try {
      return fn();
    } catch (err) {
      return this.recordFailure(
        'INTERNAL_ERROR',
        err instanceof Error ? err.message : String(err)
      );
    }
  }

  private async wrapAsync<T>(fn: () => Promise<ApiResult<T>>): Promise<ApiResult<T>> {
    if (this.store.isInTransaction()) {
      return this.recordFailure(
        'INVALID_ARGUMENT',
        'Async API operations are not allowed inside history.batch().'
      );
    }
    try {
      return await fn();
    } catch (err) {
      return fail('INTERNAL_ERROR', err instanceof Error ? err.message : String(err));
    }
  }

  private toProjectInfoDto(): ProjectInfoDto {
    const snap = this.store.getSnapshot();
    const layerCounts: Record<LayerId, number> = {};
    let totalCubeCount = 0;
    for (const layer of snap.layers) {
      const count = snap.layerCubes.get(layer.id)?.size ?? 0;
      layerCounts[layer.id] = count;
      totalCubeCount += count;
    }
    return {
      projectId: snap.projectId,
      projectName: snap.projectName,
      maxSize: { ...snap.maxSize },
      isDirty: snap.isDirty,
      activeLayerId: snap.activeLayerId,
      selectedAssetId: snap.selectedAssetId,
      activeTool: snap.activeTool,
      dimInactiveLayers: snap.dimInactiveLayers,
      canUndo: snap.canUndo,
      canRedo: snap.canRedo,
      totalCubeCount,
      layerCounts
    };
  }

  private toAssetDto(asset: CubeAsset): AssetDto {
    return {
      id: asset.id,
      name: asset.name,
      color: asset.color,
      opacity: asset.opacity,
      shape: asset.shape,
      rotation: { ...asset.rotation },
      keys: { ...asset.keys },
      hasTexture: asset.texture !== null,
      textureMeta: asset.texture
        ? {
            fileName: asset.texture.fileName,
            mimeType: asset.texture.mimeType,
            byteSize: asset.texture.byteSize
          }
        : null,
      placedCount: this.store.countCubesUsingAsset(asset.id)
    };
  }

  private toLayerDto(layer: CubeLayer): LayerDto {
    return {
      id: layer.id,
      name: layer.name,
      visible: layer.visible,
      cubeCount: this.store.countCubesInLayer(layer.id)
    };
  }

  private resolveTargetLayerId(layerId?: LayerId): ApiResult<LayerId> {
    if (layerId === undefined) {
      const active = this.store.getActiveLayer();
      if (!active) {
        return this.recordFailure('LAYER_NOT_FOUND', 'No active layer found.');
      }
      return ok(active.id);
    }
    if (typeof layerId !== 'string' || !this.store.getProjectData().layers.has(layerId)) {
      return this.recordFailure('LAYER_NOT_FOUND', `Layer not found: ${String(layerId)}`, {
        layerId
      });
    }
    return ok(layerId);
  }

  private validateBoxBounds(
    min: unknown,
    max: unknown
  ): ApiResult<{ readonly min: GridCoord; readonly max: GridCoord }> {
    if (!isIntegerCoord(min) || !isIntegerCoord(max)) {
      return this.recordFailure(
        'INVALID_ARGUMENT',
        'Bounds min and max must have integer x, y, z coordinates.'
      );
    }
    const maxSize = this.store.getSnapshot().maxSize;
    if (!isWithinBounds(min, maxSize)) {
      return this.recordFailure('OUT_OF_BOUNDS', 'Bounds min is out of project bounds.', {
        coord: min,
        maxSize
      });
    }
    if (!isWithinBounds(max, maxSize)) {
      return this.recordFailure('OUT_OF_BOUNDS', 'Bounds max is out of project bounds.', {
        coord: max,
        maxSize
      });
    }
    if (min.x > max.x || min.y > max.y || min.z > max.z) {
      return this.recordFailure('INVALID_ARGUMENT', 'Bounds min must be <= max on all axes.', {
        min,
        max
      });
    }
    return ok({ min: { ...min }, max: { ...max } });
  }

  private validateAssetFields(input: Record<string, unknown>, isCreate: boolean): ApiResult<{
    readonly name?: string;
    readonly color?: string;
    readonly opacity?: number;
    readonly shape?: AssetShape;
    readonly rotation?: Partial<AssetRotation>;
    readonly keys?: Partial<CubeAssetKeys>;
    readonly select?: boolean;
  }> {
    if (hasForbiddenKeys(input)) {
      return this.recordFailure('INVALID_ARGUMENT', 'Input contains forbidden property keys.');
    }

    let name: string | undefined;
    if (isCreate) {
      if (typeof input.name !== 'string' || input.name.trim().length === 0) {
        return this.recordFailure('INVALID_ARGUMENT', 'Asset name must be a non-empty string.');
      }
      name = input.name.trim();
    } else if (input.name !== undefined) {
      if (typeof input.name !== 'string' || input.name.trim().length === 0) {
        return this.recordFailure('INVALID_ARGUMENT', 'Asset name must be a non-empty string.');
      }
      name = input.name.trim();
    }

    let color: string | undefined;
    if (input.color !== undefined) {
      if (typeof input.color !== 'string') {
        return this.recordFailure('INVALID_ARGUMENT', 'Color must be a #rrggbb hex string.');
      }
      const normalized = normalizeHexColor(input.color);
      if (!normalized || !input.color.trim().startsWith('#')) {
        return this.recordFailure('INVALID_ARGUMENT', `Invalid hex color: ${input.color}`, {
          color: input.color
        });
      }
      color = normalized;
    }

    let opacity: number | undefined;
    if (input.opacity !== undefined) {
      if (
        typeof input.opacity !== 'number' ||
        !Number.isFinite(input.opacity) ||
        input.opacity < 0 ||
        input.opacity > 100
      ) {
        return this.recordFailure(
          'INVALID_ARGUMENT',
          'Opacity must be a finite number between 0 and 100.',
          { opacity: input.opacity }
        );
      }
      opacity = Math.round(input.opacity);
    }

    let shape: AssetShape | undefined;
    if (input.shape !== undefined) {
      if (!isValidAssetShape(input.shape)) {
        return this.recordFailure(
          'INVALID_ARGUMENT',
          `Invalid shape: ${String(input.shape)}. Expected 'cube' or 'prism'.`,
          { shape: input.shape }
        );
      }
      shape = input.shape;
    }

    let rotation: Partial<AssetRotation> | undefined;
    if (input.rotation !== undefined) {
      if (!isRecord(input.rotation)) {
        return this.recordFailure('INVALID_ARGUMENT', 'Rotation must be an object.');
      }
      const parsed: { x?: 0 | 90 | 180 | 270; y?: 0 | 90 | 180 | 270; z?: 0 | 90 | 180 | 270 } = {};
      for (const axis of ['x', 'y', 'z'] as const) {
        const val = input.rotation[axis];
        if (val !== undefined) {
          if (!isRightAngleDegrees(val)) {
            return this.recordFailure(
              'INVALID_ARGUMENT',
              `Invalid rotation.${axis}: ${String(val)}. Expected 0, 90, 180, or 270.`,
              { axis, value: val }
            );
          }
          parsed[axis] = val;
        }
      }
      rotation = parsed;
    }

    let keys: Partial<CubeAssetKeys> | undefined;
    if (input.keys !== undefined) {
      if (!isRecord(input.keys)) {
        return this.recordFailure('INVALID_ARGUMENT', 'Keys must be an object.');
      }
      const parsedKeys: Partial<CubeAssetKeys> = {};
      for (const [k, v] of Object.entries(input.keys)) {
        if (!isValidKeyName(k)) {
          return this.recordFailure('INVALID_ARGUMENT', `Invalid asset key name: ${k}`, {
            key: k
          });
        }
        if (typeof v !== 'string') {
          return this.recordFailure('INVALID_ARGUMENT', `Key ${k} must be a string.`, { key: k });
        }
        if (v.length > MAX_ASSET_KEY_LENGTH) {
          return this.recordFailure(
            'INVALID_ARGUMENT',
            `Key ${k} exceeds maximum length ${MAX_ASSET_KEY_LENGTH}.`,
            { key: k, length: v.length }
          );
        }
        parsedKeys[k] = v;
      }
      keys = parsedKeys;
    }

    let select: boolean | undefined;
    if (isCreate && input.select !== undefined) {
      if (typeof input.select !== 'boolean') {
        return this.recordFailure('INVALID_ARGUMENT', 'select must be a boolean.');
      }
      select = input.select;
    }

    return ok({ name, color, opacity, shape, rotation, keys, select });
  }

  getCapabilities(): ApiResult<ApiCapabilities> {
    return this.wrapSync(() =>
      ok({
        apiVersion: EDITOR_API_VERSION,
        namespaces: {
          project: ['getInfo', 'create'],
          assets: ['list', 'get', 'create', 'update', 'duplicate', 'delete', 'select', 'setTexture'],
          layers: ['list', 'create', 'rename', 'setVisibility', 'reorder', 'delete', 'setActive', 'setDimInactive'],
          cubes: ['get', 'set', 'remove', 'fillBox', 'fillHollowBox', 'drawLine', 'copyBox', 'clearBox', 'clearLayer'],
          history: ['undo', 'redo', 'batch'],
          viewport: ['getCamera', 'setCamera', 'setCameraPreset', 'captureScreenshot'],
          io: ['exportJson', 'importJson', 'exportGlb'],
          opfs: ['isAvailable', 'listProjects', 'saveProject', 'loadProject', 'deleteProject']
        },
        constraints: {
          gridMinSize: GRID_MIN_SIZE,
          gridMaxSize: GRID_MAX_SIZE,
          shapes: [...ASSET_SHAPES],
          rotations: [...RIGHT_ANGLE_DEGREES],
          maxTextureBytes: MAX_TEXTURE_BYTES,
          supportedTextureMimes: [...SUPPORTED_TEXTURE_MIMES],
          maxAssetKeyLength: MAX_ASSET_KEY_LENGTH,
          maxHistoryLength: MAX_HISTORY_LENGTH,
          minScreenshotSize: MIN_SCREENSHOT_SIZE,
          maxScreenshotSize: MAX_SCREENSHOT_SIZE
        },
        opfsAvailable: this.getOpfsAvailable?.() ?? false
      })
    );
  }

  getGuide(topic?: GuideTopic): ApiResult<ApiGuideDto> {
    return this.wrapSync(() => {
      if (topic === undefined) {
        return ok(buildApiGuide('overview', EDITOR_API_VERSION));
      }
      if (!isGuideTopic(topic)) {
        return this.recordFailure(
          'INVALID_ARGUMENT',
          `Invalid guide topic: ${String(topic)}.`,
          { topic, availableTopics: [...API_GUIDE_TOPICS] }
        );
      }
      return ok(buildApiGuide(topic, EDITOR_API_VERSION));
    });
  }

  readonly project: CubeEditApi['project'] = {
    getInfo: () => this.wrapSync(() => ok(this.toProjectInfoDto())),
    create: (input) =>
      this.wrapSync(() => {
        if (this.store.isInTransaction()) {
          return this.recordFailure(
            'INVALID_ARGUMENT',
            'project.create() is not allowed inside history.batch().'
          );
        }
        if (!isRecord(input) || hasForbiddenKeys(input)) {
          return this.recordFailure('INVALID_ARGUMENT', 'Invalid project create input.');
        }
        if (!isIntegerCoord(input.size)) {
          return this.recordFailure(
            'INVALID_ARGUMENT',
            'size must contain integer x, y, z values.'
          );
        }
        const name =
          input.name === undefined
            ? DEFAULT_PROJECT_NAME
            : typeof input.name === 'string'
              ? input.name.trim() || DEFAULT_PROJECT_NAME
              : null;
        if (name === null) {
          return this.recordFailure('INVALID_ARGUMENT', 'name must be a string.');
        }
        if (
          input.includeDefaultAsset !== undefined &&
          typeof input.includeDefaultAsset !== 'boolean'
        ) {
          return this.recordFailure('INVALID_ARGUMENT', 'includeDefaultAsset must be a boolean.');
        }
        if (
          input.dimInactiveLayers !== undefined &&
          typeof input.dimInactiveLayers !== 'boolean'
        ) {
          return this.recordFailure('INVALID_ARGUMENT', 'dimInactiveLayers must be a boolean.');
        }
        const result = this.store.createNewProject(input.size, name, {
          includeDefaultAsset: input.includeDefaultAsset,
          dimInactiveLayers: input.dimInactiveLayers
        });
        if (!result.ok) {
          return this.recordFailure(
            'OUT_OF_BOUNDS',
            `Project size axes must be integers between ${GRID_MIN_SIZE} and ${GRID_MAX_SIZE}.`,
            { size: input.size, errors: result.errors }
          );
        }
        this.gridController.resetForProjectSize(this.store.getSnapshot().maxSize);
        return ok(this.toProjectInfoDto());
      })
  };

  readonly assets: CubeEditApi['assets'] = {
    list: () =>
      this.wrapSync(() => ok(this.store.getSnapshot().assets.map((a) => this.toAssetDto(a)))),
    get: (assetId) =>
      this.wrapSync(() => {
        const asset = this.store.getProjectData().assets.get(assetId);
        if (!asset) {
          return this.recordFailure('ASSET_NOT_FOUND', `Asset not found: ${String(assetId)}`, {
            assetId
          });
        }
        return ok(this.toAssetDto(asset));
      }),
    create: (input) =>
      this.wrapSync(() => {
        if (!isRecord(input)) {
          return this.recordFailure('INVALID_ARGUMENT', 'Asset input must be an object.');
        }
        const validated = this.validateAssetFields(input, true);
        if (!validated.ok) {
          return validated;
        }
        const v = validated.data;
        const id = this.store.addAssetWithOptions({
          name: v.name!,
          color: v.color,
          opacity: v.opacity,
          shape: v.shape ?? DEFAULT_ASSET_SHAPE,
          rotation: v.rotation,
          keys: v.keys,
          select: v.select
        });
        const created = this.store.getProjectData().assets.get(id)!;
        return ok(this.toAssetDto(created));
      }),
    update: (assetId, patch) =>
      this.wrapSync(() => {
        const existing = this.store.getProjectData().assets.get(assetId);
        if (!existing) {
          return this.recordFailure('ASSET_NOT_FOUND', `Asset not found: ${String(assetId)}`, {
            assetId
          });
        }
        if (!isRecord(patch)) {
          return this.recordFailure('INVALID_ARGUMENT', 'Patch must be an object.');
        }
        const validated = this.validateAssetFields(patch, false);
        if (!validated.ok) {
          return validated;
        }
        this.store.updateAsset(assetId, validated.data);
        const updated = this.store.getProjectData().assets.get(assetId)!;
        return ok(this.toAssetDto(updated));
      }),
    duplicate: (assetId, patch) =>
      this.wrapSync(() => {
        if (!this.store.getProjectData().assets.has(assetId)) {
          return this.recordFailure('ASSET_NOT_FOUND', `Asset not found: ${String(assetId)}`, {
            assetId
          });
        }
        let validatedPatch:
          | {
              readonly name?: string;
              readonly color?: string;
              readonly opacity?: number;
              readonly shape?: AssetShape;
              readonly rotation?: Partial<AssetRotation>;
              readonly keys?: Partial<CubeAssetKeys>;
            }
          | undefined;
        if (patch !== undefined) {
          if (!isRecord(patch)) {
            return this.recordFailure('INVALID_ARGUMENT', 'Patch must be an object.');
          }
          const validated = this.validateAssetFields(patch, false);
          if (!validated.ok) {
            return validated;
          }
          validatedPatch = validated.data;
        }
        const newId = this.store.duplicateAsset(assetId, validatedPatch);
        if (!newId) {
          return this.recordFailure('ASSET_NOT_FOUND', `Asset not found: ${String(assetId)}`, {
            assetId
          });
        }
        const duplicated = this.store.getProjectData().assets.get(newId)!;
        return ok(this.toAssetDto(duplicated));
      }),
    delete: (assetId) =>
      this.wrapSync(() => {
        if (!this.store.getProjectData().assets.has(assetId)) {
          return this.recordFailure('ASSET_NOT_FOUND', `Asset not found: ${String(assetId)}`, {
            assetId
          });
        }
        const removedCubeCount = this.store.countCubesUsingAsset(assetId);
        this.store.deleteAsset(assetId);
        return ok({ deletedAssetId: assetId, removedCubeCount });
      }),
    select: (assetId) =>
      this.wrapSync(() => {
        if (!this.store.getProjectData().assets.has(assetId)) {
          return this.recordFailure('ASSET_NOT_FOUND', `Asset not found: ${String(assetId)}`, {
            assetId
          });
        }
        this.store.selectAsset(assetId);
        return ok({ selectedAssetId: assetId });
      }),
    setTexture: (assetId, input) =>
      this.wrapAsync(async () => {
        const existing = this.store.getProjectData().assets.get(assetId);
        if (!existing) {
          return fail('ASSET_NOT_FOUND', `Asset not found: ${String(assetId)}`, { assetId });
        }
        if (input === null) {
          this.store.updateAsset(assetId, { texture: null });
          return ok(this.toAssetDto(this.store.getProjectData().assets.get(assetId)!));
        }
        if (!isRecord(input) || hasForbiddenKeys(input)) {
          return fail('INVALID_ARGUMENT', 'Texture input must be an object or null.');
        }
        if (typeof input.fileName !== 'string' || input.fileName.trim().length === 0) {
          return fail('INVALID_ARGUMENT', 'Texture fileName must be a non-empty string.');
        }

        const fileName = input.fileName.trim();
        let blob: Blob;

        if (typeof input.data === 'string') {
          const trimmed = input.data.trim();
          if (trimmed.length === 0) {
            return fail('TEXTURE_INVALID', 'Texture data string is empty.', {
              reason: 'EMPTY_FILE'
            });
          }
          let base64Payload = trimmed;
          let mimeHint = '';
          const dataUrlMatch = DATA_URL_IMAGE_RE.exec(trimmed);
          if (dataUrlMatch) {
            mimeHint = dataUrlMatch[1]!.toLowerCase();
            base64Payload = dataUrlMatch[2]!;
          } else if (URL_SCHEME_RE.test(trimmed)) {
            return fail(
              'INVALID_ARGUMENT',
              'External URLs and non-image data URLs are forbidden for texture input.'
            );
          }

          const approxBytes = Math.floor((base64Payload.replace(/\s+/g, '').length * 3) / 4);
          if (approxBytes > MAX_TEXTURE_BYTES + 4) {
            return fail('TEXTURE_INVALID', 'Texture exceeds maximum size of 5MB.', {
              reason: 'FILE_TOO_LARGE'
            });
          }

          const decoded = base64ToUint8Array(base64Payload);
          if (!decoded) {
            return fail('TEXTURE_INVALID', 'Invalid base64 texture data.', {
              reason: 'INVALID_BASE64'
            });
          }
          const copy = new Uint8Array(decoded.byteLength);
          copy.set(decoded);
          blob = new Blob([copy.buffer], mimeHint ? { type: mimeHint } : undefined);
        } else if (input.data instanceof Uint8Array) {
          const copy = new Uint8Array(input.data.byteLength);
          copy.set(input.data);
          blob = new Blob([copy]);
        } else if (typeof Blob !== 'undefined' && input.data instanceof Blob) {
          blob = input.data;
        } else {
          return fail(
            'INVALID_ARGUMENT',
            'Texture data must be a base64 string, image data URL, Uint8Array, or Blob.'
          );
        }

        const uploadResult = await this.textureManager.loadFromBlob(blob, fileName);
        if (!uploadResult.ok) {
          return fail('TEXTURE_INVALID', uploadResult.message, {
            reason: uploadResult.errorCode
          });
        }
        this.store.updateAsset(assetId, { texture: uploadResult.texture });
        return ok(this.toAssetDto(this.store.getProjectData().assets.get(assetId)!));
      })
  };

  readonly layers: CubeEditApi['layers'] = {
    list: () =>
      this.wrapSync(() => ok(this.store.getSnapshot().layers.map((l) => this.toLayerDto(l)))),
    create: (input) =>
      this.wrapSync(() => {
        if (input !== undefined && (!isRecord(input) || hasForbiddenKeys(input))) {
          return this.recordFailure('INVALID_ARGUMENT', 'Layer input must be an object.');
        }
        if (input?.name !== undefined && typeof input.name !== 'string') {
          return this.recordFailure('INVALID_ARGUMENT', 'Layer name must be a string.');
        }
        if (input?.visible !== undefined && typeof input.visible !== 'boolean') {
          return this.recordFailure('INVALID_ARGUMENT', 'Layer visible must be a boolean.');
        }
        if (input?.select !== undefined && typeof input.select !== 'boolean') {
          return this.recordFailure('INVALID_ARGUMENT', 'Layer select must be a boolean.');
        }
        const id = this.store.addLayerWithOptions({
          name: input?.name,
          visible: input?.visible,
          select: input?.select
        });
        const layer = this.store.getProjectData().layers.get(id)!;
        return ok(this.toLayerDto(layer));
      }),
    rename: (layerId, name) =>
      this.wrapSync(() => {
        if (!this.store.getProjectData().layers.has(layerId)) {
          return this.recordFailure('LAYER_NOT_FOUND', `Layer not found: ${String(layerId)}`, {
            layerId
          });
        }
        if (typeof name !== 'string' || name.trim().length === 0) {
          return this.recordFailure('INVALID_ARGUMENT', 'Layer name must be a non-empty string.');
        }
        this.store.renameLayer(layerId, name.trim());
        return ok(this.toLayerDto(this.store.getProjectData().layers.get(layerId)!));
      }),
    setVisibility: (layerId, visible) =>
      this.wrapSync(() => {
        const layer = this.store.getProjectData().layers.get(layerId);
        if (!layer) {
          return this.recordFailure('LAYER_NOT_FOUND', `Layer not found: ${String(layerId)}`, {
            layerId
          });
        }
        if (typeof visible !== 'boolean') {
          return this.recordFailure('INVALID_ARGUMENT', 'visible must be a boolean.');
        }
        if (layer.visible !== visible) {
          this.store.toggleLayerVisibility(layerId);
        }
        return ok(this.toLayerDto(this.store.getProjectData().layers.get(layerId)!));
      }),
    reorder: (layerId, target) =>
      this.wrapSync(() => {
        if (!this.store.getProjectData().layers.has(layerId)) {
          return this.recordFailure('LAYER_NOT_FOUND', `Layer not found: ${String(layerId)}`, {
            layerId
          });
        }
        if (!isRecord(target) || hasForbiddenKeys(target)) {
          return this.recordFailure('INVALID_ARGUMENT', 'Reorder target must be an object.');
        }
        if ('direction' in target) {
          if (target.direction !== 'up' && target.direction !== 'down') {
            return this.recordFailure('INVALID_ARGUMENT', "direction must be 'up' or 'down'.");
          }
          this.store.moveLayer(layerId, target.direction);
        } else if ('index' in target) {
          const maxIndex = this.store.getSnapshot().layers.length - 1;
          if (
            typeof target.index !== 'number' ||
            !Number.isInteger(target.index) ||
            target.index < 0 ||
            target.index > maxIndex
          ) {
            return this.recordFailure(
              'INVALID_ARGUMENT',
              `index must be an integer between 0 and ${maxIndex}.`,
              { index: target.index, maxIndex }
            );
          }
          this.store.moveLayerToIndex(layerId, target.index);
        } else {
          return this.recordFailure(
            'INVALID_ARGUMENT',
            'Reorder target must contain direction or index.'
          );
        }
        return ok(this.store.getSnapshot().layers.map((l) => this.toLayerDto(l)));
      }),
    delete: (layerId) =>
      this.wrapSync(() => {
        if (!this.store.getProjectData().layers.has(layerId)) {
          return this.recordFailure('LAYER_NOT_FOUND', `Layer not found: ${String(layerId)}`, {
            layerId
          });
        }
        if (this.store.getSnapshot().layers.length <= 1) {
          return this.recordFailure(
            'LAST_LAYER_DELETE_FORBIDDEN',
            'Cannot delete the last remaining layer.'
          );
        }
        const removedCubeCount = this.store.countCubesInLayer(layerId);
        this.store.deleteLayer(layerId);
        return ok({ deletedLayerId: layerId, removedCubeCount });
      }),
    setActive: (layerId) =>
      this.wrapSync(() => {
        if (!this.store.getProjectData().layers.has(layerId)) {
          return this.recordFailure('LAYER_NOT_FOUND', `Layer not found: ${String(layerId)}`, {
            layerId
          });
        }
        this.store.selectLayer(layerId);
        return ok({ activeLayerId: layerId });
      }),
    setDimInactive: (dim) =>
      this.wrapSync(() => {
        if (typeof dim !== 'boolean') {
          return this.recordFailure('INVALID_ARGUMENT', 'dim must be a boolean.');
        }
        this.store.setDimInactiveLayers(dim);
        return ok({ dimInactiveLayers: dim });
      })
  };

  readonly cubes: CubeEditApi['cubes'] = {
    get: (filter) =>
      this.wrapSync(() => {
        if (filter !== undefined && (!isRecord(filter) || hasForbiddenKeys(filter))) {
          return this.recordFailure('INVALID_ARGUMENT', 'Filter must be an object.');
        }
        const project = this.store.getProjectData();
        let targetLayerIds: LayerId[];
        if (filter?.layerId === 'all') {
          targetLayerIds = [...project.layerOrder];
        } else {
          const resolved = this.resolveTargetLayerId(filter?.layerId);
          if (!resolved.ok) {
            return resolved;
          }
          targetLayerIds = [resolved.data];
        }

        let bounds: { readonly min: GridCoord; readonly max: GridCoord } | null = null;
        if (filter?.bounds !== undefined) {
          if (!isRecord(filter.bounds)) {
            return this.recordFailure('INVALID_ARGUMENT', 'bounds must be an object.');
          }
          const validatedBounds = this.validateBoxBounds(filter.bounds.min, filter.bounds.max);
          if (!validatedBounds.ok) {
            return validatedBounds;
          }
          bounds = validatedBounds.data;
        }

        const assetFilter = filter?.assetId;
        if (assetFilter !== undefined && typeof assetFilter !== 'string') {
          return this.recordFailure('INVALID_ARGUMENT', 'assetId filter must be a string.');
        }

        const cubes: PlacedCubeDto[] = [];
        for (const layerId of targetLayerIds) {
          const layerMap = project.layerCubes.get(layerId);
          if (!layerMap) {
            continue;
          }
          for (const [key, placedAssetId] of layerMap.entries()) {
            if (assetFilter !== undefined && placedAssetId !== assetFilter) {
              continue;
            }
            const coord = parseCoordKey(key);
            if (
              bounds &&
              (coord.x < bounds.min.x ||
                coord.x > bounds.max.x ||
                coord.y < bounds.min.y ||
                coord.y > bounds.max.y ||
                coord.z < bounds.min.z ||
                coord.z > bounds.max.z)
            ) {
              continue;
            }
            cubes.push({
              layerId,
              x: coord.x,
              y: coord.y,
              z: coord.z,
              assetId: placedAssetId
            });
          }
        }
        return ok({ count: cubes.length, cubes });
      }),
    set: (input) =>
      this.wrapSync(() => {
        if (!isRecord(input) || hasForbiddenKeys(input)) {
          return this.recordFailure('INVALID_ARGUMENT', 'Input must be an object.');
        }
        const resolvedLayer = this.resolveTargetLayerId(input.layerId);
        if (!resolvedLayer.ok) {
          return resolvedLayer;
        }
        if (!Array.isArray(input.cubes)) {
          return this.recordFailure('INVALID_ARGUMENT', 'cubes must be an array.');
        }

        const layerId = resolvedLayer.data;
        const project = this.store.getProjectData();
        const maxSize = project.maxSize;

        // Strict atomic pre-validation with last-write-wins dedup per coord
        const deduped = new Map<string, { readonly coord: GridCoord; readonly assetId: AssetId }>();
        for (let i = 0; i < input.cubes.length; i += 1) {
          const item = input.cubes[i];
          if (!isRecord(item) || !isIntegerCoord(item)) {
            return this.recordFailure(
              'INVALID_ARGUMENT',
              `Cube at index ${i} must have integer x, y, z coordinates.`,
              { index: i }
            );
          }
          if (!isWithinBounds(item, maxSize)) {
            return this.recordFailure(
              'OUT_OF_BOUNDS',
              `Cube at index ${i} (${item.x}, ${item.y}, ${item.z}) is out of bounds.`,
              { index: i, coord: { x: item.x, y: item.y, z: item.z }, maxSize }
            );
          }
          if (typeof item.assetId !== 'string' || !project.assets.has(item.assetId)) {
            return this.recordFailure(
              'ASSET_NOT_FOUND',
              `Asset not found at index ${i}: ${String(item.assetId)}`,
              { index: i, assetId: item.assetId }
            );
          }
          const coord: GridCoord = { x: item.x, y: item.y, z: item.z };
          deduped.set(toCoordKey(coord), { coord, assetId: item.assetId });
        }

        const layerMap = project.layerCubes.get(layerId);
        const diffs: CubeDiff[] = [];
        for (const [key, entry] of deduped.entries()) {
          const prevAssetId = layerMap?.get(key) ?? null;
          if (prevAssetId !== entry.assetId) {
            diffs.push({
              layerId,
              key,
              coord: entry.coord,
              prevAssetId,
              nextAssetId: entry.assetId
            });
          }
        }

        this.store.applyBatchCubeChanges('API Set Cubes', diffs);
        return ok({ layerId, changedCount: diffs.length });
      }),
    remove: (input) =>
      this.wrapSync(() => {
        if (!isRecord(input) || hasForbiddenKeys(input)) {
          return this.recordFailure('INVALID_ARGUMENT', 'Input must be an object.');
        }
        const resolvedLayer = this.resolveTargetLayerId(input.layerId);
        if (!resolvedLayer.ok) {
          return resolvedLayer;
        }
        if (!Array.isArray(input.coords)) {
          return this.recordFailure('INVALID_ARGUMENT', 'coords must be an array.');
        }

        const layerId = resolvedLayer.data;
        const project = this.store.getProjectData();
        const maxSize = project.maxSize;
        const deduped = new Map<string, GridCoord>();

        for (let i = 0; i < input.coords.length; i += 1) {
          const item = input.coords[i];
          if (!isIntegerCoord(item)) {
            return this.recordFailure(
              'INVALID_ARGUMENT',
              `Coordinate at index ${i} must have integer x, y, z values.`,
              { index: i }
            );
          }
          if (!isWithinBounds(item, maxSize)) {
            return this.recordFailure(
              'OUT_OF_BOUNDS',
              `Coordinate at index ${i} (${item.x}, ${item.y}, ${item.z}) is out of bounds.`,
              { index: i, coord: { x: item.x, y: item.y, z: item.z }, maxSize }
            );
          }
          const coord: GridCoord = { x: item.x, y: item.y, z: item.z };
          deduped.set(toCoordKey(coord), coord);
        }

        const layerMap = project.layerCubes.get(layerId);
        const diffs: CubeDiff[] = [];
        for (const [key, coord] of deduped.entries()) {
          const prevAssetId = layerMap?.get(key) ?? null;
          if (prevAssetId !== null) {
            diffs.push({
              layerId,
              key,
              coord,
              prevAssetId,
              nextAssetId: null
            });
          }
        }

        this.store.applyBatchCubeChanges('API Remove Cubes', diffs);
        return ok({ layerId, removedCount: diffs.length });
      }),
    fillBox: (input) =>
      this.wrapSync(() => {
        if (!isRecord(input) || hasForbiddenKeys(input)) {
          return this.recordFailure('INVALID_ARGUMENT', 'Input must be an object.');
        }
        const resolvedLayer = this.resolveTargetLayerId(input.layerId);
        if (!resolvedLayer.ok) {
          return resolvedLayer;
        }
        const bounds = this.validateBoxBounds(input.min, input.max);
        if (!bounds.ok) {
          return bounds;
        }
        const project = this.store.getProjectData();
        if (typeof input.assetId !== 'string' || !project.assets.has(input.assetId)) {
          return this.recordFailure(
            'ASSET_NOT_FOUND',
            `Asset not found: ${String(input.assetId)}`,
            { assetId: input.assetId }
          );
        }

        const layerId = resolvedLayer.data;
        const { min, max } = bounds.data;
        const layerMap = project.layerCubes.get(layerId);
        const diffs: CubeDiff[] = [];

        for (let y = min.y; y <= max.y; y += 1) {
          for (let z = min.z; z <= max.z; z += 1) {
            for (let x = min.x; x <= max.x; x += 1) {
              const key = `${x},${y},${z}`;
              const prevAssetId = layerMap?.get(key) ?? null;
              if (prevAssetId !== input.assetId) {
                diffs.push({
                  layerId,
                  key,
                  coord: { x, y, z },
                  prevAssetId,
                  nextAssetId: input.assetId
                });
              }
            }
          }
        }

        this.store.applyBatchCubeChanges('API Fill Box', diffs);
        return ok({ layerId, changedCount: diffs.length });
      }),
    fillHollowBox: (input) =>
      this.wrapSync(() => {
        if (!isRecord(input) || hasForbiddenKeys(input)) {
          return this.recordFailure('INVALID_ARGUMENT', 'Input must be an object.');
        }
        const resolvedLayer = this.resolveTargetLayerId(input.layerId);
        if (!resolvedLayer.ok) {
          return resolvedLayer;
        }
        const bounds = this.validateBoxBounds(input.min, input.max);
        if (!bounds.ok) {
          return bounds;
        }
        const project = this.store.getProjectData();
        if (typeof input.assetId !== 'string' || !project.assets.has(input.assetId)) {
          return this.recordFailure(
            'ASSET_NOT_FOUND',
            `Asset not found: ${String(input.assetId)}`,
            { assetId: input.assetId }
          );
        }
        if (input.includeFloor !== undefined && typeof input.includeFloor !== 'boolean') {
          return this.recordFailure('INVALID_ARGUMENT', 'includeFloor must be a boolean.');
        }
        if (input.includeCeiling !== undefined && typeof input.includeCeiling !== 'boolean') {
          return this.recordFailure('INVALID_ARGUMENT', 'includeCeiling must be a boolean.');
        }

        const includeFloor = input.includeFloor ?? true;
        const includeCeiling = input.includeCeiling ?? false;
        const layerId = resolvedLayer.data;
        const { min, max } = bounds.data;
        const layerMap = project.layerCubes.get(layerId);
        const diffs: CubeDiff[] = [];

        for (let y = min.y; y <= max.y; y += 1) {
          const onFloor = includeFloor && y === min.y;
          const onCeiling = includeCeiling && y === max.y;
          for (let z = min.z; z <= max.z; z += 1) {
            const onZWall = z === min.z || z === max.z;
            for (let x = min.x; x <= max.x; x += 1) {
              const onXWall = x === min.x || x === max.x;
              if (!onXWall && !onZWall && !onFloor && !onCeiling) {
                continue;
              }
              const key = `${x},${y},${z}`;
              const prevAssetId = layerMap?.get(key) ?? null;
              if (prevAssetId !== input.assetId) {
                diffs.push({
                  layerId,
                  key,
                  coord: { x, y, z },
                  prevAssetId,
                  nextAssetId: input.assetId
                });
              }
            }
          }
        }

        this.store.applyBatchCubeChanges('API Fill Hollow Box', diffs);
        return ok({ layerId, changedCount: diffs.length });
      }),
    drawLine: (input) =>
      this.wrapSync(() => {
        if (!isRecord(input) || hasForbiddenKeys(input)) {
          return this.recordFailure('INVALID_ARGUMENT', 'Input must be an object.');
        }
        const resolvedLayer = this.resolveTargetLayerId(input.layerId);
        if (!resolvedLayer.ok) {
          return resolvedLayer;
        }
        if (!isIntegerCoord(input.from) || !isIntegerCoord(input.to)) {
          return this.recordFailure(
            'INVALID_ARGUMENT',
            'from and to must have integer x, y, z coordinates.'
          );
        }
        const project = this.store.getProjectData();
        const maxSize = project.maxSize;
        if (!isWithinBounds(input.from, maxSize)) {
          return this.recordFailure('OUT_OF_BOUNDS', 'Line start (from) is out of project bounds.', {
            coord: input.from,
            maxSize
          });
        }
        if (!isWithinBounds(input.to, maxSize)) {
          return this.recordFailure('OUT_OF_BOUNDS', 'Line end (to) is out of project bounds.', {
            coord: input.to,
            maxSize
          });
        }
        if (typeof input.assetId !== 'string' || !project.assets.has(input.assetId)) {
          return this.recordFailure(
            'ASSET_NOT_FOUND',
            `Asset not found: ${String(input.assetId)}`,
            { assetId: input.assetId }
          );
        }

        const layerId = resolvedLayer.data;
        const layerMap = project.layerCubes.get(layerId);
        const points = rasterizeLine3D(input.from, input.to);
        const diffs: CubeDiff[] = [];

        for (const coord of points) {
          const key = toCoordKey(coord);
          const prevAssetId = layerMap?.get(key) ?? null;
          if (prevAssetId !== input.assetId) {
            diffs.push({
              layerId,
              key,
              coord,
              prevAssetId,
              nextAssetId: input.assetId
            });
          }
        }

        this.store.applyBatchCubeChanges('API Draw Line', diffs);
        return ok({ layerId, changedCount: diffs.length, pointCount: points.length });
      }),
    copyBox: (input) =>
      this.wrapSync(() => {
        if (!isRecord(input) || hasForbiddenKeys(input)) {
          return this.recordFailure('INVALID_ARGUMENT', 'Input must be an object.');
        }
        const resolvedSource = this.resolveTargetLayerId(input.sourceLayerId);
        if (!resolvedSource.ok) {
          return resolvedSource;
        }
        const resolvedTarget = this.resolveTargetLayerId(
          input.targetLayerId ?? resolvedSource.data
        );
        if (!resolvedTarget.ok) {
          return resolvedTarget;
        }
        const bounds = this.validateBoxBounds(input.min, input.max);
        if (!bounds.ok) {
          return bounds;
        }
        if (!isIntegerCoord(input.offset)) {
          return this.recordFailure(
            'INVALID_ARGUMENT',
            'offset must have integer x, y, z values.'
          );
        }
        if (input.skipEmpty !== undefined && typeof input.skipEmpty !== 'boolean') {
          return this.recordFailure('INVALID_ARGUMENT', 'skipEmpty must be a boolean.');
        }

        const project = this.store.getProjectData();
        const maxSize = project.maxSize;
        const { min, max } = bounds.data;
        const offset = input.offset;
        const targetMin: GridCoord = {
          x: min.x + offset.x,
          y: min.y + offset.y,
          z: min.z + offset.z
        };
        const targetMax: GridCoord = {
          x: max.x + offset.x,
          y: max.y + offset.y,
          z: max.z + offset.z
        };
        if (!isWithinBounds(targetMin, maxSize) || !isWithinBounds(targetMax, maxSize)) {
          return this.recordFailure(
            'OUT_OF_BOUNDS',
            'Copy destination bounds exceed project bounds.',
            { targetMin, targetMax, maxSize }
          );
        }

        const sourceLayerId = resolvedSource.data;
        const targetLayerId = resolvedTarget.data;
        const skipEmpty = input.skipEmpty ?? true;
        const sourceMap = project.layerCubes.get(sourceLayerId);
        const targetMap = project.layerCubes.get(targetLayerId);

        // Snapshot source box before computing diffs so overlapping same-layer copies are deterministic
        const snapshotEntries: { readonly dst: GridCoord; readonly srcAssetId: AssetId | null }[] = [];
        for (let y = min.y; y <= max.y; y += 1) {
          for (let z = min.z; z <= max.z; z += 1) {
            for (let x = min.x; x <= max.x; x += 1) {
              const srcKey = `${x},${y},${z}`;
              const srcAssetId = sourceMap?.get(srcKey) ?? null;
              if (skipEmpty && srcAssetId === null) {
                continue;
              }
              snapshotEntries.push({
                dst: { x: x + offset.x, y: y + offset.y, z: z + offset.z },
                srcAssetId
              });
            }
          }
        }

        const diffs: CubeDiff[] = [];
        for (const entry of snapshotEntries) {
          const dstKey = toCoordKey(entry.dst);
          const prevAssetId = targetMap?.get(dstKey) ?? null;
          if (prevAssetId !== entry.srcAssetId) {
            diffs.push({
              layerId: targetLayerId,
              key: dstKey,
              coord: entry.dst,
              prevAssetId,
              nextAssetId: entry.srcAssetId
            });
          }
        }

        this.store.applyBatchCubeChanges('API Copy Box', diffs);
        return ok({ sourceLayerId, targetLayerId, changedCount: diffs.length });
      }),
    clearBox: (input) =>
      this.wrapSync(() => {
        if (!isRecord(input) || hasForbiddenKeys(input)) {
          return this.recordFailure('INVALID_ARGUMENT', 'Input must be an object.');
        }
        const resolvedLayer = this.resolveTargetLayerId(input.layerId);
        if (!resolvedLayer.ok) {
          return resolvedLayer;
        }
        const bounds = this.validateBoxBounds(input.min, input.max);
        if (!bounds.ok) {
          return bounds;
        }
        const layerId = resolvedLayer.data;
        const { min, max } = bounds.data;
        const layerMap = this.store.getProjectData().layerCubes.get(layerId);
        const diffs: CubeDiff[] = [];

        if (layerMap) {
          for (const [key, prevAssetId] of layerMap.entries()) {
            const coord = parseCoordKey(key);
            if (
              coord.x >= min.x &&
              coord.x <= max.x &&
              coord.y >= min.y &&
              coord.y <= max.y &&
              coord.z >= min.z &&
              coord.z <= max.z
            ) {
              diffs.push({
                layerId,
                key,
                coord,
                prevAssetId,
                nextAssetId: null
              });
            }
          }
        }

        this.store.applyBatchCubeChanges('API Clear Box', diffs);
        return ok({ layerId, removedCount: diffs.length });
      }),
    clearLayer: (input) =>
      this.wrapSync(() => {
        if (input !== undefined && (!isRecord(input) || hasForbiddenKeys(input))) {
          return this.recordFailure('INVALID_ARGUMENT', 'Input must be an object.');
        }
        const resolvedLayer = this.resolveTargetLayerId(input?.layerId);
        if (!resolvedLayer.ok) {
          return resolvedLayer;
        }
        const layerId = resolvedLayer.data;
        const layerMap = this.store.getProjectData().layerCubes.get(layerId);
        const diffs: CubeDiff[] = [];

        if (layerMap) {
          for (const [key, prevAssetId] of layerMap.entries()) {
            diffs.push({
              layerId,
              key,
              coord: parseCoordKey(key),
              prevAssetId,
              nextAssetId: null
            });
          }
        }

        this.store.applyBatchCubeChanges('API Clear Layer', diffs);
        return ok({ layerId, removedCount: diffs.length });
      })
  };

  readonly history: CubeEditApi['history'] = {
    undo: () =>
      this.wrapSync(() => {
        if (this.store.isInTransaction()) {
          return this.recordFailure(
            'INVALID_ARGUMENT',
            'history.undo() is not allowed inside history.batch().'
          );
        }
        const undone = this.store.undo();
        const snap = this.store.getSnapshot();
        return ok({ undone, canUndo: snap.canUndo, canRedo: snap.canRedo });
      }),
    redo: () =>
      this.wrapSync(() => {
        if (this.store.isInTransaction()) {
          return this.recordFailure(
            'INVALID_ARGUMENT',
            'history.redo() is not allowed inside history.batch().'
          );
        }
        const redone = this.store.redo();
        const snap = this.store.getSnapshot();
        return ok({ redone, canUndo: snap.canUndo, canRedo: snap.canRedo });
      }),
    batch: <T>(fn: () => T, options?: { readonly label?: string }): ApiResult<T> => {
      if (this.store.isInTransaction()) {
        return this.recordFailure(
          'INVALID_ARGUMENT',
          'Nested history.batch() calls are not supported.'
        );
      }
      if (typeof fn !== 'function') {
        return fail('INVALID_ARGUMENT', 'history.batch() requires a callback function.');
      }
      const label = options?.label?.trim() || 'API Batch Edit';
      this.txFirstError = null;
      this.store.beginTransaction(label);
      try {
        const result = fn();
        if (this.txFirstError !== null) {
          const firstErr = this.txFirstError;
          this.txFirstError = null;
          this.store.rollbackTransaction();
          return firstErr;
        }
        if (result !== null && typeof result === 'object' && 'ok' in result && (result as { ok: unknown }).ok === false) {
          this.store.rollbackTransaction();
          return result as unknown as ApiResult<T>;
        }
        this.store.commitTransaction();
        return ok(result);
      } catch (err) {
        const firstErr = this.txFirstError;
        this.txFirstError = null;
        this.store.rollbackTransaction();
        if (firstErr !== null) {
          return firstErr;
        }
        return fail('INTERNAL_ERROR', err instanceof Error ? err.message : String(err));
      }
    }
  };

  readonly viewport: CubeEditApi['viewport'] = {
    getCamera: () =>
      this.wrapSync(() => {
        if (!this.viewportAdapter) {
          return fail('VIEWPORT_UNAVAILABLE', '3D viewport is not mounted or unavailable.');
        }
        return ok(this.viewportAdapter.getCameraState());
      }),
    setCamera: (input) =>
      this.wrapSync(() => {
        if (!this.viewportAdapter) {
          return fail('VIEWPORT_UNAVAILABLE', '3D viewport is not mounted or unavailable.');
        }
        if (!isRecord(input) || !isFiniteVec3(input.position) || !isFiniteVec3(input.target)) {
          return fail('INVALID_ARGUMENT', 'position and target must be finite {x, y, z} objects.');
        }
        const next: CameraState = {
          position: { x: input.position.x, y: input.position.y, z: input.position.z },
          target: { x: input.target.x, y: input.target.y, z: input.target.z }
        };
        this.viewportAdapter.setCameraState(next);
        return ok(this.viewportAdapter.getCameraState());
      }),
    setCameraPreset: (preset) =>
      this.wrapSync(() => {
        if (!this.viewportAdapter) {
          return fail('VIEWPORT_UNAVAILABLE', '3D viewport is not mounted or unavailable.');
        }
        if (!isCameraPreset(preset)) {
          return fail(
            'INVALID_ARGUMENT',
            `Invalid camera preset: ${String(preset)}. Expected isometric, front, back, left, right, or top.`
          );
        }
        return ok(this.viewportAdapter.setCameraPreset(preset));
      }),
    captureScreenshot: (options) =>
      this.wrapAsync(async () => {
        if (!this.viewportAdapter) {
          return fail('VIEWPORT_UNAVAILABLE', '3D viewport is not mounted or unavailable.');
        }
        if (options !== undefined && (!isRecord(options) || hasForbiddenKeys(options))) {
          return fail('INVALID_ARGUMENT', 'Screenshot options must be an object.');
        }
        const width = options?.width ?? DEFAULT_SCREENSHOT_SIZE;
        const height = options?.height ?? DEFAULT_SCREENSHOT_SIZE;
        const includeGrid = options?.includeGrid ?? false;
        const showAxes = options?.showAxes ?? false;
        if (
          !Number.isInteger(width) ||
          width < MIN_SCREENSHOT_SIZE ||
          width > MAX_SCREENSHOT_SIZE ||
          !Number.isInteger(height) ||
          height < MIN_SCREENSHOT_SIZE ||
          height > MAX_SCREENSHOT_SIZE
        ) {
          return fail(
            'INVALID_ARGUMENT',
            `Screenshot width and height must be integers between ${MIN_SCREENSHOT_SIZE} and ${MAX_SCREENSHOT_SIZE}.`,
            { width, height }
          );
        }
        if (typeof includeGrid !== 'boolean') {
          return fail('INVALID_ARGUMENT', 'includeGrid must be a boolean.');
        }
        if (typeof showAxes !== 'boolean') {
          return fail('INVALID_ARGUMENT', 'showAxes must be a boolean.');
        }
        let background: string | undefined;
        if (options?.background !== undefined) {
          if (typeof options.background !== 'string') {
            return fail(
              'INVALID_ARGUMENT',
              "background must be a #rrggbb hex color or 'transparent'."
            );
          }
          const trimmed = options.background.trim().toLowerCase();
          if (trimmed === 'transparent') {
            background = 'transparent';
          } else {
            const normalized = normalizeHexColor(trimmed);
            if (!normalized || !trimmed.startsWith('#')) {
              return fail(
                'INVALID_ARGUMENT',
                `Invalid screenshot background: ${options.background}. Expected #rrggbb or 'transparent'.`,
                { background: options.background }
              );
            }
            background = normalized;
          }
        }
        const dataUrl = await this.viewportAdapter.captureScreenshot({
          width,
          height,
          includeGrid,
          ...(background !== undefined ? { background } : {}),
          showAxes
        });
        if (!dataUrl) {
          return fail('VIEWPORT_UNAVAILABLE', 'Failed to capture 3D viewport screenshot.');
        }
        return ok({ dataUrl, width, height });
      })
  };

  readonly io: CubeEditApi['io'] = {
    exportJson: (options) =>
      this.wrapAsync(async () => {
        const includeTextures = options?.includeTextures ?? true;
        if (typeof includeTextures !== 'boolean') {
          return fail('INVALID_ARGUMENT', 'includeTextures must be a boolean.');
        }
        const snap = this.store.getSnapshot();
        const json = await this.jsonCodec.serialize(
          {
            projectName: snap.projectName,
            maxSize: snap.maxSize,
            layers: snap.layers,
            assets: snap.assets,
            layerCubes: snap.layerCubes
          },
          this.textureManager,
          { embedTextures: includeTextures }
        );
        const document = JSON.parse(json) as ProjectExportJsonV2;
        return ok({ json, document });
      }),
    importJson: (input) =>
      this.wrapAsync(async () => {
        let rawJson: string;
        if (typeof input === 'string') {
          rawJson = input;
        } else if (isRecord(input)) {
          if (hasForbiddenKeys(input)) {
            return fail('INVALID_PROJECT_JSON', 'JSON input contains forbidden property keys.');
          }
          rawJson = JSON.stringify(input);
        } else {
          return fail('INVALID_ARGUMENT', 'importJson expects a JSON string or plain object.');
        }

        const result = await this.jsonCodec.parseAndValidate(
          rawJson,
          DEFAULT_PROJECT_NAME,
          this.textureManager
        );
        if (!result.ok) {
          return fail('INVALID_PROJECT_JSON', result.message, {
            reason: result.errorCode
          });
        }
        this.store.loadProject(
          {
            meta: { id: null, name: result.projectName, updatedAt: null },
            maxSize: result.maxSize,
            layers: result.layers,
            assets: result.assets,
            layerCubes: result.layerCubes
          },
          { markDirty: false }
        );
        this.gridController.resetForProjectSize(this.store.getSnapshot().maxSize);
        return ok({
          project: this.toProjectInfoDto(),
          missingTextureFileNames: result.missingTextureFileNames
        });
      }),
    exportGlb: (options) =>
      this.wrapAsync(async () => {
        const format = options?.format ?? 'uint8array';
        if (format !== 'uint8array' && format !== 'base64') {
          return fail('INVALID_ARGUMENT', "format must be 'uint8array' or 'base64'.");
        }
        const snap = this.store.getSnapshot();
        const result = await this.glbExporter.exportToGlb(
          {
            maxSize: snap.maxSize,
            layers: snap.layers,
            assets: snap.assets,
            layerCubes: snap.layerCubes
          },
          this.textureManager
        );
        if (!result.ok) {
          return fail('EXPORT_FAILED', result.message, { reason: result.errorCode });
        }
        const bytes = new Uint8Array(await result.blob.arrayBuffer());
        if (format === 'base64') {
          return ok({
            format: 'base64' as const,
            base64: uint8ArrayToBase64(bytes),
            byteLength: bytes.byteLength
          });
        }
        return ok({
          format: 'uint8array' as const,
          bytes,
          byteLength: bytes.byteLength
        });
      })
  };

  readonly opfs: CubeEditApi['opfs'] = {
    isAvailable: () =>
      this.wrapAsync(async () => ok({ available: await this.opfsRepository.isAvailable() })),
    listProjects: () =>
      this.wrapAsync(async () => {
        if (!(await this.opfsRepository.isAvailable())) {
          return fail('OPFS_UNAVAILABLE', 'OPFS storage is unavailable in this environment.');
        }
        const summaries = await this.opfsRepository.listProjects();
        const dtos: OpfsProjectSummaryDto[] = [];
        for (const summary of summaries) {
          if (summary.thumbnailUrl) {
            this.revokeObjectUrl(summary.thumbnailUrl);
          }
          dtos.push({
            id: summary.id,
            name: summary.name,
            maxSize: { ...summary.maxSize },
            updatedAt: summary.updatedAt
          });
        }
        return ok(dtos);
      }),
    saveProject: (input) =>
      this.wrapAsync(async () => {
        if (input !== undefined && (!isRecord(input) || hasForbiddenKeys(input))) {
          return fail('INVALID_ARGUMENT', 'saveProject input must be an object.');
        }
        if (!(await this.opfsRepository.isAvailable())) {
          return fail('OPFS_UNAVAILABLE', 'OPFS storage is unavailable in this environment.');
        }
        const snap = this.store.getSnapshot();
        const id = input?.id ?? snap.projectId ?? generateProjectId();
        if (typeof id !== 'string' || !SAFE_PROJECT_ID_RE.test(id)) {
          return fail('INVALID_ARGUMENT', `Invalid projectId: ${String(id)}`, { projectId: id });
        }
        const name =
          input?.name === undefined
            ? snap.projectName
            : typeof input.name === 'string' && input.name.trim().length > 0
              ? input.name.trim()
              : null;
        if (name === null) {
          return fail('INVALID_ARGUMENT', 'Project name must be a non-empty string.');
        }

        const thumbnailBlob = this.viewportAdapter
          ? await this.viewportAdapter.captureThumbnail(PROJECT_THUMBNAIL_SIZE)
          : null;
        const summary = await this.opfsRepository.saveProject(
          {
            id,
            name,
            maxSize: snap.maxSize,
            layers: snap.layers,
            assets: snap.assets,
            layerCubes: snap.layerCubes,
            thumbnailBlob
          },
          this.textureManager
        );
        if (summary.thumbnailUrl) {
          this.revokeObjectUrl(summary.thumbnailUrl);
        }
        this.store.markSaved(summary.id, summary.name, summary.updatedAt);
        return ok({
          id: summary.id,
          name: summary.name,
          maxSize: { ...summary.maxSize },
          updatedAt: summary.updatedAt
        });
      }),
    loadProject: (input) =>
      this.wrapAsync(async () => {
        if (!isRecord(input) || hasForbiddenKeys(input)) {
          return fail('INVALID_ARGUMENT', 'loadProject input must be an object.');
        }
        if (typeof input.projectId !== 'string' || !SAFE_PROJECT_ID_RE.test(input.projectId)) {
          return fail('INVALID_ARGUMENT', `Invalid projectId: ${String(input.projectId)}`, {
            projectId: input.projectId
          });
        }
        if (!(await this.opfsRepository.isAvailable())) {
          return fail('OPFS_UNAVAILABLE', 'OPFS storage is unavailable in this environment.');
        }
        try {
          const loaded = await this.opfsRepository.loadProject(input.projectId, this.textureManager);
          this.store.loadProject(loaded, { markDirty: false });
          this.gridController.resetForProjectSize(this.store.getSnapshot().maxSize);
          return ok(this.toProjectInfoDto());
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          const isNotFound =
            (err instanceof DOMException && err.name === 'NotFoundError') ||
            /not\s*found/i.test(message);
          return fail(
            isNotFound ? 'PROJECT_NOT_FOUND' : 'INTERNAL_ERROR',
            message,
            { projectId: input.projectId }
          );
        }
      }),
    deleteProject: (input) =>
      this.wrapAsync(async () => {
        if (!isRecord(input) || hasForbiddenKeys(input)) {
          return fail('INVALID_ARGUMENT', 'deleteProject input must be an object.');
        }
        if (typeof input.projectId !== 'string' || !SAFE_PROJECT_ID_RE.test(input.projectId)) {
          return fail('INVALID_ARGUMENT', `Invalid projectId: ${String(input.projectId)}`, {
            projectId: input.projectId
          });
        }
        if (!(await this.opfsRepository.isAvailable())) {
          return fail('OPFS_UNAVAILABLE', 'OPFS storage is unavailable in this environment.');
        }
        try {
          await this.opfsRepository.deleteProject(input.projectId);
          if (this.store.getSnapshot().projectId === input.projectId) {
            this.store.markDetachedFromStorage();
          }
          return ok({ deletedProjectId: input.projectId });
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          const isNotFound =
            (err instanceof DOMException && err.name === 'NotFoundError') ||
            /not\s*found/i.test(message);
          return fail(
            isNotFound ? 'PROJECT_NOT_FOUND' : 'INTERNAL_ERROR',
            message,
            { projectId: input.projectId }
          );
        }
      })
  };
}
