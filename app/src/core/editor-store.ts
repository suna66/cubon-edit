import { EN_DICTIONARY, type UIDictionary } from '../i18n/en.ts';
import type { TextureAssetManager } from '../model/texture-manager.ts';
import {
  areAssetKeysEqual,
  areAssetRotationsEqual,
  clampOpacity,
  cloneAssetRotation,
  cloneCubeAsset,
  createDefaultAssetKeys,
  createDefaultAssetRotation,
  DEFAULT_ASSET_SHAPE,
  DEFAULT_GRID_SIZE,
  DEFAULT_LAYER_ID,
  DEFAULT_LAYER_NAME,
  DEFAULT_PROJECT_NAME,
  GRID_MAX_SIZE,
  GRID_MIN_SIZE,
  MAX_HISTORY_LENGTH,
  normalizeHexColor,
  sanitizeAssetKeys,
  type AssetId,
  type AssetRotation,
  type AssetShape,
  type CommandDiff,
  type CoordKey,
  type CubeAsset,
  type CubeAssetKeys,
  type CubeDiff,
  type CubeLayer,
  type EditorCommand,
  type EditorSnapshot,
  type GridSize,
  type LayerId,
  type LoadedProjectInput,
  type ProjectData,
  type StoreChangeEvent,
  type ToolType
} from '../model/types.ts';
import {
  AddAssetCommand,
  AddLayerCommand,
  BatchCubeChangeCommand,
  CompositeCommand,
  DeleteAssetCommand,
  DeleteLayerCommand,
  DuplicateAssetCommand,
  RenameLayerCommand,
  ReorderLayerCommand,
  ToggleLayerVisibilityCommand,
  UpdateAssetCommand,
  type AssetPatch,
  type RemovedCubeRef
} from './commands.ts';

interface ActiveTransaction {
  readonly label: string;
  readonly commands: EditorCommand[];
  readonly startStateId: number;
  readonly startSelectedAssetId: AssetId | null;
  readonly startActiveLayerId: LayerId;
  readonly startDimInactiveLayers: boolean;
}

export type ProjectCreateResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly errors: Partial<Record<'x' | 'y' | 'z', string>> };

interface StateTransition {
  readonly beforeStateId: number;
  readonly afterStateId: number;
}

const DEFAULT_SWATCH_COLORS = ['#4f86f7', '#5ec269', '#f2b749', '#e56b6f', '#9b72cf', '#ffffff'];
const EMPTY_CUBE_MAP: ReadonlyMap<CoordKey, AssetId> = new Map();

export class EditorStore {
  private project: ProjectData;
  private selectedAssetId: AssetId | null = null;
  private activeLayerId: LayerId = DEFAULT_LAYER_ID;
  private dimInactiveLayers = true;
  private activeTool: ToolType = 'brush';
  private undoStack: EditorCommand[] = [];
  private redoStack: EditorCommand[] = [];
  private undoStates: StateTransition[] = [];
  private redoStates: StateTransition[] = [];
  private transaction: ActiveTransaction | null = null;
  private stateCounter = 1;
  private currentStateId = 1;
  private savedStateId: number | null = 1;
  private nextAssetCounter = 1;
  private nextLayerCounter = 2;
  private readonly listeners = new Set<(event: StoreChangeEvent) => void>();
  private readonly textureManager: TextureAssetManager;
  private readonly dict: UIDictionary;
  private cachedSnapshot: EditorSnapshot;

  constructor(
    textureManager: TextureAssetManager,
    dict: UIDictionary = EN_DICTIONARY,
    initialSize: GridSize = DEFAULT_GRID_SIZE
  ) {
    this.textureManager = textureManager;
    this.dict = dict;
    this.project = this.buildInitialProject(initialSize, DEFAULT_PROJECT_NAME);
    this.cachedSnapshot = this.buildSnapshot();
  }

