import type { TextureAssetManager } from '../model/texture-manager.ts';
import {
  areAssetRotationsEqual,
  cloneAssetKeys,
  cloneAssetRotation,
  cloneCubeAsset,
  parseCoordKey,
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
  type LayerId,
  type ProjectData,
  type TextureRef
} from '../model/types.ts';

export interface AssetPatch {
  readonly name: string;
  readonly color: string;
  readonly opacity: number;
  readonly texture: TextureRef | null;
  readonly keys: CubeAssetKeys;
  readonly shape: AssetShape;
  readonly rotation: AssetRotation;
}

export class BatchCubeChangeCommand implements EditorCommand {
  readonly label: string;
  private readonly changes: readonly CubeDiff[];

  constructor(label: string, changes: readonly CubeDiff[]) {
    this.label = label;
    this.changes = changes;
  }

  execute(project: ProjectData): CommandDiff {
    for (const diff of this.changes) {
      let map = project.layerCubes.get(diff.layerId);
      if (!map) {
        map = new Map();
        project.layerCubes.set(diff.layerId, map);
      }
      if (diff.nextAssetId === null) {
        map.delete(diff.key);
      } else {
        map.set(diff.key, diff.nextAssetId);
      }
    }
    return {
      cubeDiffs: this.changes,
      assetsChanged: false,
      materialChangedAssetIds: [],
      removedAssetIds: []
    };
  }

  undo(project: ProjectData): CommandDiff {
    const reversed: CubeDiff[] = [];
    for (let i = this.changes.length - 1; i >= 0; i -= 1) {
      const diff = this.changes[i]!;
      let map = project.layerCubes.get(diff.layerId);
      if (!map) {
        map = new Map();
        project.layerCubes.set(diff.layerId, map);
      }
      if (diff.prevAssetId === null) {
        map.delete(diff.key);
      } else {
        map.set(diff.key, diff.prevAssetId);
      }
      reversed.push({
        layerId: diff.layerId,
        key: diff.key,
        coord: diff.coord,
        prevAssetId: diff.nextAssetId,
        nextAssetId: diff.prevAssetId
      });
    }
    return {
      cubeDiffs: reversed,
      assetsChanged: false,
      materialChangedAssetIds: [],
      removedAssetIds: []
    };
  }
}

export class AddAssetCommand implements EditorCommand {
  readonly label = 'Add Cube Asset';
  private readonly assetSnapshot: CubeAsset;
  private readonly prevSelectedAssetId: AssetId | null;
  private readonly selectAfter: boolean;
  private readonly textureManager: TextureAssetManager;

  constructor(
    asset: CubeAsset,
    prevSelectedAssetId: AssetId | null,
    textureManager: TextureAssetManager,
    selectAfter: boolean = true
  ) {
    this.assetSnapshot = cloneCubeAsset(asset);
    this.prevSelectedAssetId = prevSelectedAssetId;
    this.selectAfter = selectAfter;
    this.textureManager = textureManager;
    this.textureManager.retain(this.assetSnapshot.texture);
  }

  execute(project: ProjectData): CommandDiff {
    const asset: CubeAsset = cloneCubeAsset(this.assetSnapshot);
    this.textureManager.retain(asset.texture);
    project.assets.set(asset.id, asset);
    project.assetOrder.push(asset.id);
    return {
      cubeDiffs: [],
      assetsChanged: true,
      materialChangedAssetIds: [asset.id],
      removedAssetIds: [],
      selectedAssetId: this.selectAfter ? asset.id : this.prevSelectedAssetId
    };
  }

  undo(project: ProjectData): CommandDiff {
    const existing = project.assets.get(this.assetSnapshot.id);
    if (existing) {
      this.textureManager.release(existing.texture);
      project.assets.delete(this.assetSnapshot.id);
    }
    const idx = project.assetOrder.indexOf(this.assetSnapshot.id);
    if (idx >= 0) {
      project.assetOrder.splice(idx, 1);
    }
    return {
      cubeDiffs: [],
      assetsChanged: true,
      materialChangedAssetIds: [],
      removedAssetIds: [this.assetSnapshot.id],
      selectedAssetId: this.prevSelectedAssetId
    };
  }

