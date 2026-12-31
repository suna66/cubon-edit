import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type {
  CameraPreset,
  CameraState,
  FrameBoundsOptions,
  SetCameraInput,
  Vec3,
  ViewportApiAdapter
} from '../core/editor-api.ts';
import type { LayerCubeHit, ToolEngine } from '../core/tool-engine.ts';
import { EN_DICTIONARY, type UIDictionary } from '../i18n/en.ts';
import {
  DEFAULT_GRID_SIZE,
  DEFAULT_LAYER_ID,
  getNormalAxis,
  getPlaneAxes,
  isWithinBounds,
  PROJECT_THUMBNAIL_SIZE,
  type ActiveGridState,
  type AssetId,
  type CoordKey,
  type CubeAsset,
  type CubeDiff,
  type CubeLayer,
  type GridCoord,
  type GridSize,
  type LayerId,
  type ToolType
} from '../model/types.ts';
import { AxisGizmo } from './axis-gizmo.ts';
import { CubeMeshManager } from './cube-mesh-manager.ts';
import { MaterialRegistry } from './material-registry.ts';

const GRID_BOUND_EPSILON = 1e-4;
export const DEFAULT_CAMERA_FOV = 50;
export const MIN_CAMERA_FOV = 15;
export const MAX_CAMERA_FOV = 120;

const PRESET_DIRECTION_VECTORS: Readonly<Record<CameraPreset, Vec3>> = {
  isometric: { x: 1.1, y: 0.9, z: 1.25 },
  front: { x: 0, y: 0.15, z: 1.8 },
  back: { x: 0, y: 0.15, z: -1.8 },
  left: { x: -1.8, y: 0.15, z: 0 },
  right: { x: 1.8, y: 0.15, z: 0 },
  top: { x: 0, y: 1.9, z: 0.01 }
};

/**
 * Pure helper computing a camera pose that frames voxel bounds [min, max + 1]
 * inside the current vertical/horizontal field of view with a padding multiplier.
 */
export function computeFrameBoundsCamera(input: {
  readonly min: Vec3;
  readonly max: Vec3;
  readonly direction?: CameraPreset | Vec3;
  readonly padding?: number;
  readonly fov?: number;
  readonly aspect?: number;
}): CameraState {
  const fov = input.fov ?? DEFAULT_CAMERA_FOV;
  const aspect = Math.max(0.1, input.aspect ?? 1);
  const padding = input.padding ?? 1.2;

  const cx = (input.min.x + input.max.x + 1) / 2;
  const cy = (input.min.y + input.max.y + 1) / 2;
  const cz = (input.min.z + input.max.z + 1) / 2;
  const sx = input.max.x - input.min.x + 1;
  const sy = input.max.y - input.min.y + 1;
  const sz = input.max.z - input.min.z + 1;
  const radius = Math.max(0.5, 0.5 * Math.hypot(sx, sy, sz));

  const dirRaw: Vec3 =
    input.direction === undefined
      ? PRESET_DIRECTION_VECTORS.isometric
      : typeof input.direction === 'string'
        ? PRESET_DIRECTION_VECTORS[input.direction]
        : input.direction;
  const dirLen = Math.hypot(dirRaw.x, dirRaw.y, dirRaw.z) || 1;
  const ux = dirRaw.x / dirLen;
  const uy = dirRaw.y / dirLen;
  const uz = dirRaw.z / dirLen;

  const vFovRad = (fov * Math.PI) / 180;
  const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * aspect);
  const halfMinFov = Math.max(0.05, Math.min(vFovRad / 2, hFovRad / 2));
  const distance = Math.max(2, (radius / Math.sin(halfMinFov)) * padding);

  return {
    position: {
      x: cx + ux * distance,
      y: cy + uy * distance,
      z: cz + uz * distance
    },
    target: { x: cx, y: cy, z: cz },
    fov
  };
}

export function applyViewportCanvasStyle(canvas: HTMLCanvasElement): void {
  canvas.style.display = 'block';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
}

/**
 * Snaps a raycast hit coordinate along one axis to an integer grid index [0..maxVal-1],
 * absorbing tiny floating-point error at both 0 and maxVal boundaries without skipping the last cell.
 */
export function snapAxisCoord(val: number, maxVal: number): number | null {
  if (!Number.isFinite(val) || val < -GRID_BOUND_EPSILON || val > maxVal + GRID_BOUND_EPSILON) {
    return null;
  }
  const clamped = Math.min(maxVal - 1, Math.max(0, Math.floor(val)));
  return clamped;
}

