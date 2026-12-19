import {
  getNormalAxis,
  getPlaneAxes,
  isWithinBounds,
  toCoordKey,
  type ActiveGridState,
  type AssetId,
  type AxisName,
  type CoordKey,
  type CubeDiff,
  type GridCoord,
  type GridSize,
  type LayerId,
  type ToolType
} from '../model/types.ts';
import { BatchCubeChangeCommand } from './commands.ts';
import type { EditorStore } from './editor-store.ts';
import type { GridController } from './grid-controller.ts';

export interface LayerCubeHit {
  readonly layerId: LayerId;
  readonly coord: GridCoord;
}

interface StrokeEntry {
  readonly layerId: LayerId;
  readonly coord: GridCoord;
  readonly prevAssetId: AssetId | null;
  nextAssetId: AssetId | null;
}

/**
 * Supercover 2D grid line traversal so fast pointer drags never skip intermediate cells.
 */
export function supercoverLine2D(
  u0: number,
  v0: number,
  u1: number,
  v1: number
): Array<readonly [number, number]> {
  const points: Array<readonly [number, number]> = [[u0, v0]];
  const du = u1 - u0;
  const dv = v1 - v0;
  const nu = Math.abs(du);
  const nv = Math.abs(dv);
  const signU = du > 0 ? 1 : -1;
  const signV = dv > 0 ? 1 : -1;

  let u = u0;
  let v = v0;
  let iu = 0;
  let iv = 0;

  while (iu < nu || iv < nv) {
    const decision = (1 + 2 * iu) * nv - (1 + 2 * iv) * nu;
    if (decision === 0) {
      points.push([u + signU, v]);
      points.push([u, v + signV]);
      u += signU;
      v += signV;
      iu += 1;
      iv += 1;
    } else if (decision < 0) {
      u += signU;
      iu += 1;
    } else {
      v += signV;
      iv += 1;
    }
    points.push([u, v]);
  }
  return points;
}

function buildCoordFromPlane(
  grid: ActiveGridState,
  u: number,
  v: number
): GridCoord {
  const [axisU, axisV] = getPlaneAxes(grid.plane);
  const normal = getNormalAxis(grid.plane);
  const result: Record<AxisName, number> = { x: 0, y: 0, z: 0 };
  result[axisU] = u;
  result[axisV] = v;
  result[normal] = grid.offset;
  return result;
}

function extractPlaneUV(coord: GridCoord, grid: ActiveGridState): readonly [number, number] {
  const [axisU, axisV] = getPlaneAxes(grid.plane);
  return [coord[axisU], coord[axisV]];
}

export class ToolEngine {
  private readonly store: EditorStore;
  private readonly gridController: GridController;
  private activeStrokeTool: 'brush' | 'eraser' | null = null;
  private activeStrokeLayerId: LayerId | null = null;
  private strokeEntries = new Map<CoordKey, StrokeEntry>();
  private lastBrushCell: GridCoord | null = null;
  private onHiddenLayerBlocked: (() => void) | null = null;

  constructor(store: EditorStore, gridController: GridController) {
    this.store = store;
    this.gridController = gridController;
  }

  setHiddenLayerBlockedHandler(handler: (() => void) | null): void {
    this.onHiddenLayerBlocked = handler;
  }

  isStroking(): boolean {
    return this.activeStrokeTool !== null;
  }

  setActiveTool(tool: ToolType): void {
    if (this.activeStrokeTool) {
      this.onPointerUp();
    }
    this.store.setActiveTool(tool);
  }

  onPointerDown(gridCell: GridCoord | null, hitCube: LayerCubeHit | null): void {
    const snap = this.store.getSnapshot();
    const tool = snap.activeTool;

    if (tool === 'pick') {
      if (hitCube) {
        const layerMap = snap.layerCubes.get(hitCube.layerId);
        const assetId = layerMap?.get(toCoordKey(hitCube.coord));
        if (assetId) {
          this.store.selectAsset(assetId);
          this.store.setActiveTool('brush');
        }
      }
      return;
    }

    const activeLayer = this.store.getActiveLayer();
    if (!activeLayer || !activeLayer.visible) {
      this.onHiddenLayerBlocked?.();
      return;
    }

    if (tool === 'bucket') {
      if (gridCell && snap.selectedAssetId) {
        this.executeBucketFill(activeLayer.id, gridCell, snap.selectedAssetId, snap.maxSize);
      }
      return;
    }

    if (tool === 'brush') {
      if (!snap.selectedAssetId) {
        return;
      }
      this.activeStrokeTool = 'brush';
      this.activeStrokeLayerId = activeLayer.id;
      this.strokeEntries.clear();
      this.lastBrushCell = null;
      if (gridCell) {
        this.applyBrushToCell(activeLayer.id, gridCell, snap.selectedAssetId);
        this.lastBrushCell = gridCell;
      }
      return;
    }

    if (tool === 'eraser') {
      this.activeStrokeTool = 'eraser';
      this.activeStrokeLayerId = activeLayer.id;
      this.strokeEntries.clear();
      this.lastBrushCell = null;
      if (hitCube && hitCube.layerId === activeLayer.id) {
        this.applyEraserToCell(activeLayer.id, hitCube.coord);
      }
    }
  }