  dispose(): void {
    this.textureManager.release(this.assetSnapshot.texture);
  }
}

export class DuplicateAssetCommand implements EditorCommand {
  readonly label = 'Duplicate Cube Asset';
  private readonly assetSnapshot: CubeAsset;
  private readonly insertIndex: number;
  private readonly prevSelectedAssetId: AssetId | null;
  private readonly selectAfter: boolean;
  private readonly textureManager: TextureAssetManager;

  constructor(
    asset: CubeAsset,
    insertIndex: number,
    prevSelectedAssetId: AssetId | null,
    textureManager: TextureAssetManager,
    selectAfter: boolean = true
  ) {
    this.assetSnapshot = cloneCubeAsset(asset);
    this.insertIndex = insertIndex;
    this.prevSelectedAssetId = prevSelectedAssetId;
    this.selectAfter = selectAfter;
    this.textureManager = textureManager;
    this.textureManager.retain(this.assetSnapshot.texture);
  }

  execute(project: ProjectData): CommandDiff {
    const asset: CubeAsset = cloneCubeAsset(this.assetSnapshot);
    this.textureManager.retain(asset.texture);
    project.assets.set(asset.id, asset);
    const index = Math.min(Math.max(0, this.insertIndex), project.assetOrder.length);
    project.assetOrder.splice(index, 0, asset.id);
    return {
      cubeDiffs: [],
      assetsChanged: true,
      materialChangedAssetIds: [asset.id],
      removedAssetIds: [],
      selectedAssetId: this.selectAfter ? asset.id : this.prevSelectedAssetId
    };
  }

  undo(project: ProjectData): CommandDiff {
    const existing = project.assets.get(this.assetSnapshot.id);
    if (existing) {
      this.textureManager.release(existing.texture);
      project.assets.delete(this.assetSnapshot.id);
    }
    const idx = project.assetOrder.indexOf(this.assetSnapshot.id);
    if (idx >= 0) {
      project.assetOrder.splice(idx, 1);
    }
    return {
      cubeDiffs: [],
      assetsChanged: true,
      materialChangedAssetIds: [],
      removedAssetIds: [this.assetSnapshot.id],
      selectedAssetId: this.prevSelectedAssetId
    };
  }

  dispose(): void {
    this.textureManager.release(this.assetSnapshot.texture);
  }
}

export class UpdateAssetCommand implements EditorCommand {
  readonly label = 'Update Cube Asset';
  private readonly assetId: AssetId;
  private readonly before: AssetPatch;
  private readonly after: AssetPatch;
  private readonly geometryChanged: boolean;
  private readonly textureManager: TextureAssetManager;

  constructor(
    assetId: AssetId,
    before: AssetPatch,
    after: AssetPatch,
    textureManager: TextureAssetManager
  ) {
    this.assetId = assetId;
    this.before = {
      ...before,
      keys: cloneAssetKeys(before.keys),
      rotation: cloneAssetRotation(before.rotation)
    };
    this.after = {
      ...after,
      keys: cloneAssetKeys(after.keys),
      rotation: cloneAssetRotation(after.rotation)
    };
    this.geometryChanged =
      this.before.shape !== this.after.shape ||
      !areAssetRotationsEqual(this.before.rotation, this.after.rotation);
    this.textureManager = textureManager;
    this.textureManager.retain(this.before.texture);
    this.textureManager.retain(this.after.texture);
  }

  execute(project: ProjectData): CommandDiff {
    this.applyPatch(project, this.after);
    return {
      cubeDiffs: [],
      assetsChanged: true,
      materialChangedAssetIds: [this.assetId],
      geometryChangedAssetIds: this.geometryChanged ? [this.assetId] : [],
      removedAssetIds: []
    };
  }

  undo(project: ProjectData): CommandDiff {
    this.applyPatch(project, this.before);
    return {
      cubeDiffs: [],
      assetsChanged: true,
      materialChangedAssetIds: [this.assetId],
      geometryChangedAssetIds: this.geometryChanged ? [this.assetId] : [],
      removedAssetIds: []
    };
  }

