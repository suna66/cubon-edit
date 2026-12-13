import {
  DEFAULT_GRID_SIZE,
  getNormalAxis,
  type ActiveGridState,
  type GridPlane,
  type GridSize
} from '../model/types.ts';

export class GridController {
  private plane: GridPlane = 'XZ';
  private maxSize: GridSize;
  private readonly planeOffsets: Record<GridPlane, number> = {
    XZ: 0,
    XY: 0,
    YZ: 0
  };
  private readonly listeners = new Set<(state: ActiveGridState, maxSize: GridSize) => void>();
  private cachedState: ActiveGridState;

  constructor(initialSize: GridSize = DEFAULT_GRID_SIZE) {
    this.maxSize = { ...initialSize };
    this.cachedState = { plane: this.plane, offset: this.planeOffsets[this.plane] };
  }

  getGridState(): ActiveGridState {
    return this.cachedState;
  }

  getMaxSize(): GridSize {
    return this.maxSize;
  }

  subscribe(listener: (state: ActiveGridState, maxSize: GridSize) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  setPlane(plane: GridPlane): void {
    if (this.plane === plane) {
      return;
    }
    this.plane = plane;
    this.clampCurrentOffset();
    this.emit();
  }

  moveOffset(delta: 1 | -1): boolean {
    const axis = getNormalAxis(this.plane);
    const maxOffset = this.maxSize[axis] - 1;
    const current = this.planeOffsets[this.plane];
    const next = Math.min(maxOffset, Math.max(0, current + delta));
    if (next === current) {
      return false;
    }
    this.planeOffsets[this.plane] = next;
    this.emit();
    return true;
  }

  resetForProjectSize(maxSize: GridSize): void {
    this.maxSize = { ...maxSize };
    this.plane = 'XZ';
    this.planeOffsets.XZ = 0;
    this.planeOffsets.XY = 0;
    this.planeOffsets.YZ = 0;
    this.emit();
  }

  private clampCurrentOffset(): void {
    const axis = getNormalAxis(this.plane);
    const maxOffset = Math.max(0, this.maxSize[axis] - 1);
    this.planeOffsets[this.plane] = Math.min(maxOffset, Math.max(0, this.planeOffsets[this.plane]));
  }

  private emit(): void {
    this.cachedState = {
      plane: this.plane,
      offset: this.planeOffsets[this.plane]
    };
    for (const listener of this.listeners) {
      listener(this.cachedState, this.maxSize);
    }
  }
}