  onPointerMove(gridCell: GridCoord | null, hitCube: LayerCubeHit | null): void {
    if (!this.activeStrokeTool || !this.activeStrokeLayerId) {
      return;
    }
    const snap = this.store.getSnapshot();
    const layerId = this.activeStrokeLayerId;

    if (this.activeStrokeTool === 'brush') {
      if (!gridCell || !snap.selectedAssetId) {
        this.lastBrushCell = null;
        return;
      }
      const grid = this.gridController.getGridState();
      if (this.lastBrushCell) {
        const [u0, v0] = extractPlaneUV(this.lastBrushCell, grid);
        const [u1, v1] = extractPlaneUV(gridCell, grid);
        for (const [u, v] of supercoverLine2D(u0, v0, u1, v1)) {
          const coord = buildCoordFromPlane(grid, u, v);
          if (isWithinBounds(coord, snap.maxSize)) {
            this.applyBrushToCell(layerId, coord, snap.selectedAssetId);
          }
        }
      } else {
        this.applyBrushToCell(layerId, gridCell, snap.selectedAssetId);
      }
      this.lastBrushCell = gridCell;
      return;
    }

    if (this.activeStrokeTool === 'eraser' && hitCube && hitCube.layerId === layerId) {
      this.applyEraserToCell(layerId, hitCube.coord);
    }
  }

  onPointerUp(): void {
    if (!this.activeStrokeTool) {
      return;
    }
    const label = this.activeStrokeTool === 'brush' ? 'Brush Paint' : 'Erase Cubes';
    const diffs: CubeDiff[] = [];
    for (const [key, entry] of this.strokeEntries.entries()) {
      if (entry.prevAssetId !== entry.nextAssetId) {
        diffs.push({
          layerId: entry.layerId,
          key,
          coord: entry.coord,
          prevAssetId: entry.prevAssetId,
          nextAssetId: entry.nextAssetId
        });
      }
    }
    this.activeStrokeTool = null;
    this.activeStrokeLayerId = null;
    this.strokeEntries.clear();
    this.lastBrushCell = null;

    if (diffs.length > 0) {
      this.store.recordCompletedStroke(label, diffs);
    }
  }

  private applyBrushToCell(layerId: LayerId, coord: GridCoord, assetId: AssetId): void {
    const project = this.store.getProjectData();
    if (!isWithinBounds(coord, project.maxSize)) {
      return;
    }
    const layerMap = project.layerCubes.get(layerId);
    const key = toCoordKey(coord);
    const current = layerMap?.get(key) ?? null;
    if (current === assetId) {
      return;
    }

    const existingEntry = this.strokeEntries.get(key);
    if (existingEntry) {
      existingEntry.nextAssetId = assetId;
    } else {
      this.strokeEntries.set(key, { layerId, coord, prevAssetId: current, nextAssetId: assetId });
    }
    this.store.applyTransientCubes([
      { layerId, key, coord, prevAssetId: current, nextAssetId: assetId }
    ]);
  }

  private applyEraserToCell(layerId: LayerId, coord: GridCoord): void {
    const grid = this.gridController.getGridState();
    const normalAxis = getNormalAxis(grid.plane);
    if (coord[normalAxis] !== grid.offset) {
      return;
    }

    const project = this.store.getProjectData();
    const layerMap = project.layerCubes.get(layerId);
    const key = toCoordKey(coord);
    const current = layerMap?.get(key) ?? null;
    if (current === null) {
      return;
    }

    const existingEntry = this.strokeEntries.get(key);
    if (existingEntry) {
      existingEntry.nextAssetId = null;
    } else {
      this.strokeEntries.set(key, { layerId, coord, prevAssetId: current, nextAssetId: null });
    }
    this.store.applyTransientCubes([
      { layerId, key, coord, prevAssetId: current, nextAssetId: null }
    ]);
  }

  /**
   * 4-neighbor BFS flood fill restricted to the currently active 2D grid slice
   * and the active layer only (FR-012, R003:FR-004).
   */
  private executeBucketFill(
    layerId: LayerId,
    startCell: GridCoord,
    assetId: AssetId,
    maxSize: GridSize
  ): void {
    const grid = this.gridController.getGridState();
    const normalAxis = getNormalAxis(grid.plane);
    if (startCell[normalAxis] !== grid.offset || !isWithinBounds(startCell, maxSize)) {
      return;
    }

    const project = this.store.getProjectData();
    const layerMap = project.layerCubes.get(layerId);
    const startKey = toCoordKey(startCell);
    if (layerMap?.has(startKey)) {
      return;
    }

    const [axisU, axisV] = getPlaneAxes(grid.plane);
    const maxU = maxSize[axisU];
    const maxV = maxSize[axisV];
    const [startU, startV] = extractPlaneUV(startCell, grid);

    const visited = new Uint8Array(maxU * maxV);
    const queue: number[] = [startU, startV];
    visited[startV * maxU + startU] = 1;

    const diffs: CubeDiff[] = [];
    const dirs: readonly [number, number][] = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1]
    ];

    let head = 0;
    while (head < queue.length) {
      const u = queue[head++]!;
      const v = queue[head++]!;
      const coord = buildCoordFromPlane(grid, u, v);
      const key = toCoordKey(coord);
      diffs.push({
        layerId,
        key,
        coord,
        prevAssetId: null,
        nextAssetId: assetId
      });

      for (const [du, dv] of dirs) {
        const nu = u + du;
        const nv = v + dv;
        if (nu < 0 || nu >= maxU || nv < 0 || nv >= maxV) {
          continue;
        }
        const idx = nv * maxU + nu;
        if (visited[idx]) {
          continue;
        }
        const neighborCoord = buildCoordFromPlane(grid, nu, nv);
        if (layerMap?.has(toCoordKey(neighborCoord))) {
          continue;
        }
        visited[idx] = 1;
        queue.push(nu, nv);
      }
    }

    if (diffs.length > 0) {
      this.store.executeCommand(new BatchCubeChangeCommand('Bucket Fill', diffs));
    }
  }
}