  private applyPatch(project: ProjectData, patch: AssetPatch): void {
    const asset = project.assets.get(this.assetId);
    if (!asset) {
      return;
    }
    if (asset.texture?.id !== patch.texture?.id) {
      this.textureManager.retain(patch.texture);
      this.textureManager.release(asset.texture);
    }
    asset.name = patch.name;
    asset.color = patch.color;
    asset.opacity = patch.opacity;
    asset.texture = patch.texture;
    asset.keys = cloneAssetKeys(patch.keys);
    asset.shape = patch.shape;
    asset.rotation = cloneAssetRotation(patch.rotation);
  }

  dispose(): void {
    this.textureManager.release(this.before.texture);
    this.textureManager.release(this.after.texture);
  }
}

export interface RemovedCubeRef {
  readonly layerId: LayerId;
  readonly key: CoordKey;
}

export class DeleteAssetCommand implements EditorCommand {
  readonly label = 'Delete Cube Asset';
  private readonly assetSnapshot: CubeAsset;
  private readonly orderIndex: number;
  private readonly removedEntries: readonly RemovedCubeRef[];
  private readonly prevSelectedAssetId: AssetId | null;
  private readonly nextSelectedAssetId: AssetId | null;
  private readonly textureManager: TextureAssetManager;

  constructor(
    asset: CubeAsset,
    orderIndex: number,
    removedEntries: readonly RemovedCubeRef[],
    prevSelectedAssetId: AssetId | null,
    nextSelectedAssetId: AssetId | null,
    textureManager: TextureAssetManager
  ) {
    this.assetSnapshot = cloneCubeAsset(asset);
    this.orderIndex = orderIndex;
    this.removedEntries = removedEntries;
    this.prevSelectedAssetId = prevSelectedAssetId;
    this.nextSelectedAssetId = nextSelectedAssetId;
    this.textureManager = textureManager;
    this.textureManager.retain(this.assetSnapshot.texture);
  }

  execute(project: ProjectData): CommandDiff {
    const cubeDiffs: CubeDiff[] = [];
    for (const entry of this.removedEntries) {
      project.layerCubes.get(entry.layerId)?.delete(entry.key);
      cubeDiffs.push({
        layerId: entry.layerId,
        key: entry.key,
        coord: parseCoordKey(entry.key),
        prevAssetId: this.assetSnapshot.id,
        nextAssetId: null
      });
    }
    const existing = project.assets.get(this.assetSnapshot.id);
    if (existing) {
      this.textureManager.release(existing.texture);
      project.assets.delete(this.assetSnapshot.id);
    }
    const idx = project.assetOrder.indexOf(this.assetSnapshot.id);
    if (idx >= 0) {
      project.assetOrder.splice(idx, 1);
    }
    return {
      cubeDiffs,
      assetsChanged: true,
      materialChangedAssetIds: [],
      removedAssetIds: [this.assetSnapshot.id],
      selectedAssetId: this.nextSelectedAssetId
    };
  }

  undo(project: ProjectData): CommandDiff {
    const restored: CubeAsset = cloneCubeAsset(this.assetSnapshot);
    this.textureManager.retain(restored.texture);
    project.assets.set(restored.id, restored);
    const insertAt = Math.min(this.orderIndex, project.assetOrder.length);
    project.assetOrder.splice(insertAt, 0, restored.id);

    const cubeDiffs: CubeDiff[] = [];
    for (const entry of this.removedEntries) {
      let map = project.layerCubes.get(entry.layerId);
      if (!map) {
        map = new Map();
        project.layerCubes.set(entry.layerId, map);
      }
      map.set(entry.key, restored.id);
      cubeDiffs.push({
        layerId: entry.layerId,
        key: entry.key,
        coord: parseCoordKey(entry.key),
        prevAssetId: null,
        nextAssetId: restored.id
      });
    }
    return {
      cubeDiffs,
      assetsChanged: true,
      materialChangedAssetIds: [restored.id],
      removedAssetIds: [],
      selectedAssetId: this.prevSelectedAssetId
    };
  }

