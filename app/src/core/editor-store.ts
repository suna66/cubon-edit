import { EN_DICTIONARY, type UIDictionary } from '../i18n/en.ts';
import type { TextureAssetManager } from '../model/texture-manager.ts';
import {
  areAssetKeysEqual,
  clampOpacity,
  cloneAssetKeys,
  createDefaultAssetKeys,
  DEFAULT_GRID_SIZE,
  DEFAULT_PROJECT_NAME,
  GRID_MAX_SIZE,
  GRID_MIN_SIZE,
  MAX_HISTORY_LENGTH,
  normalizeHexColor,
  sanitizeAssetKeys,
  type AssetId,
  type CommandDiff,
  type CoordKey,
  type CubeAsset,
  type CubeAssetKeys,
  type CubeDiff,
  type EditorCommand,
  type EditorSnapshot,
  type GridSize,
  type LoadedProjectInput,
  type ProjectData,
  type StoreChangeEvent,
  type ToolType
} from '../model/types.ts';
import {
  AddAssetCommand,
  BatchCubeChangeCommand,
  DeleteAssetCommand,
  UpdateAssetCommand,
  type AssetPatch
} from './commands.ts';

export type ProjectCreateResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly errors: Partial<Record<'x' | 'y' | 'z', string>> };

const DEFAULT_SWATCH_COLORS = ['#4f86f7', '#5ec269', '#f2b749', '#e56b6f', '#9b72cf', '#ffffff'];

interface StateTransition {
  readonly beforeStateId: number;
  readonly afterStateId: number;
}

export class EditorStore {
  private project: ProjectData;
  private selectedAssetId: AssetId | null = null;
  private activeTool: ToolType = 'brush';
  private undoStack: EditorCommand[] = [];
  private redoStack: EditorCommand[] = [];
  private undoStates: StateTransition[] = [];
  private redoStates: StateTransition[] = [];
  private stateCounter = 1;
  private currentStateId = 1;
  private savedStateId: number | null = 1;
  private nextAssetCounter = 1;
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