  private buildInitialProject(
    size: GridSize,
    name: string,
    options?: {
      readonly includeDefaultAsset?: boolean;
      readonly dimInactiveLayers?: boolean;
    }
  ): ProjectData {
    this.nextAssetCounter = 1;
    this.nextLayerCounter = 2;
    const includeDefaultAsset = options?.includeDefaultAsset ?? true;
    const dimInactiveLayers = options?.dimInactiveLayers ?? true;

    const assets = new Map<AssetId, CubeAsset>();
    const assetOrder: AssetId[] = [];
    let selectedAssetId: AssetId | null = null;

    if (includeDefaultAsset) {
      const defaultId = `asset-${this.nextAssetCounter}`;
      const defaultAsset: CubeAsset = {
        id: defaultId,
        name: this.dict.assetPanel.defaultAssetName(this.nextAssetCounter),
        color: DEFAULT_SWATCH_COLORS[0] ?? '#4f86f7',
        opacity: 100,
        texture: null,
        keys: createDefaultAssetKeys(),
        shape: DEFAULT_ASSET_SHAPE,
        rotation: createDefaultAssetRotation()
      };
      this.nextAssetCounter += 1;
      assets.set(defaultId, defaultAsset);
      assetOrder.push(defaultId);
      selectedAssetId = defaultId;
    }

    const defaultLayer: CubeLayer = {
      id: DEFAULT_LAYER_ID,
      name: DEFAULT_LAYER_NAME,
      visible: true
    };

    const layers = new Map<LayerId, CubeLayer>([[defaultLayer.id, defaultLayer]]);
    const layerCubes = new Map<LayerId, Map<CoordKey, AssetId>>([[defaultLayer.id, new Map()]]);

    this.selectedAssetId = selectedAssetId;
    this.activeLayerId = defaultLayer.id;
    this.dimInactiveLayers = dimInactiveLayers;

    return {
      meta: {
        id: null,
        name: name.trim() || DEFAULT_PROJECT_NAME,
        updatedAt: null
      },
      maxSize: { ...size },
      assets,
      assetOrder,
      layers,
      layerOrder: [defaultLayer.id],
      layerCubes
    };
  }

  getSnapshot(): EditorSnapshot {
    return this.cachedSnapshot;
  }

  private buildSnapshot(): EditorSnapshot {
    const assets: CubeAsset[] = [];
    for (const id of this.project.assetOrder) {
      const asset = this.project.assets.get(id);
      if (asset) {
        assets.push(cloneCubeAsset(asset));
      }
    }
    const layers: CubeLayer[] = [];
    for (const id of this.project.layerOrder) {
      const layer = this.project.layers.get(id);
      if (layer) {
        layers.push({ ...layer });
      }
    }
    const activeCubes = this.project.layerCubes.get(this.activeLayerId) ?? EMPTY_CUBE_MAP;
    return {
      projectId: this.project.meta.id,
      projectName: this.project.meta.name,
      isDirty: this.isDirty(),
      maxSize: this.project.maxSize,
      layers,
      activeLayerId: this.activeLayerId,
      dimInactiveLayers: this.dimInactiveLayers,
      layerCubes: this.project.layerCubes,
      assets,
      cubes: activeCubes,
      selectedAssetId: this.selectedAssetId,
      activeTool: this.activeTool,
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0
    };
  }

  private refreshSnapshot(): EditorSnapshot {
    this.cachedSnapshot = this.buildSnapshot();
    return this.cachedSnapshot;
  }

  getProjectData(): Readonly<ProjectData> {
    return this.project;
  }

  getActiveLayer(): CubeLayer | null {
    const layer = this.project.layers.get(this.activeLayerId);
    return layer ? { ...layer } : null;
  }

  getActiveLayerCubes(): ReadonlyMap<CoordKey, AssetId> {
    return this.project.layerCubes.get(this.activeLayerId) ?? EMPTY_CUBE_MAP;
  }

  getSelectedAsset(): CubeAsset | null {
    if (!this.selectedAssetId) {
      return null;
    }
    const asset = this.project.assets.get(this.selectedAssetId);
    return asset ? cloneCubeAsset(asset) : null;
  }