  dispose(): void {
    this.textureManager.release(this.assetSnapshot.texture);
  }
}

export class AddLayerCommand implements EditorCommand {
  readonly label = 'Add Layer';
  private readonly layerSnapshot: CubeLayer;
  private readonly prevActiveLayerId: LayerId;
  private readonly selectAfter: boolean;

  constructor(layer: CubeLayer, prevActiveLayerId: LayerId, selectAfter: boolean = true) {
    this.layerSnapshot = { ...layer };
    this.prevActiveLayerId = prevActiveLayerId;
    this.selectAfter = selectAfter;
  }

  execute(project: ProjectData): CommandDiff {
    project.layers.set(this.layerSnapshot.id, { ...this.layerSnapshot });
    project.layerOrder.push(this.layerSnapshot.id);
    if (!project.layerCubes.has(this.layerSnapshot.id)) {
      project.layerCubes.set(this.layerSnapshot.id, new Map());
    }
    return {
      cubeDiffs: [],
      assetsChanged: false,
      layersChanged: true,
      materialChangedAssetIds: [],
      removedAssetIds: [],
      activeLayerId: this.selectAfter ? this.layerSnapshot.id : this.prevActiveLayerId
    };
  }

  undo(project: ProjectData): CommandDiff {
    project.layers.delete(this.layerSnapshot.id);
    project.layerCubes.delete(this.layerSnapshot.id);
    const idx = project.layerOrder.indexOf(this.layerSnapshot.id);
    if (idx >= 0) {
      project.layerOrder.splice(idx, 1);
    }
    return {
      cubeDiffs: [],
      assetsChanged: false,
      layersChanged: true,
      materialChangedAssetIds: [],
      removedAssetIds: [],
      removedLayerIds: [this.layerSnapshot.id],
      activeLayerId: this.prevActiveLayerId
    };
  }
}

export class DeleteLayerCommand implements EditorCommand {
  readonly label = 'Delete Layer';
  private readonly layerSnapshot: CubeLayer;
  private readonly orderIndex: number;
  private readonly cubesSnapshot: ReadonlyArray<readonly [CoordKey, AssetId]>;
  private readonly prevActiveLayerId: LayerId;
  private readonly nextActiveLayerId: LayerId;

  constructor(
    layer: CubeLayer,
    orderIndex: number,
    cubesMap: ReadonlyMap<CoordKey, AssetId>,
    prevActiveLayerId: LayerId,
    nextActiveLayerId: LayerId
  ) {
    this.layerSnapshot = { ...layer };
    this.orderIndex = orderIndex;
    this.cubesSnapshot = Array.from(cubesMap.entries());
    this.prevActiveLayerId = prevActiveLayerId;
    this.nextActiveLayerId = nextActiveLayerId;
  }

  execute(project: ProjectData): CommandDiff {
    project.layers.delete(this.layerSnapshot.id);
    project.layerCubes.delete(this.layerSnapshot.id);
    const idx = project.layerOrder.indexOf(this.layerSnapshot.id);
    if (idx >= 0) {
      project.layerOrder.splice(idx, 1);
    }
    return {
      cubeDiffs: [],
      assetsChanged: false,
      layersChanged: true,
      materialChangedAssetIds: [],
      removedAssetIds: [],
      removedLayerIds: [this.layerSnapshot.id],
      activeLayerId: this.nextActiveLayerId
    };
  }

  undo(project: ProjectData): CommandDiff {
    project.layers.set(this.layerSnapshot.id, { ...this.layerSnapshot });
    const insertAt = Math.min(this.orderIndex, project.layerOrder.length);
    project.layerOrder.splice(insertAt, 0, this.layerSnapshot.id);
    project.layerCubes.set(this.layerSnapshot.id, new Map(this.cubesSnapshot));
    return {
      cubeDiffs: this.cubesSnapshot.map(([key, assetId]) => ({
        layerId: this.layerSnapshot.id,
        key,
        coord: parseCoordKey(key),
        prevAssetId: null,
        nextAssetId: assetId
      })),
      assetsChanged: false,
      layersChanged: true,
      materialChangedAssetIds: [],
      removedAssetIds: [],
      activeLayerId: this.prevActiveLayerId
    };
  }
}