/**
 * Manages the Three.js WebGPU scene (with automatic WebGL2 fallback), active 3D grid slice,
 * raycasting separation, OrbitControls, and instanced cube rendering (DES-COMP-004).
 */
export class ThreeViewport implements ViewportApiAdapter {
  private readonly container: HTMLElement;
  private readonly toolEngine: ToolEngine;
  private readonly dict: UIDictionary;
  private readonly materialRegistry = new MaterialRegistry();
  private readonly cubeMeshManager = new CubeMeshManager(this.materialRegistry);
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(DEFAULT_CAMERA_FOV, 1, 0.1, 500);
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();

  private renderer: THREE.WebGPURenderer | null = null;
  private controls: OrbitControls | null = null;
  private axisGizmo: AxisGizmo | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private rafId: number | null = null;
  private disposed = false;

  private gridGroup = new THREE.Group();
  private gridCollider: THREE.Mesh | null = null;
  private gridLineObj: THREE.LineSegments | null = null;
  private gridSliceFrameObj: THREE.LineSegments | null = null;
  private boundsBoxObj: THREE.LineSegments | null = null;
  private hoverMesh: THREE.Mesh;

  private currentMaxSize: GridSize = { ...DEFAULT_GRID_SIZE };
  private currentGridState: ActiveGridState = { plane: 'XZ', offset: 0 };
  private currentTool: ToolType = 'brush';
  private currentActiveLayerId: LayerId = DEFAULT_LAYER_ID;
  private isLeftToolPointerActive = false;
  private lastEraserClientPos: { x: number; y: number } | null = null;
  private cleanupEvents: (() => void) | null = null;

  constructor(
    container: HTMLElement,
    toolEngine: ToolEngine,
    dict: UIDictionary = EN_DICTIONARY
  ) {
    this.container = container;
    this.toolEngine = toolEngine;
    this.dict = dict;

    const hoverGeom = new THREE.BoxGeometry(1.02, 1.02, 1.02);
    const hoverMat = new THREE.MeshBasicMaterial({
      color: 0x5bc0ff,
      transparent: true,
      opacity: 0.38,
      depthWrite: false
    });
    this.hoverMesh = new THREE.Mesh(hoverGeom, hoverMat);
    this.hoverMesh.visible = false;
    this.hoverMesh.renderOrder = 2;
  }