  private buildInitialProject(size: GridSize, name: string): ProjectData {
    this.nextAssetCounter = 1;
    const defaultId = `asset-${this.nextAssetCounter}`;
    const defaultAsset: CubeAsset = {
      id: defaultId,
      name: this.dict.assetPanel.defaultAssetName(this.nextAssetCounter),
      color: DEFAULT_SWATCH_COLORS[0] ?? '#4f86f7',
      opacity: 100,
      texture: null,
      keys: createDefaultAssetKeys()
    };
    this.nextAssetCounter += 1;

    const assets = new Map<AssetId, CubeAsset>([[defaultId, defaultAsset]]);
    this.selectedAssetId = defaultId;
    return {
      meta: {
        id: null,
        name: name.trim() || DEFAULT_PROJECT_NAME,
        updatedAt: null
      },
      maxSize: { ...size },
      assets,
      assetOrder: [defaultId],
      cubes: new Map()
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
        assets.push({ ...asset, keys: cloneAssetKeys(asset.keys) });
      }
    }
    return {
      projectId: this.project.meta.id,
      projectName: this.project.meta.name,
      isDirty: this.isDirty(),
      maxSize: this.project.maxSize,
      assets,
      cubes: this.project.cubes,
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

  getSelectedAsset(): CubeAsset | null {
    if (!this.selectedAssetId) {
      return null;
    }
    const asset = this.project.assets.get(this.selectedAssetId);
    return asset ? { ...asset, keys: cloneAssetKeys(asset.keys) } : null;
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

  createNewProject(size: GridSize, name: string = DEFAULT_PROJECT_NAME): ProjectCreateResult {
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
    this.project = this.buildInitialProject(size, name);
    this.currentStateId = ++this.stateCounter;
    this.savedStateId = this.currentStateId;
    this.emit({ type: 'project-reset', snapshot: this.refreshSnapshot() });
    return { ok: true };
  }

  loadProject(input: LoadedProjectInput, options?: { readonly markDirty?: boolean }): void {
    // Retain newly imported/loaded textures before releasing old ones so shared IDs cannot prematurely drop
    for (const asset of input.assets) {
      this.textureManager.retain(asset.texture);
    }

    this.clearHistory();
    this.releaseCurrentProjectTextures();

    const assets = new Map<AssetId, CubeAsset>();
    const assetOrder: AssetId[] = [];
    let maxAssetNumber = 0;

    for (const asset of input.assets) {
      const cloned: CubeAsset = {
        ...asset,
        keys: cloneAssetKeys(asset.keys)
      };
      assets.set(cloned.id, cloned);
      assetOrder.push(cloned.id);

      const match = /^asset-(\d+)$/.exec(cloned.id);
      if (match && match[1]) {
        maxAssetNumber = Math.max(maxAssetNumber, Number(match[1]));
      }
    }

    this.nextAssetCounter = Math.max(maxAssetNumber + 1, assetOrder.length + 1);
    this.selectedAssetId = assetOrder[0] ?? null;
    this.project = {
      meta: {
        id: input.meta.id,
        name: input.meta.name.trim() || DEFAULT_PROJECT_NAME,
        updatedAt: input.meta.updatedAt
      },
      maxSize: { ...input.maxSize },
      assets,
      assetOrder,
      cubes: new Map(input.cubes)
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
    this.nextAssetCounter = index + 1;
    const color = DEFAULT_SWATCH_COLORS[(index - 1) % DEFAULT_SWATCH_COLORS.length] ?? '#ffffff';
    const newAsset: CubeAsset = {
      id: `asset-${index}`,
      name: this.dict.assetPanel.defaultAssetName(index),
      color,
      opacity: 100,
      texture: null,
      keys: createDefaultAssetKeys()
    };
    const cmd = new AddAssetCommand(newAsset, this.selectedAssetId, this.textureManager);
    this.executeCommand(cmd);
    return newAsset.id;
  }

  /**
   * Applies visual property changes immediately without recording an undo entry yet
   * (used during continuous color/opacity dragging).
   */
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
      keys: sanitizeAssetKeys(after.keys, sanitizedBefore.keys)
    };
    if (
      sanitizedBefore.name === sanitizedAfter.name &&
      sanitizedBefore.color === sanitizedAfter.color &&
      sanitizedBefore.opacity === sanitizedAfter.opacity &&
      sanitizedBefore.texture?.id === sanitizedAfter.texture?.id &&
      areAssetKeysEqual(sanitizedBefore.keys, sanitizedAfter.keys)
    ) {
      return;
    }
    const cmd = new UpdateAssetCommand(assetId, sanitizedBefore, sanitizedAfter, this.textureManager);
    this.executeCommand(cmd);
  }

  updateAsset(
    assetId: AssetId,
    patch: Partial<Omit<AssetPatch, 'keys'> & { readonly keys?: Partial<CubeAssetKeys> }>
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
      keys: cloneAssetKeys(existing.keys)
    };
    const after: AssetPatch = {
      name: patch.name !== undefined ? patch.name : before.name,
      color: patch.color !== undefined ? patch.color : before.color,
      opacity: patch.opacity !== undefined ? patch.opacity : before.opacity,
      texture: patch.texture !== undefined ? patch.texture : before.texture,
      keys: patch.keys !== undefined ? sanitizeAssetKeys(patch.keys, before.keys) : before.keys
    };
    this.commitAssetUpdate(assetId, before, after);
  }

  countCubesUsingAsset(assetId: AssetId): number {
    let count = 0;
    for (const placedAssetId of this.project.cubes.values()) {
      if (placedAssetId === assetId) {
        count += 1;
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
    const removedKeys: CoordKey[] = [];
    for (const [key, placedId] of this.project.cubes.entries()) {
      if (placedId === assetId) {
        removedKeys.push(key);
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
      removedKeys,
      this.selectedAssetId,
      nextSelected,
      this.textureManager
    );
    this.executeCommand(cmd);
  }

  /**
   * Mutates cubes immediately during an interactive drag stroke without creating
   * an undo entry yet; emits incremental diff events for smooth rendering.
   */
  applyTransientCubes(diffs: readonly CubeDiff[]): void {
    if (diffs.length === 0) {
      return;
    }
    for (const diff of diffs) {
      if (diff.nextAssetId === null) {
        this.project.cubes.delete(diff.key);
      } else {
        this.project.cubes.set(diff.key, diff.nextAssetId);
      }
    }
    this.emit({ type: 'cubes-diff', diffs, snapshot: this.refreshSnapshot() });
  }

  /**
   * Records a stroke whose cube mutations were already applied transiently.
   */
  recordCompletedStroke(label: string, diffs: readonly CubeDiff[]): void {
    if (diffs.length === 0) {
      return;
    }
    const cmd = new BatchCubeChangeCommand(label, diffs);
    this.pushUndo(cmd);
    this.emit({ type: 'selection-changed', snapshot: this.refreshSnapshot() });
  }

  executeCommand(cmd: EditorCommand): void {
    const diff = cmd.execute(this.project);
    this.pushUndo(cmd);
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
    const snapshot = this.refreshSnapshot();
    if (diff.assetsChanged) {
      this.emit({
        type: 'assets-updated',
        removedAssetIds: diff.removedAssetIds,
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