export class RenameLayerCommand implements EditorCommand {
  readonly label = 'Rename Layer';
  private readonly layerId: LayerId;
  private readonly beforeName: string;
  private readonly afterName: string;

  constructor(layerId: LayerId, beforeName: string, afterName: string) {
    this.layerId = layerId;
    this.beforeName = beforeName;
    this.afterName = afterName;
  }

  execute(project: ProjectData): CommandDiff {
    const layer = project.layers.get(this.layerId);
    if (layer) {
      layer.name = this.afterName;
    }
    return {
      cubeDiffs: [],
      assetsChanged: false,
      layersChanged: true,
      materialChangedAssetIds: [],
      removedAssetIds: []
    };
  }

  undo(project: ProjectData): CommandDiff {
    const layer = project.layers.get(this.layerId);
    if (layer) {
      layer.name = this.beforeName;
    }
    return {
      cubeDiffs: [],
      assetsChanged: false,
      layersChanged: true,
      materialChangedAssetIds: [],
      removedAssetIds: []
    };
  }
}

export class ToggleLayerVisibilityCommand implements EditorCommand {
  readonly label = 'Toggle Layer Visibility';
  private readonly layerId: LayerId;
  private readonly beforeVisible: boolean;
  private readonly afterVisible: boolean;

  constructor(layerId: LayerId, beforeVisible: boolean, afterVisible: boolean) {
    this.layerId = layerId;
    this.beforeVisible = beforeVisible;
    this.afterVisible = afterVisible;
  }

  execute(project: ProjectData): CommandDiff {
    const layer = project.layers.get(this.layerId);
    if (layer) {
      layer.visible = this.afterVisible;
    }
    return {
      cubeDiffs: [],
      assetsChanged: false,
      layersChanged: true,
      materialChangedAssetIds: [],
      removedAssetIds: []
    };
  }

  undo(project: ProjectData): CommandDiff {
    const layer = project.layers.get(this.layerId);
    if (layer) {
      layer.visible = this.beforeVisible;
    }
    return {
      cubeDiffs: [],
      assetsChanged: false,
      layersChanged: true,
      materialChangedAssetIds: [],
      removedAssetIds: []
    };
  }
}

export class ReorderLayerCommand implements EditorCommand {
  readonly label = 'Reorder Layer';
  private readonly layerId: LayerId;
  private readonly fromIndex: number;
  private readonly toIndex: number;

  constructor(layerId: LayerId, fromIndex: number, toIndex: number) {
    this.layerId = layerId;
    this.fromIndex = fromIndex;
    this.toIndex = toIndex;
  }

  execute(project: ProjectData): CommandDiff {
    this.move(project, this.fromIndex, this.toIndex);
    return {
      cubeDiffs: [],
      assetsChanged: false,
      layersChanged: true,
      materialChangedAssetIds: [],
      removedAssetIds: []
    };
  }

  undo(project: ProjectData): CommandDiff {
    this.move(project, this.toIndex, this.fromIndex);
    return {
      cubeDiffs: [],
      assetsChanged: false,
      layersChanged: true,
      materialChangedAssetIds: [],
      removedAssetIds: []
    };
  }

  private move(project: ProjectData, from: number, to: number): void {
    if (from < 0 || from >= project.layerOrder.length || to < 0 || to >= project.layerOrder.length) {
      return;
    }
    if (project.layerOrder[from] !== this.layerId) {
      return;
    }
    const [removed] = project.layerOrder.splice(from, 1);
    if (removed) {
      project.layerOrder.splice(to, 0, removed);
    }
  }
}

export class CompositeCommand implements EditorCommand {
  readonly label: string;
  private readonly commands: readonly EditorCommand[];