  async mount(): Promise<boolean> {
    let renderer: THREE.WebGPURenderer;
    try {
      renderer = new THREE.WebGPURenderer({ antialias: true, alpha: true });
      await renderer.init();
    } catch {
      if (!this.disposed) {
        this.showWebGLError();
      }
      return false;
    }

    if (this.disposed) {
      renderer.dispose();
      return false;
    }

    this.renderer = renderer;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.autoClear = false;
    applyViewportCanvasStyle(renderer.domElement);
    this.container.appendChild(renderer.domElement);

    this.scene.background = new THREE.Color(0x1b1e24);
    this.setupLights();
    this.scene.add(this.cubeMeshManager.getGroup());
    this.scene.add(this.gridGroup);
    this.scene.add(this.hoverMesh);

    this.axisGizmo = new AxisGizmo();

    const controls = new OrbitControls(this.camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.1;
    controls.minDistance = 2;
    controls.mouseButtons = {
      LEFT: null as unknown as THREE.MOUSE,
      MIDDLE: THREE.MOUSE.ROTATE,
      RIGHT: THREE.MOUSE.PAN
    };
    this.controls = controls;

    this.handleResize();
    this.setProjectSize(this.currentMaxSize);
    this.syncGrid(this.currentGridState, this.currentMaxSize);
    this.bindEvents(renderer.domElement, controls);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    const renderLoop = () => {
      if (this.disposed) {
        return;
      }
      this.rafId = requestAnimationFrame(renderLoop);
      controls.update();
      this.renderFrame();
    };
    renderLoop();
    return true;
  }

  private setupLights(): void {
    const ambient = new THREE.AmbientLight(0xffffff, 0.72);
    const dirMain = new THREE.DirectionalLight(0xffffff, 0.95);
    dirMain.position.set(1.2, 2.0, 1.5);
    const dirFill = new THREE.DirectionalLight(0xdbe8ff, 0.45);
    dirFill.position.set(-1.5, -0.8, -1.2);
    this.scene.add(ambient, dirMain, dirFill);
  }

  private showWebGLError(): void {
    const banner = document.createElement('div');
    banner.className = 'viewport-webgl-error';
    banner.setAttribute('role', 'alert');
    banner.textContent = this.dict.viewport.webglUnavailable;
    this.container.appendChild(banner);
  }

  private bindEvents(canvas: HTMLCanvasElement, controls: OrbitControls): void {
    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const onPointerDownCapture = (e: PointerEvent) => {
      if (e.button === 0 && !e.altKey) {
        // Left click without Alt: strictly tool action (prevent OrbitControls from grabbing)
        this.isLeftToolPointerActive = true;
        controls.enabled = false;
        this.lastEraserClientPos = { x: e.clientX, y: e.clientY };
        const { gridCell, hitCube } = this.pickTargets(e);
        this.updateHoverVisual(gridCell, hitCube);
        this.toolEngine.onPointerDown(gridCell, hitCube);
        return;
      }

      this.isLeftToolPointerActive = false;
      controls.enabled = true;
      if (e.button === 0 && e.altKey) {
        controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
      } else {
        controls.mouseButtons.LEFT = null as unknown as THREE.MOUSE;
      }
      if (e.button === 1) {
        controls.mouseButtons.MIDDLE = e.shiftKey ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const { gridCell, hitCube } = this.pickTargets(e);
      this.updateHoverVisual(gridCell, hitCube);

      if (!this.isLeftToolPointerActive) {
        return;
      }
      if (this.currentTool === 'eraser' && this.lastEraserClientPos) {
        // Prevent drilling through stacked cubes on identical pointer coordinates
        if (
          e.clientX === this.lastEraserClientPos.x &&
          e.clientY === this.lastEraserClientPos.y
        ) {
          return;
        }
        this.lastEraserClientPos = { x: e.clientX, y: e.clientY };
      }
      this.toolEngine.onPointerMove(gridCell, hitCube);
    };

    const onPointerUpGlobal = () => {
      if (this.isLeftToolPointerActive) {
        this.isLeftToolPointerActive = false;
        this.lastEraserClientPos = null;
        controls.enabled = true;
      }
      controls.mouseButtons.LEFT = null as unknown as THREE.MOUSE;
      controls.mouseButtons.MIDDLE = THREE.MOUSE.ROTATE;
    };

    const onPointerLeave = () => {
      this.hoverMesh.visible = false;
    };

    canvas.addEventListener('contextmenu', onContextMenu);
    canvas.addEventListener('pointerdown', onPointerDownCapture, { capture: true });
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('pointerup', onPointerUpGlobal);
    window.addEventListener('pointercancel', onPointerUpGlobal);
    window.addEventListener('blur', onPointerUpGlobal);

    this.cleanupEvents = () => {
      canvas.removeEventListener('contextmenu', onContextMenu);
      canvas.removeEventListener('pointerdown', onPointerDownCapture, { capture: true });
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('pointerup', onPointerUpGlobal);
      window.removeEventListener('pointercancel', onPointerUpGlobal);
      window.removeEventListener('blur', onPointerUpGlobal);
    };
  }

  private pickTargets(
    event: PointerEvent
  ): { readonly gridCell: GridCoord | null; readonly hitCube: LayerCubeHit | null } {
    if (!this.renderer) {
      return { gridCell: null, hitCube: null };
    }
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return { gridCell: null, hitCube: null };
    }

    this.pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    let gridCell: GridCoord | null = null;
    if (this.gridCollider) {
      const hits = this.raycaster.intersectObject(this.gridCollider, false);
      if (hits.length > 0 && hits[0]) {
        gridCell = this.worldPointToGridCell(hits[0].point);
      }
    }

    let hitCube: LayerCubeHit | null = null;
    const targetFilter =
      this.currentTool === 'eraser' ? { layerId: this.currentActiveLayerId } : undefined;
    const cubeTargets = this.cubeMeshManager.getRaycastTargets(targetFilter);
    if (cubeTargets.length > 0) {
      const cubeHits = this.raycaster.intersectObjects(cubeTargets, false);
      if (cubeHits.length > 0 && cubeHits[0]) {
        hitCube = this.cubeMeshManager.resolveHit(
          cubeHits[0].object,
          cubeHits[0].instanceId
        );
      }
    }

    return { gridCell, hitCube };
  }

  private worldPointToGridCell(point: THREE.Vector3): GridCoord | null {
    const { plane, offset } = this.currentGridState;
    let coord: GridCoord | null = null;

    if (plane === 'XZ') {
      const x = snapAxisCoord(point.x, this.currentMaxSize.x);
      const z = snapAxisCoord(point.z, this.currentMaxSize.z);
      if (x !== null && z !== null) {
        coord = { x, y: offset, z };
      }
    } else if (plane === 'XY') {
      const x = snapAxisCoord(point.x, this.currentMaxSize.x);
      const y = snapAxisCoord(point.y, this.currentMaxSize.y);
      if (x !== null && y !== null) {
        coord = { x, y, z: offset };
      }
    } else {
      const y = snapAxisCoord(point.y, this.currentMaxSize.y);
      const z = snapAxisCoord(point.z, this.currentMaxSize.z);
      if (y !== null && z !== null) {
        coord = { x: offset, y, z };
      }
    }

    return coord && isWithinBounds(coord, this.currentMaxSize) ? coord : null;
  }

  private updateHoverVisual(gridCell: GridCoord | null, hitCube: LayerCubeHit | null): void {
    const mat = this.hoverMesh.material as THREE.MeshBasicMaterial;
    if (this.currentTool === 'eraser') {
      const normalAxis = getNormalAxis(this.currentGridState.plane);
      if (
        !hitCube ||
        hitCube.layerId !== this.currentActiveLayerId ||
        hitCube.coord[normalAxis] !== this.currentGridState.offset
      ) {
        this.hoverMesh.visible = false;
        return;
      }
      this.hoverMesh.position.set(
        hitCube.coord.x + 0.5,
        hitCube.coord.y + 0.5,
        hitCube.coord.z + 0.5
      );
      mat.color.setHex(0xff5a5f);
      this.hoverMesh.visible = true;
      return;
    }

    if (this.currentTool === 'pick') {
      if (!hitCube) {
        this.hoverMesh.visible = false;
        return;
      }
      this.hoverMesh.position.set(
        hitCube.coord.x + 0.5,
        hitCube.coord.y + 0.5,
        hitCube.coord.z + 0.5
      );
      mat.color.setHex(0xf2b749);
      this.hoverMesh.visible = true;
      return;
    }

    if (!gridCell) {
      this.hoverMesh.visible = false;
      return;
    }
    this.hoverMesh.position.set(gridCell.x + 0.5, gridCell.y + 0.5, gridCell.z + 0.5);
    mat.color.setHex(this.currentTool === 'bucket' ? 0x5ec269 : 0x4f9bff);
    this.hoverMesh.visible = true;
  }

  setActiveTool(tool: ToolType): void {
    this.currentTool = tool;
    this.hoverMesh.visible = false;
  }

  setProjectSize(size: GridSize): void {
    this.currentMaxSize = { ...size };
    this.rebuildBoundsBox();

    if (this.camera.fov !== DEFAULT_CAMERA_FOV) {
      this.camera.fov = DEFAULT_CAMERA_FOV;
      this.camera.updateProjectionMatrix();
    }
    const cx = size.x / 2;
    const cy = size.y / 2;
    const cz = size.z / 2;
    const maxDim = Math.max(size.x, size.y, size.z);
    if (this.controls) {
      this.controls.target.set(cx, cy, cz);
      this.controls.maxDistance = Math.max(20, maxDim * 4.5);
      this.camera.position.set(cx + maxDim * 1.1, cy + maxDim * 0.9, cz + maxDim * 1.25);
      this.controls.update();
    }
  }

  syncGrid(grid: ActiveGridState, maxSize: GridSize): void {
    this.currentGridState = grid;
    this.currentMaxSize = { ...maxSize };
    this.rebuildGridVisual();
  }

  applyCubeDiff(diffs: readonly CubeDiff[], assetsMap: ReadonlyMap<AssetId, CubeAsset>): void {
    this.cubeMeshManager.applyDiffs(diffs, assetsMap);
  }

  rebuildAllCubes(
    layers: readonly CubeLayer[],
    activeLayerId: LayerId,
    dimInactiveLayers: boolean,
    layerCubes: ReadonlyMap<LayerId, ReadonlyMap<CoordKey, AssetId>>,
    assetsMap: ReadonlyMap<AssetId, CubeAsset>
  ): void {
    this.currentActiveLayerId = activeLayerId;
    this.cubeMeshManager.rebuildAll(layers, activeLayerId, dimInactiveLayers, layerCubes, assetsMap);
  }

  syncLayerStates(
    layers: readonly CubeLayer[],
    activeLayerId: LayerId,
    dimInactiveLayers: boolean,
    assetsMap: ReadonlyMap<AssetId, CubeAsset>
  ): void {
    this.currentActiveLayerId = activeLayerId;
    this.cubeMeshManager.syncLayerStates(layers, activeLayerId, dimInactiveLayers, assetsMap);
  }

  removeLayerMesh(layerId: LayerId): void {
    this.cubeMeshManager.removeLayerBuckets(layerId);
  }

  syncAssetMaterial(asset: CubeAsset): void {
    this.cubeMeshManager.syncAssetMaterial(asset);
  }

  syncAssetGeometry(asset: CubeAsset): void {
    this.cubeMeshManager.syncAssetGeometry(asset);
  }

  removeAssetMesh(assetId: AssetId): void {
    this.cubeMeshManager.removeAssetBuckets(assetId);
  }

  resetSceneForNewProject(): void {
    this.cubeMeshManager.clearAllCubes();
    this.materialRegistry.dispose();
  }

  private rebuildBoundsBox(): void {
    if (this.boundsBoxObj) {
      this.scene.remove(this.boundsBoxObj);
      this.boundsBoxObj.geometry.dispose();
      (this.boundsBoxObj.material as THREE.Material).dispose();
      this.boundsBoxObj = null;
    }

    const { x, y, z } = this.currentMaxSize;
    const boxGeom = new THREE.BoxGeometry(x, y, z);
    const edges = new THREE.EdgesGeometry(boxGeom);
    boxGeom.dispose();
    const mat = new THREE.LineBasicMaterial({ color: 0x3b4252, transparent: true, opacity: 0.7 });
    this.boundsBoxObj = new THREE.LineSegments(edges, mat);
    this.boundsBoxObj.position.set(x / 2, y / 2, z / 2);
    this.scene.add(this.boundsBoxObj);
  }

  private rebuildGridVisual(): void {
    if (this.gridCollider) {
      this.gridGroup.remove(this.gridCollider);
      this.gridCollider.geometry.dispose();
      (this.gridCollider.material as THREE.Material).dispose();
      this.gridCollider = null;
    }
    if (this.gridLineObj) {
      this.gridGroup.remove(this.gridLineObj);
      this.gridLineObj.geometry.dispose();
      (this.gridLineObj.material as THREE.Material).dispose();
      this.gridLineObj = null;
    }
    if (this.gridSliceFrameObj) {
      this.gridGroup.remove(this.gridSliceFrameObj);
      this.gridSliceFrameObj.geometry.dispose();
      (this.gridSliceFrameObj.material as THREE.Material).dispose();
      this.gridSliceFrameObj = null;
    }

    const { plane, offset } = this.currentGridState;
    const [axisU, axisV] = getPlaneAxes(plane);
    const normalAxis = getNormalAxis(plane);
    const sizeU = this.currentMaxSize[axisU];
    const sizeV = this.currentMaxSize[axisV];
    const maxOffset = Math.max(0, this.currentMaxSize[normalAxis] - 1);
    const clampedOffset = Math.min(maxOffset, Math.max(0, offset));

    // Build a 1-unit thick volumetric 3D grid slice spanning [clampedOffset, clampedOffset + 1]
    const vertices: number[] = [];
    const colors: number[] = [];
    const pushPoint = (u: number, v: number, n: number, r: number, g: number, b: number) => {
      if (plane === 'XZ') {
        vertices.push(u, n, v);
      } else if (plane === 'XY') {
        vertices.push(u, v, n);
      } else {
        vertices.push(n, u, v);
      }
      colors.push(r, g, b);
    };
    const pushSegment = (
      u0: number,
      v0: number,
      n0: number,
      u1: number,
      v1: number,
      n1: number,
      r: number,
      g: number,
      b: number
    ) => {
      pushPoint(u0, v0, n0, r, g, b);
      pushPoint(u1, v1, n1, r, g, b);
    };

    // Bottom face (clampedOffset) and top face (clampedOffset + 1) grid lines
    for (let u = 0; u <= sizeU; u += 1) {
      pushSegment(u, 0, clampedOffset, u, sizeV, clampedOffset, 0.45, 0.54, 0.7);
      pushSegment(u, 0, clampedOffset + 1, u, sizeV, clampedOffset + 1, 0.34, 0.41, 0.54);
    }
    for (let v = 0; v <= sizeV; v += 1) {
      pushSegment(0, v, clampedOffset, sizeU, v, clampedOffset, 0.45, 0.54, 0.7);
      pushSegment(0, v, clampedOffset + 1, sizeU, v, clampedOffset + 1, 0.34, 0.41, 0.54);
    }

    // 1-unit depth pillars connecting bottom and top lattice points into 3D voxel cells
    for (let u = 0; u <= sizeU; u += 1) {
      for (let v = 0; v <= sizeV; v += 1) {
        pushSegment(u, v, clampedOffset, u, v, clampedOffset + 1, 0.28, 0.34, 0.45);
      }
    }

    const lineGeom = new THREE.BufferGeometry();
    lineGeom.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    lineGeom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const lineMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.68
    });
    this.gridLineObj = new THREE.LineSegments(lineGeom, lineMat);
    this.gridGroup.add(this.gridLineObj);