  subscribe(listener: (event: StoreChangeEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(event: StoreChangeEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  isDirty(): boolean {
    return this.currentStateId !== this.savedStateId;
  }

  hasEdits(): boolean {
    return this.isDirty();
  }

  createNewProject(
    size: GridSize,
    name: string = DEFAULT_PROJECT_NAME,
    options?: {
      readonly includeDefaultAsset?: boolean;
      readonly dimInactiveLayers?: boolean;
    }
  ): ProjectCreateResult {
    const errors: Partial<Record<'x' | 'y' | 'z', string>> = {};
    for (const axis of ['x', 'y', 'z'] as const) {
      const val = size[axis];
      if (!Number.isInteger(val) || val < GRID_MIN_SIZE || val > GRID_MAX_SIZE) {
        errors[axis] = this.dict.newProjectDialog.invalidSizeError;
      }
    }
    if (Object.keys(errors).length > 0) {
      return { ok: false, errors };
    }

    this.clearHistory();
    this.releaseCurrentProjectTextures();
    this.project = this.buildInitialProject(size, name, options);
    this.currentStateId = ++this.stateCounter;
    this.savedStateId = this.currentStateId;
    this.emit({ type: 'project-reset', snapshot: this.refreshSnapshot() });
    return { ok: true };
  }

  loadProject(input: LoadedProjectInput, options?: { readonly markDirty?: boolean }): void {
    for (const asset of input.assets) {
      this.textureManager.retain(asset.texture);
    }

    this.clearHistory();
    this.releaseCurrentProjectTextures();

    const assets = new Map<AssetId, CubeAsset>();
    const assetOrder: AssetId[] = [];
    let maxAssetNumber = 0;

    for (const asset of input.assets) {
      const cloned: CubeAsset = cloneCubeAsset(asset);
      assets.set(cloned.id, cloned);
      assetOrder.push(cloned.id);

      const match = /^asset-(\d+)$/.exec(cloned.id);
      if (match && match[1]) {
        maxAssetNumber = Math.max(maxAssetNumber, Number(match[1]));
      }
    }

    const layers = new Map<LayerId, CubeLayer>();
    const layerOrder: LayerId[] = [];
    const layerCubes = new Map<LayerId, Map<CoordKey, AssetId>>();
    let maxLayerNumber = 0;

    const inputLayers =
      input.layers.length > 0
        ? input.layers
        : [{ id: DEFAULT_LAYER_ID, name: DEFAULT_LAYER_NAME, visible: true }];

    for (const layer of inputLayers) {
      layers.set(layer.id, { ...layer });
      layerOrder.push(layer.id);
      const sourceMap = input.layerCubes.get(layer.id);
      layerCubes.set(layer.id, sourceMap ? new Map(sourceMap) : new Map());

      const match = /^layer-(\d+)$/.exec(layer.id);
      if (match && match[1]) {
        maxLayerNumber = Math.max(maxLayerNumber, Number(match[1]));
      }
    }

    this.nextAssetCounter = Math.max(maxAssetNumber + 1, assetOrder.length + 1);
    this.nextLayerCounter = Math.max(maxLayerNumber + 1, layerOrder.length + 1);
    this.selectedAssetId = assetOrder[0] ?? null;
    this.activeLayerId = layerOrder[0] ?? DEFAULT_LAYER_ID;
    this.dimInactiveLayers = true;

    this.project = {
      meta: {
        id: input.meta.id,
        name: input.meta.name.trim() || DEFAULT_PROJECT_NAME,
        updatedAt: input.meta.updatedAt
      },
      maxSize: { ...input.maxSize },
      assets,
      assetOrder,
      layers,
      layerOrder,
      layerCubes
    };
    this.currentStateId = ++this.stateCounter;
    this.savedStateId = options?.markDirty ? null : this.currentStateId;
    this.emit({ type: 'project-reset', snapshot: this.refreshSnapshot() });
  }

  markSaved(projectId: string, projectName: string, updatedAt: string): void {
    this.project = {
      ...this.project,
      meta: {
        id: projectId,
        name: projectName.trim() || DEFAULT_PROJECT_NAME,
        updatedAt
      }
    };
    this.savedStateId = this.currentStateId;
    this.emit({ type: 'selection-changed', snapshot: this.refreshSnapshot() });
  }

  markDetachedFromStorage(): void {
    this.project = {
      ...this.project,
      meta: {
        id: null,
        name: this.project.meta.name,
        updatedAt: null
      }
    };
    this.savedStateId = null;
    this.emit({ type: 'selection-changed', snapshot: this.refreshSnapshot() });
  }

  setActiveTool(tool: ToolType): void {
    if (this.activeTool === tool) {
      return;
    }
    this.activeTool = tool;
    this.emit({ type: 'tool-changed', snapshot: this.refreshSnapshot() });
  }

  setDimInactiveLayers(dim: boolean): void {
    if (this.dimInactiveLayers === dim) {
      return;
    }
    this.dimInactiveLayers = dim;
    this.emit({
      type: 'layers-updated',
      removedLayerIds: [],
      rebuildCubes: false,
      snapshot: this.refreshSnapshot()
    });
  }

  addLayer(): LayerId {
    return this.addLayerWithOptions();
  }

  addLayerWithOptions(options?: {
    readonly name?: string;
    readonly visible?: boolean;
    readonly select?: boolean;
  }): LayerId {
    let index = this.nextLayerCounter;
    while (this.project.layers.has(`layer-${index}`)) {
      index += 1;
    }
    this.nextLayerCounter = index + 1;
    const layer: CubeLayer = {
      id: `layer-${index}`,
      name: options?.name?.trim() || this.dict.layersPanel.defaultLayerName(index),
      visible: options?.visible ?? true
    };
    this.executeCommand(new AddLayerCommand(layer, this.activeLayerId, options?.select ?? true));
    return layer.id;
  }

  selectLayer(layerId: LayerId): void {
    if (!this.project.layers.has(layerId) || this.activeLayerId === layerId) {
      return;
    }
    this.activeLayerId = layerId;
    this.emit({
      type: 'layers-updated',
      removedLayerIds: [],
      rebuildCubes: false,
      snapshot: this.refreshSnapshot()
    });
  }

  renameLayer(layerId: LayerId, name: string): void {
    const layer = this.project.layers.get(layerId);
    if (!layer) {
      return;
    }
    const trimmed = name.trim();
    if (!trimmed || trimmed === layer.name) {
      return;
    }
    this.executeCommand(new RenameLayerCommand(layerId, layer.name, trimmed));
  }

  toggleLayerVisibility(layerId: LayerId): void {
    const layer = this.project.layers.get(layerId);
    if (!layer) {
      return;
    }
    this.executeCommand(new ToggleLayerVisibilityCommand(layerId, layer.visible, !layer.visible));
  }

  moveLayer(layerId: LayerId, direction: 'up' | 'down'): void {
    const fromIndex = this.project.layerOrder.indexOf(layerId);
    if (fromIndex < 0) {
      return;
    }
    const toIndex = direction === 'up' ? fromIndex - 1 : fromIndex + 1;
    this.moveLayerToIndex(layerId, toIndex);
  }

  moveLayerToIndex(layerId: LayerId, toIndex: number): void {
    const fromIndex = this.project.layerOrder.indexOf(layerId);
    if (fromIndex < 0 || toIndex < 0 || toIndex >= this.project.layerOrder.length) {
      return;
    }
    if (fromIndex === toIndex) {
      return;
    }
    this.executeCommand(new ReorderLayerCommand(layerId, fromIndex, toIndex));
  }

  countCubesInLayer(layerId: LayerId): number {
    return this.project.layerCubes.get(layerId)?.size ?? 0;
  }

  deleteLayer(layerId: LayerId): boolean {
    if (this.project.layerOrder.length <= 1) {
      return false;
    }
    const layer = this.project.layers.get(layerId);
    if (!layer) {
      return false;
    }
    const orderIndex = this.project.layerOrder.indexOf(layerId);
    const cubesMap = this.project.layerCubes.get(layerId) ?? EMPTY_CUBE_MAP;

    let nextActive = this.activeLayerId;
    if (this.activeLayerId === layerId) {
      const remaining = this.project.layerOrder.filter((id) => id !== layerId);
      const nextIdx = Math.min(orderIndex, remaining.length - 1);
      nextActive = remaining[nextIdx] ?? remaining[0]!;
    }
    this.executeCommand(
      new DeleteLayerCommand(layer, orderIndex, cubesMap, this.activeLayerId, nextActive)
    );
    return true;
  }

  selectAsset(assetId: AssetId | null): void {
    if (assetId !== null && !this.project.assets.has(assetId)) {
      return;
    }
    if (this.selectedAssetId === assetId) {
      return;
    }
    this.selectedAssetId = assetId;
    this.emit({ type: 'selection-changed', snapshot: this.refreshSnapshot() });
  }

  addAsset(): AssetId {
    let index = this.nextAssetCounter;
    while (this.project.assets.has(`asset-${index}`)) {
      index += 1;
    }
    const color = DEFAULT_SWATCH_COLORS[(index - 1) % DEFAULT_SWATCH_COLORS.length] ?? '#ffffff';
    return this.addAssetWithOptions({
      name: this.dict.assetPanel.defaultAssetName(index),
      color,
      opacity: 100,
      shape: DEFAULT_ASSET_SHAPE,
      rotation: createDefaultAssetRotation(),
      select: true
    });
  }

  addAssetWithOptions(options: {
    readonly name: string;
    readonly color?: string;
    readonly opacity?: number;
    readonly shape?: AssetShape;
    readonly rotation?: Partial<AssetRotation>;
    readonly keys?: Partial<CubeAssetKeys>;
    readonly select?: boolean;
  }): AssetId {
    let index = this.nextAssetCounter;
    while (this.project.assets.has(`asset-${index}`)) {
      index += 1;
    }
    this.nextAssetCounter = index + 1;
    const defaultColor =
      DEFAULT_SWATCH_COLORS[(index - 1) % DEFAULT_SWATCH_COLORS.length] ?? '#ffffff';
    const color =
      options.color !== undefined
        ? (normalizeHexColor(options.color) ?? defaultColor)
        : defaultColor;
    const defaultRotation = createDefaultAssetRotation();
    const newAsset: CubeAsset = {
      id: `asset-${index}`,
      name: options.name.trim() || this.dict.assetPanel.defaultAssetName(index),
      color,
      opacity: options.opacity !== undefined ? clampOpacity(options.opacity) : 100,
      texture: null,
      keys: options.keys ? sanitizeAssetKeys(options.keys) : createDefaultAssetKeys(),
      shape: options.shape ?? DEFAULT_ASSET_SHAPE,
      rotation: options.rotation
        ? {
            x: options.rotation.x ?? defaultRotation.x,
            y: options.rotation.y ?? defaultRotation.y,
            z: options.rotation.z ?? defaultRotation.z
          }
        : defaultRotation
    };
    const cmd = new AddAssetCommand(
      newAsset,
      this.selectedAssetId,
      this.textureManager,
      options.select ?? true
    );
    this.executeCommand(cmd);
    return newAsset.id;
  }

  private generateCopyName(sourceName: string): string {
    const existingNames = new Set<string>();
    for (const asset of this.project.assets.values()) {
      existingNames.add(asset.name);
    }
    const baseName = `${sourceName} Copy`;
    if (!existingNames.has(baseName)) {
      return baseName;
    }
    let suffix = 2;
    while (existingNames.has(`${baseName} ${suffix}`)) {
      suffix += 1;
    }
    return `${baseName} ${suffix}`;
  }

  duplicateAsset(
    assetId: AssetId,
    patch?: Partial<
      Omit<AssetPatch, 'texture' | 'keys' | 'rotation'> & {
        readonly keys?: Partial<CubeAssetKeys>;
        readonly rotation?: Partial<AssetRotation>;
        readonly select?: boolean;
      }
    >
  ): AssetId | null {
    const source = this.project.assets.get(assetId);
    if (!source) {
      return null;
    }
    let index = this.nextAssetCounter;
    while (this.project.assets.has(`asset-${index}`)) {
      index += 1;
    }
    this.nextAssetCounter = index + 1;

    const cloned = cloneCubeAsset(source);
    const normalizedColor =
      patch?.color !== undefined ? (normalizeHexColor(patch.color) ?? cloned.color) : cloned.color;
    const duplicated: CubeAsset = {
      ...cloned,
      id: `asset-${index}`,
      name:
        patch?.name !== undefined && patch.name.trim().length > 0
          ? patch.name.trim()
          : this.generateCopyName(source.name),
      color: normalizedColor,
      opacity: patch?.opacity !== undefined ? clampOpacity(patch.opacity) : cloned.opacity,
      shape: patch?.shape ?? cloned.shape,
      rotation: patch?.rotation
        ? {
            x: patch.rotation.x ?? cloned.rotation.x,
            y: patch.rotation.y ?? cloned.rotation.y,
            z: patch.rotation.z ?? cloned.rotation.z
          }
        : cloned.rotation,
      keys: patch?.keys !== undefined ? sanitizeAssetKeys(patch.keys, cloned.keys) : cloned.keys
    };
    const sourceIdx = this.project.assetOrder.indexOf(assetId);
    const insertIndex = sourceIdx >= 0 ? sourceIdx + 1 : this.project.assetOrder.length;
    const cmd = new DuplicateAssetCommand(
      duplicated,
      insertIndex,
      this.selectedAssetId,
      this.textureManager,
      patch?.select ?? true
    );
    this.executeCommand(cmd);
    return duplicated.id;
  }

  previewAssetMaterial(assetId: AssetId, patch: Partial<AssetPatch>): void {
    const asset = this.project.assets.get(assetId);
    if (!asset) {
      return;
    }
    if (patch.name !== undefined) {
      asset.name = patch.name;
    }
    if (patch.color !== undefined) {
      const normalized = normalizeHexColor(patch.color);
      if (normalized) {
        asset.color = normalized;
      }
    }
    if (patch.opacity !== undefined) {
      asset.opacity = clampOpacity(patch.opacity);
    }
    if (patch.texture !== undefined && asset.texture?.id !== patch.texture?.id) {
      this.textureManager.retain(patch.texture);
      this.textureManager.release(asset.texture);
      asset.texture = patch.texture;
    }
    this.emit({ type: 'asset-material', assetId, snapshot: this.refreshSnapshot() });
  }

  commitAssetUpdate(assetId: AssetId, before: AssetPatch, after: AssetPatch): void {
    const current = this.project.assets.get(assetId);
    if (!current) {
      return;
    }
    const normalizedColor = normalizeHexColor(after.color) ?? before.color;
    const sanitizedBefore: AssetPatch = {
      ...before,
      keys: sanitizeAssetKeys(before.keys)
    };
    const sanitizedAfter: AssetPatch = {
      name: after.name.trim() || before.name,
      color: normalizedColor,
      opacity: clampOpacity(after.opacity),
      texture: after.texture,
      keys: sanitizeAssetKeys(after.keys, sanitizedBefore.keys),
      shape: after.shape,
      rotation: cloneAssetRotation(after.rotation)
    };
    if (
      sanitizedBefore.name === sanitizedAfter.name &&
      sanitizedBefore.color === sanitizedAfter.color &&
      sanitizedBefore.opacity === sanitizedAfter.opacity &&
      sanitizedBefore.texture?.id === sanitizedAfter.texture?.id &&
      sanitizedBefore.shape === sanitizedAfter.shape &&
      areAssetRotationsEqual(sanitizedBefore.rotation, sanitizedAfter.rotation) &&
      areAssetKeysEqual(sanitizedBefore.keys, sanitizedAfter.keys)
    ) {
      return;
    }
    const cmd = new UpdateAssetCommand(assetId, sanitizedBefore, sanitizedAfter, this.textureManager);
    this.executeCommand(cmd);
  }

  updateAsset(
    assetId: AssetId,
    patch: Partial<
      Omit<AssetPatch, 'keys' | 'rotation'> & {
        readonly keys?: Partial<CubeAssetKeys>;
        readonly rotation?: Partial<AssetRotation>;
      }
    >
  ): void {
    const existing = this.project.assets.get(assetId);
    if (!existing) {
      return;
    }
    const before: AssetPatch = {
      name: existing.name,
      color: existing.color,
      opacity: existing.opacity,
      texture: existing.texture,
      keys: { ...existing.keys },
      shape: existing.shape,
      rotation: cloneAssetRotation(existing.rotation)
    };
    const after: AssetPatch = {
      name: patch.name !== undefined ? patch.name : before.name,
      color: patch.color !== undefined ? patch.color : before.color,
      opacity: patch.opacity !== undefined ? patch.opacity : before.opacity,
      texture: patch.texture !== undefined ? patch.texture : before.texture,
      keys: patch.keys !== undefined ? sanitizeAssetKeys(patch.keys, before.keys) : before.keys,
      shape: patch.shape !== undefined ? patch.shape : before.shape,
      rotation:
        patch.rotation !== undefined
          ? {
              x: patch.rotation.x ?? before.rotation.x,
              y: patch.rotation.y ?? before.rotation.y,
              z: patch.rotation.z ?? before.rotation.z
            }
          : before.rotation
    };
    this.commitAssetUpdate(assetId, before, after);
  }

  countCubesUsingAsset(assetId: AssetId): number {
    let count = 0;
    for (const cubes of this.project.layerCubes.values()) {
      for (const placedAssetId of cubes.values()) {
        if (placedAssetId === assetId) {
          count += 1;
        }
      }
    }
    return count;
  }

  deleteAsset(assetId: AssetId): void {
    const asset = this.project.assets.get(assetId);
    if (!asset) {
      return;
    }
    const orderIndex = this.project.assetOrder.indexOf(assetId);
    const removedEntries: RemovedCubeRef[] = [];
    for (const [layerId, cubes] of this.project.layerCubes.entries()) {
      for (const [key, placedId] of cubes.entries()) {
        if (placedId === assetId) {
          removedEntries.push({ layerId, key });
        }
      }
    }
    let nextSelected = this.selectedAssetId;
    if (this.selectedAssetId === assetId) {
      const remaining = this.project.assetOrder.filter((id) => id !== assetId);
      if (remaining.length === 0) {
        nextSelected = null;
      } else {
        const nextIdx = Math.min(orderIndex, remaining.length - 1);
        nextSelected = remaining[nextIdx] ?? null;
      }
    }
    const cmd = new DeleteAssetCommand(
      asset,
      orderIndex,
      removedEntries,
      this.selectedAssetId,
      nextSelected,
      this.textureManager
    );
    this.executeCommand(cmd);
  }

  applyTransientCubes(diffs: readonly CubeDiff[]): void {
    if (diffs.length === 0) {
      return;
    }
    for (const diff of diffs) {
      let map = this.project.layerCubes.get(diff.layerId);
      if (!map) {
        map = new Map();
        this.project.layerCubes.set(diff.layerId, map);
      }
      if (diff.nextAssetId === null) {
        map.delete(diff.key);
      } else {
        map.set(diff.key, diff.nextAssetId);
      }
    }
    this.emit({ type: 'cubes-diff', diffs, snapshot: this.refreshSnapshot() });
  }

  recordCompletedStroke(label: string, diffs: readonly CubeDiff[]): void {
    if (diffs.length === 0) {
      return;
    }
    const cmd = new BatchCubeChangeCommand(label, diffs);
    this.pushUndo(cmd);
    this.emit({ type: 'selection-changed', snapshot: this.refreshSnapshot() });
  }

  applyBatchCubeChanges(label: string, diffs: readonly CubeDiff[]): void {
    if (diffs.length === 0) {
      return;
    }
    const cmd = new BatchCubeChangeCommand(label, diffs);
    this.executeCommand(cmd);
  }

  isInTransaction(): boolean {
    return this.transaction !== null;
  }

  beginTransaction(label: string = 'Batch Edit'): void {
    if (this.transaction !== null) {
      throw new Error('Nested transactions are not supported.');
    }
    this.transaction = {
      label,
      commands: [],
      startStateId: this.currentStateId,
      startSelectedAssetId: this.selectedAssetId,
      startActiveLayerId: this.activeLayerId,
      startDimInactiveLayers: this.dimInactiveLayers
    };
  }

  commitTransaction(): void {
    const tx = this.transaction;
    if (!tx) {
      return;
    }
    this.transaction = null;
    if (tx.commands.length === 0) {
      this.currentStateId = tx.startStateId;
      return;
    }
    const composite = new CompositeCommand(tx.label, tx.commands);
    this.clearRedoStack();
    const nextStateId = ++this.stateCounter;
    this.undoStack.push(composite);
    this.undoStates.push({ beforeStateId: tx.startStateId, afterStateId: nextStateId });
    this.currentStateId = nextStateId;
    while (this.undoStack.length > MAX_HISTORY_LENGTH) {
      const oldest = this.undoStack.shift();
      this.undoStates.shift();
      oldest?.dispose?.();
    }
    this.emit({ type: 'selection-changed', snapshot: this.refreshSnapshot() });
  }

  rollbackTransaction(): void {
    const tx = this.transaction;
    if (!tx) {
      return;
    }
    this.transaction = null;
    for (let i = tx.commands.length - 1; i >= 0; i -= 1) {
      const cmd = tx.commands[i]!;
      cmd.undo(this.project);
      cmd.dispose?.();
    }
    this.currentStateId = tx.startStateId;
    this.selectedAssetId = tx.startSelectedAssetId;
    this.activeLayerId = tx.startActiveLayerId;
    this.dimInactiveLayers = tx.startDimInactiveLayers;
    this.emit({ type: 'project-reset', snapshot: this.refreshSnapshot() });
  }

  executeCommand(cmd: EditorCommand): void {
    const diff = cmd.execute(this.project);
    if (this.transaction !== null) {
      this.transaction.commands.push(cmd);
      this.currentStateId = ++this.stateCounter;
    } else {
      this.pushUndo(cmd);
    }
    this.emitCommandDiff(diff);
  }

  undo(): boolean {
    const cmd = this.undoStack.pop();
    const state = this.undoStates.pop();
    if (!cmd || !state) {
      return false;
    }
    const diff = cmd.undo(this.project);
    this.redoStack.push(cmd);
    this.redoStates.push(state);
    this.currentStateId = state.beforeStateId;
    this.emitCommandDiff(diff);
    return true;
  }

  redo(): boolean {
    const cmd = this.redoStack.pop();
    const state = this.redoStates.pop();
    if (!cmd || !state) {
      return false;
    }
    const diff = cmd.execute(this.project);
    this.undoStack.push(cmd);
    this.undoStates.push(state);
    this.currentStateId = state.afterStateId;
    this.emitCommandDiff(diff);
    return true;
  }

  private pushUndo(cmd: EditorCommand): void {
    this.clearRedoStack();
    const nextStateId = ++this.stateCounter;
    this.undoStack.push(cmd);
    this.undoStates.push({ beforeStateId: this.currentStateId, afterStateId: nextStateId });
    this.currentStateId = nextStateId;
    while (this.undoStack.length > MAX_HISTORY_LENGTH) {
      const oldest = this.undoStack.shift();
      this.undoStates.shift();
      oldest?.dispose?.();
    }
  }

  private emitCommandDiff(diff: CommandDiff): void {
    if (diff.selectedAssetId !== undefined) {
      this.selectedAssetId = diff.selectedAssetId;
    }
    if (diff.activeLayerId !== undefined && this.project.layers.has(diff.activeLayerId)) {
      this.activeLayerId = diff.activeLayerId;
    }
    const snapshot = this.refreshSnapshot();
    if (diff.layersChanged) {
      this.emit({
        type: 'layers-updated',
        removedLayerIds: diff.removedLayerIds ?? [],
        rebuildCubes: diff.cubeDiffs.length > 0,
        snapshot
      });
    } else if (diff.assetsChanged) {
      this.emit({
        type: 'assets-updated',
        removedAssetIds: diff.removedAssetIds,
        geometryChangedAssetIds: diff.geometryChangedAssetIds,
        rebuildCubes: diff.cubeDiffs.length > 0,
        snapshot
      });
    } else if (diff.cubeDiffs.length > 0) {
      this.emit({
        type: 'cubes-diff',
        diffs: diff.cubeDiffs,
        snapshot
      });
    } else {
      this.emit({ type: 'selection-changed', snapshot });
    }
  }

  private clearRedoStack(): void {
    for (const cmd of this.redoStack) {
      cmd.dispose?.();
    }
    this.redoStack = [];
    this.redoStates = [];
  }

  private clearHistory(): void {
    if (this.transaction) {
      for (const cmd of this.transaction.commands) {
        cmd.dispose?.();
      }
      this.transaction = null;
    }
    for (const cmd of this.undoStack) {
      cmd.dispose?.();
    }
    this.undoStack = [];
    this.undoStates = [];
    this.clearRedoStack();
  }

  private releaseCurrentProjectTextures(): void {
    for (const asset of this.project.assets.values()) {
      this.textureManager.release(asset.texture);
    }
  }
}
