import type { TextureAssetManager } from '../model/texture-manager.ts';
import {
  cloneAssetKeys,
  parseCoordKey,
  type AssetId,
  type CommandDiff,
  type CoordKey,
  type CubeAsset,
  type CubeAssetKeys,
  type CubeDiff,
  type EditorCommand,
  type ProjectData,
  type TextureRef
} from '../model/types.ts';

export interface AssetPatch {
  readonly name: string;
  readonly color: string;
  readonly opacity: number;
  readonly texture: TextureRef | null;
  readonly keys: CubeAssetKeys;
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
      if (diff.nextAssetId === null) {
        project.cubes.delete(diff.key);
      } else {
        project.cubes.set(diff.key, diff.nextAssetId);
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
      if (diff.prevAssetId === null) {
        project.cubes.delete(diff.key);
      } else {
        project.cubes.set(diff.key, diff.prevAssetId);
      }
      reversed.push({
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
  private readonly textureManager: TextureAssetManager;

  constructor(
    asset: CubeAsset,
    prevSelectedAssetId: AssetId | null,
    textureManager: TextureAssetManager
  ) {
    this.assetSnapshot = { ...asset, keys: cloneAssetKeys(asset.keys) };
    this.prevSelectedAssetId = prevSelectedAssetId;
    this.textureManager = textureManager;
    this.textureManager.retain(this.assetSnapshot.texture);
  }

  execute(project: ProjectData): CommandDiff {
    const asset: CubeAsset = { ...this.assetSnapshot, keys: cloneAssetKeys(this.assetSnapshot.keys) };
    this.textureManager.retain(asset.texture);
    project.assets.set(asset.id, asset);
    project.assetOrder.push(asset.id);
    return {
      cubeDiffs: [],
      assetsChanged: true,
      materialChangedAssetIds: [asset.id],
      removedAssetIds: [],
      selectedAssetId: asset.id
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
  private readonly textureManager: TextureAssetManager;

  constructor(
    assetId: AssetId,
    before: AssetPatch,
    after: AssetPatch,
    textureManager: TextureAssetManager
  ) {
    this.assetId = assetId;
    this.before = { ...before, keys: cloneAssetKeys(before.keys) };
    this.after = { ...after, keys: cloneAssetKeys(after.keys) };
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
      removedAssetIds: []
    };
  }

  undo(project: ProjectData): CommandDiff {
    this.applyPatch(project, this.before);
    return {
      cubeDiffs: [],
      assetsChanged: true,
      materialChangedAssetIds: [this.assetId],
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
  }

  dispose(): void {
    this.textureManager.release(this.before.texture);
    this.textureManager.release(this.after.texture);
  }
}

export class DeleteAssetCommand implements EditorCommand {
  readonly label = 'Delete Cube Asset';
  private readonly assetSnapshot: CubeAsset;
  private readonly orderIndex: number;
  private readonly removedKeys: readonly CoordKey[];
  private readonly prevSelectedAssetId: AssetId | null;
  private readonly nextSelectedAssetId: AssetId | null;
  private readonly textureManager: TextureAssetManager;

  constructor(
    asset: CubeAsset,
    orderIndex: number,
    removedKeys: readonly CoordKey[],
    prevSelectedAssetId: AssetId | null,
    nextSelectedAssetId: AssetId | null,
    textureManager: TextureAssetManager
  ) {
    this.assetSnapshot = { ...asset, keys: cloneAssetKeys(asset.keys) };
    this.orderIndex = orderIndex;
    this.removedKeys = removedKeys;
    this.prevSelectedAssetId = prevSelectedAssetId;
    this.nextSelectedAssetId = nextSelectedAssetId;
    this.textureManager = textureManager;
    this.textureManager.retain(this.assetSnapshot.texture);
  }

  execute(project: ProjectData): CommandDiff {
    const cubeDiffs: CubeDiff[] = [];
    for (const key of this.removedKeys) {
      project.cubes.delete(key);
      cubeDiffs.push({
        key,
        coord: parseCoordKey(key),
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
    const restored: CubeAsset = {
      ...this.assetSnapshot,
      keys: cloneAssetKeys(this.assetSnapshot.keys)
    };
    this.textureManager.retain(restored.texture);
    project.assets.set(restored.id, restored);
    const insertAt = Math.min(this.orderIndex, project.assetOrder.length);
    project.assetOrder.splice(insertAt, 0, restored.id);

    const cubeDiffs: CubeDiff[] = [];
    for (const key of this.removedKeys) {
      project.cubes.set(key, restored.id);
      cubeDiffs.push({
        key,
        coord: parseCoordKey(key),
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