    // Highlighted outer frame for the active 1-unit slice volume
    const frameBox =
      plane === 'XZ'
        ? new THREE.BoxGeometry(sizeU, 1, sizeV)
        : plane === 'XY'
          ? new THREE.BoxGeometry(sizeU, sizeV, 1)
          : new THREE.BoxGeometry(1, sizeU, sizeV);
    const frameEdges = new THREE.EdgesGeometry(frameBox);
    frameBox.dispose();
    const frameMat = new THREE.LineBasicMaterial({
      color: 0x6495f9,
      transparent: true,
      opacity: 0.9
    });
    const sliceFrame = new THREE.LineSegments(frameEdges, frameMat);
    if (plane === 'XZ') {
      sliceFrame.position.set(sizeU / 2, clampedOffset + 0.5, sizeV / 2);
    } else if (plane === 'XY') {
      sliceFrame.position.set(sizeU / 2, sizeV / 2, clampedOffset + 0.5);
    } else {
      sliceFrame.position.set(clampedOffset + 0.5, sizeU / 2, sizeV / 2);
    }
    this.gridSliceFrameObj = sliceFrame;
    this.gridGroup.add(sliceFrame);

    // Invisible double-sided plane centered in the 1-unit slice for accurate Brush/Bucket raycasting
    const planeGeom =
      plane === 'YZ'
        ? new THREE.PlaneGeometry(sizeV, sizeU)
        : new THREE.PlaneGeometry(sizeU, sizeV);
    const planeMat = new THREE.MeshBasicMaterial({
      visible: false,
      side: THREE.DoubleSide
    });
    const collider = new THREE.Mesh(planeGeom, planeMat);
    if (plane === 'XZ') {
      collider.rotation.x = -Math.PI / 2;
      collider.position.set(sizeU / 2, clampedOffset + 0.5, sizeV / 2);
    } else if (plane === 'XY') {
      collider.position.set(sizeU / 2, sizeV / 2, clampedOffset + 0.5);
    } else {
      collider.rotation.y = Math.PI / 2;
      collider.position.set(clampedOffset + 0.5, sizeU / 2, sizeV / 2);
    }
    this.gridCollider = collider;
    this.gridGroup.add(collider);
  }

  private handleResize(): void {
    if (!this.renderer) {
      return;
    }
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  private renderFrame(): void {
    if (!this.renderer) {
      return;
    }
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);

    this.renderer.setViewport(0, 0, width, height);
    this.renderer.setScissorTest(false);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);

    this.axisGizmo?.render(this.renderer, this.camera, width, height);
  }

  /**
   * Renders the current cube scene without helper overlays and downscales it to a 64x64 PNG Blob.
   * Returns null if rendering or pixel readback is unavailable so saves still succeed cleanly.
   */
  async captureThumbnail(size: number = PROJECT_THUMBNAIL_SIZE): Promise<Blob | null> {
    if (this.disposed || !this.renderer) {
      return null;
    }
    const srcCanvas = this.renderer.domElement;
    if (srcCanvas.width <= 0 || srcCanvas.height <= 0) {
      return null;
    }

    const prevGridVisible = this.gridGroup.visible;
    const prevBoundsVisible = this.boundsBoxObj?.visible ?? true;
    const prevHoverVisible = this.hoverMesh.visible;

    try {
      this.gridGroup.visible = false;
      if (this.boundsBoxObj) {
        this.boundsBoxObj.visible = false;
      }
      this.hoverMesh.visible = false;

      const width = Math.max(1, this.container.clientWidth);
      const height = Math.max(1, this.container.clientHeight);
      this.renderer.setViewport(0, 0, width, height);
      this.renderer.setScissorTest(false);
      this.renderer.clear();
      this.renderer.render(this.scene, this.camera);

      const offscreen = document.createElement('canvas');
      offscreen.width = size;
      offscreen.height = size;
      const ctx = offscreen.getContext('2d');
      if (!ctx) {
        return null;
      }

      ctx.fillStyle = '#1b1e24';
      ctx.fillRect(0, 0, size, size);

      const cropSize = Math.min(srcCanvas.width, srcCanvas.height);
      const sx = Math.floor((srcCanvas.width - cropSize) / 2);
      const sy = Math.floor((srcCanvas.height - cropSize) / 2);
      ctx.drawImage(srcCanvas, sx, sy, cropSize, cropSize, 0, 0, size, size);

      return await new Promise<Blob | null>((resolve) => {
        offscreen.toBlob((blob) => resolve(blob), 'image/png');
      });
    } catch {
      return null;
    } finally {
      this.gridGroup.visible = prevGridVisible;
      if (this.boundsBoxObj) {
        this.boundsBoxObj.visible = prevBoundsVisible;
      }
      this.hoverMesh.visible = prevHoverVisible;
      // Re-render normal viewport overlay immediately so the user sees no flicker
      if (!this.disposed && this.renderer) {
        this.renderFrame();
      }
    }
  }

  getCameraState(): CameraState {
    const target =
      this.controls?.target ??
      new THREE.Vector3(
        this.currentMaxSize.x / 2,
        this.currentMaxSize.y / 2,
        this.currentMaxSize.z / 2
      );
    return {
      position: { x: this.camera.position.x, y: this.camera.position.y, z: this.camera.position.z },
      target: { x: target.x, y: target.y, z: target.z },
      fov: this.camera.fov
    };
  }

  setCameraState(state: SetCameraInput): void {
    if (state.fov !== undefined && state.fov !== this.camera.fov) {
      this.camera.fov = state.fov;
      this.camera.updateProjectionMatrix();
    }
    this.camera.position.set(state.position.x, state.position.y, state.position.z);
    if (this.controls) {
      this.controls.target.set(state.target.x, state.target.y, state.target.z);
      this.controls.update();
    } else {
      this.camera.lookAt(state.target.x, state.target.y, state.target.z);
    }
    this.camera.updateMatrixWorld();
    if (!this.disposed && this.renderer) {
      this.renderFrame();
    }
  }

  setCameraPreset(preset: CameraPreset): CameraState {
    const cx = this.currentMaxSize.x / 2;
    const cy = this.currentMaxSize.y / 2;
    const cz = this.currentMaxSize.z / 2;
    const d = Math.max(this.currentMaxSize.x, this.currentMaxSize.y, this.currentMaxSize.z, 4);
    const target = { x: cx, y: cy, z: cz };

    let position: { x: number; y: number; z: number };
    switch (preset) {
      case 'isometric':
        position = { x: cx + d * 1.1, y: cy + d * 0.9, z: cz + d * 1.25 };
        break;
      case 'front':
        position = { x: cx, y: cy + d * 0.15, z: cz + d * 1.8 };
        break;
      case 'back':
        position = { x: cx, y: cy + d * 0.15, z: cz - d * 1.8 };
        break;
      case 'left':
        position = { x: cx - d * 1.8, y: cy + d * 0.15, z: cz };
        break;
      case 'right':
        position = { x: cx + d * 1.8, y: cy + d * 0.15, z: cz };
        break;
      case 'top':
        position = { x: cx, y: cy + d * 1.9, z: cz + 0.01 };
        break;
    }

    this.setCameraState({ position, target, fov: DEFAULT_CAMERA_FOV });
    return this.getCameraState();
  }

  frameBounds(options: FrameBoundsOptions): CameraState {
    const aspect =
      this.container.clientWidth > 0 && this.container.clientHeight > 0
        ? this.container.clientWidth / this.container.clientHeight
        : this.camera.aspect || 1;
    const next = computeFrameBoundsCamera({
      min: options.min,
      max: options.max,
      direction: options.direction,
      padding: options.padding,
      fov: this.camera.fov,
      aspect
    });
    if (this.controls) {
      const dist = Math.hypot(
        next.position.x - next.target.x,
        next.position.y - next.target.y,
        next.position.z - next.target.z
      );
      if (dist > this.controls.maxDistance) {
        this.controls.maxDistance = dist * 1.5;
      }
    }
    this.setCameraState(next);
    return this.getCameraState();
  }

  private buildWorldAxesOverlay(): THREE.LineSegments {
    const lenX = Math.max(4, this.currentMaxSize.x + 1);
    const lenY = Math.max(4, this.currentMaxSize.y + 1);
    const lenZ = Math.max(4, this.currentMaxSize.z + 1);
    const positions = new Float32Array([
      0, 0, 0, lenX, 0, 0,
      0, 0, 0, 0, lenY, 0,
      0, 0, 0, 0, 0, lenZ
    ]);
    const colors = new Float32Array([
      0.9, 0.32, 0.32, 0.9, 0.32, 0.32, // X = Red
      0.37, 0.76, 0.41, 0.37, 0.76, 0.41, // Y = Green
      0.31, 0.61, 1.0, 0.31, 0.61, 1.0 // Z = Blue
    ]);
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.LineBasicMaterial({ vertexColors: true });
    const lines = new THREE.LineSegments(geom, mat);
    lines.renderOrder = 3;
    return lines;
  }

  async captureScreenshot(options?: {
    readonly width?: number;
    readonly height?: number;
    readonly includeGrid?: boolean;
    readonly background?: string;
    readonly showAxes?: boolean;
  }): Promise<string | null> {
    if (this.disposed || !this.renderer) {
      return null;
    }
    const srcCanvas = this.renderer.domElement;
    if (srcCanvas.width <= 0 || srcCanvas.height <= 0) {
      return null;
    }

    const outWidth = options?.width ?? 512;
    const outHeight = options?.height ?? 512;
    const includeGrid = options?.includeGrid ?? false;
    const background = options?.background;
    const showAxes = options?.showAxes ?? false;

    const prevGridVisible = this.gridGroup.visible;
    const prevBoundsVisible = this.boundsBoxObj?.visible ?? true;
    const prevHoverVisible = this.hoverMesh.visible;
    const prevBackground = this.scene.background;
    const prevClearAlpha = this.renderer.getClearAlpha();
    let axesOverlay: THREE.LineSegments | null = null;

    try {
      this.controls?.update();
      if (!includeGrid) {
        this.gridGroup.visible = false;
        if (this.boundsBoxObj) {
          this.boundsBoxObj.visible = false;
        }
        this.hoverMesh.visible = false;
      }

      if (background === 'transparent') {
        this.scene.background = null;
        this.renderer.setClearAlpha(0);
      } else if (background !== undefined) {
        this.scene.background = new THREE.Color(background);
        this.renderer.setClearAlpha(1);
      }

      if (showAxes) {
        axesOverlay = this.buildWorldAxesOverlay();
        this.scene.add(axesOverlay);
      }

      const viewWidth = Math.max(1, this.container.clientWidth);
      const viewHeight = Math.max(1, this.container.clientHeight);
      this.renderer.setViewport(0, 0, viewWidth, viewHeight);
      this.renderer.setScissorTest(false);
      this.renderer.clear();
      this.renderer.render(this.scene, this.camera);

      const offscreen = document.createElement('canvas');
      offscreen.width = outWidth;
      offscreen.height = outHeight;
      const ctx = offscreen.getContext('2d');
      if (!ctx) {
        return null;
      }

      if (background === 'transparent') {
        ctx.clearRect(0, 0, outWidth, outHeight);
      } else {
        ctx.fillStyle = background ?? '#1b1e24';
        ctx.fillRect(0, 0, outWidth, outHeight);
      }

      // Fit viewport aspect ratio cleanly into target dimensions (letterbox)
      const srcAspect = srcCanvas.width / srcCanvas.height;
      const dstAspect = outWidth / outHeight;
      let drawW = outWidth;
      let drawH = outHeight;
      let dx = 0;
      let dy = 0;
      if (srcAspect > dstAspect) {
        drawH = outWidth / srcAspect;
        dy = (outHeight - drawH) / 2;
      } else if (srcAspect < dstAspect) {
        drawW = outHeight * srcAspect;
        dx = (outWidth - drawW) / 2;
      }
      ctx.drawImage(srcCanvas, dx, dy, drawW, drawH);

      return offscreen.toDataURL('image/png');
    } catch {
      return null;
    } finally {
      if (axesOverlay) {
        this.scene.remove(axesOverlay);
        axesOverlay.geometry.dispose();
        (axesOverlay.material as THREE.Material).dispose();
      }
      this.scene.background = prevBackground;
      this.renderer.setClearAlpha(prevClearAlpha);
      this.gridGroup.visible = prevGridVisible;
      if (this.boundsBoxObj) {
        this.boundsBoxObj.visible = prevBoundsVisible;
      }
      this.hoverMesh.visible = prevHoverVisible;
      if (!this.disposed && this.renderer) {
        this.renderFrame();
      }
    }
  }

  dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.cleanupEvents?.();
    this.resizeObserver?.disconnect();
    this.controls?.dispose();
    this.axisGizmo?.dispose();
    this.cubeMeshManager.dispose();
    this.materialRegistry.dispose();
    this.hoverMesh.geometry.dispose();
    (this.hoverMesh.material as THREE.Material).dispose();
    if (this.boundsBoxObj) {
      this.boundsBoxObj.geometry.dispose();
      (this.boundsBoxObj.material as THREE.Material).dispose();
    }
    if (this.gridCollider) {
      this.gridCollider.geometry.dispose();
      (this.gridCollider.material as THREE.Material).dispose();
    }
    if (this.gridLineObj) {
      this.gridLineObj.geometry.dispose();
      (this.gridLineObj.material as THREE.Material).dispose();
    }
    if (this.gridSliceFrameObj) {
      this.gridSliceFrameObj.geometry.dispose();
      (this.gridSliceFrameObj.material as THREE.Material).dispose();
    }
    this.renderer?.dispose();
    this.renderer?.domElement.remove();
  }
}