  constructor(label: string, commands: readonly EditorCommand[]) {
    this.label = label;
    this.commands = [...commands];
  }

  execute(project: ProjectData): CommandDiff {
    const cubeDiffs: CubeDiff[] = [];
    let assetsChanged = false;
    let layersChanged = false;
    const materialChangedAssetIds = new Set<AssetId>();
    const geometryChangedAssetIds = new Set<AssetId>();
    const removedAssetIds = new Set<AssetId>();
    const removedLayerIds = new Set<LayerId>();
    let selectedAssetId: AssetId | null | undefined;
    let activeLayerId: LayerId | undefined;

    for (const cmd of this.commands) {
      const diff = cmd.execute(project);
      cubeDiffs.push(...diff.cubeDiffs);
      assetsChanged = assetsChanged || diff.assetsChanged;
      layersChanged = layersChanged || Boolean(diff.layersChanged);
      for (const id of diff.materialChangedAssetIds) {
        materialChangedAssetIds.add(id);
      }
      if (diff.geometryChangedAssetIds) {
        for (const id of diff.geometryChangedAssetIds) {
          geometryChangedAssetIds.add(id);
        }
      }
      for (const id of diff.removedAssetIds) {
        removedAssetIds.add(id);
      }
      if (diff.removedLayerIds) {
        for (const id of diff.removedLayerIds) {
          removedLayerIds.add(id);
        }
      }
      if (diff.selectedAssetId !== undefined) {
        selectedAssetId = diff.selectedAssetId;
      }
      if (diff.activeLayerId !== undefined) {
        activeLayerId = diff.activeLayerId;
      }
    }

    return {
      cubeDiffs,
      assetsChanged,
      layersChanged,
      materialChangedAssetIds: Array.from(materialChangedAssetIds),
      geometryChangedAssetIds: Array.from(geometryChangedAssetIds),
      removedAssetIds: Array.from(removedAssetIds),
      removedLayerIds: Array.from(removedLayerIds),
      selectedAssetId,
      activeLayerId
    };
  }

  undo(project: ProjectData): CommandDiff {
    const cubeDiffs: CubeDiff[] = [];
    let assetsChanged = false;
    let layersChanged = false;
    const materialChangedAssetIds = new Set<AssetId>();
    const geometryChangedAssetIds = new Set<AssetId>();
    const removedAssetIds = new Set<AssetId>();
    const removedLayerIds = new Set<LayerId>();
    let selectedAssetId: AssetId | null | undefined;
    let activeLayerId: LayerId | undefined;

    for (let i = this.commands.length - 1; i >= 0; i -= 1) {
      const diff = this.commands[i]!.undo(project);
      cubeDiffs.push(...diff.cubeDiffs);
      assetsChanged = assetsChanged || diff.assetsChanged;
      layersChanged = layersChanged || Boolean(diff.layersChanged);
      for (const id of diff.materialChangedAssetIds) {
        materialChangedAssetIds.add(id);
      }
      if (diff.geometryChangedAssetIds) {
        for (const id of diff.geometryChangedAssetIds) {
          geometryChangedAssetIds.add(id);
        }
      }
      for (const id of diff.removedAssetIds) {
        removedAssetIds.add(id);
      }
      if (diff.removedLayerIds) {
        for (const id of diff.removedLayerIds) {
          removedLayerIds.add(id);
        }
      }
      if (diff.selectedAssetId !== undefined) {
        selectedAssetId = diff.selectedAssetId;
      }
      if (diff.activeLayerId !== undefined) {
        activeLayerId = diff.activeLayerId;
      }
    }

    return {
      cubeDiffs,
      assetsChanged,
      layersChanged,
      materialChangedAssetIds: Array.from(materialChangedAssetIds),
      geometryChangedAssetIds: Array.from(geometryChangedAssetIds),
      removedAssetIds: Array.from(removedAssetIds),
      removedLayerIds: Array.from(removedLayerIds),
      selectedAssetId,
      activeLayerId
    };
  }

  dispose(): void {
    for (const cmd of this.commands) {
      cmd.dispose?.();
    }
  }
}
