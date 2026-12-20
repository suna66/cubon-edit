import * as THREE from 'three/webgpu';
import type { LayerCubeHit } from '../core/tool-engine.ts';
import {
  DEFAULT_LAYER_ID,
  parseCoordKey,
  type AssetId,
  type AssetShape,
  type CoordKey,
  type CubeAsset,
  type CubeDiff,
  type CubeLayer,
  type GridCoord,
  type LayerId
} from '../model/types.ts';
import {
  computeCellTransformMatrix,
  getAssetMeshData
} from './geometry-factory.ts';
import type { MaterialRegistry } from './material-registry.ts';

interface LayerAssetBucket {
  readonly key: string;
  readonly layerId: LayerId;
  readonly assetId: AssetId;
  mesh: THREE.InstancedMesh;
  capacity: number;
  coords: CoordKey[];
}

interface CubeLocation {
  readonly bucketKey: string;
  readonly instanceId: number;
}

const INITIAL_CAPACITY = 256;

function makeBucketKey(layerId: LayerId, assetId: AssetId): string {
  return `${layerId}|${assetId}`;
}

function makeLocationKey(layerId: LayerId, coordKey: CoordKey): string {
  return `${layerId}|${coordKey}`;
}

function computeRenderOrder(isDimmed: boolean, assetOpacity: number): number {
  // Active opaque (0) -> inactive dimmed (1, depthWrite=false) -> active translucent (2, depthWrite=false)
  if (isDimmed) {
    return 1;
  }
  return assetOpacity < 100 ? 2 : 0;
}

function createSharedGeometry(shape: AssetShape): THREE.BufferGeometry {
  const data = getAssetMeshData(shape);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(data.uvs, 2));
  geom.setIndex(new THREE.BufferAttribute(data.indices, 1));
  geom.computeBoundingSphere();
  return geom;
}

/**
 * Renders placed objects via per-(layerId, assetId) THREE.InstancedMesh with O(1) swap-remove,
 * shared cube/prism geometries, asset-level XYZ rotation around cell center (0,0,0),
 * per-layer visibility, and inactive-layer transparency variants (ADR-0005, ADR-0006, DES-COMP-004).
 */
export class CubeMeshManager {
  private readonly rootGroup = new THREE.Group();
  private readonly cubeGeometry = createSharedGeometry('cube');
  private readonly prismGeometry = createSharedGeometry('prism');
  private readonly buckets = new Map<string, LayerAssetBucket>();
  private readonly coordToLocation = new Map<string, CubeLocation>();
  private readonly meshToBucketKey = new Map<THREE.Object3D, string>();
  private readonly materialRegistry: MaterialRegistry;
  private readonly tempMatrix = new THREE.Matrix4();

  private activeLayerId: LayerId = DEFAULT_LAYER_ID;
  private dimInactiveLayers = true;
  private layerVisibility = new Map<LayerId, boolean>([[DEFAULT_LAYER_ID, true]]);

  constructor(materialRegistry: MaterialRegistry) {
    this.materialRegistry = materialRegistry;
  }

  getGroup(): THREE.Group {
    return this.rootGroup;
  }

  getRaycastTargets(options?: { readonly layerId?: LayerId }): THREE.InstancedMesh[] {
    const targets: THREE.InstancedMesh[] = [];
    for (const bucket of this.buckets.values()) {
      if (bucket.mesh.count <= 0 || !bucket.mesh.visible) {
        continue;
      }
      if (options?.layerId !== undefined && bucket.layerId !== options.layerId) {
        continue;
      }
      targets.push(bucket.mesh);
    }
    return targets;
  }

  resolveHit(object: THREE.Object3D, instanceId: number | undefined): LayerCubeHit | null {
    if (instanceId === undefined) {
      return null;
    }
    const key = this.meshToBucketKey.get(object);
    if (!key) {
      return null;
    }
    const bucket = this.buckets.get(key);
    if (!bucket || instanceId < 0 || instanceId >= bucket.coords.length) {
      return null;
    }
    const coordKey = bucket.coords[instanceId];
    if (!coordKey) {
      return null;
    }
    return {
      layerId: bucket.layerId,
      coord: parseCoordKey(coordKey)
    };
  }

  syncLayerStates(
    layers: readonly CubeLayer[],
    activeLayerId: LayerId,
    dimInactiveLayers: boolean,
    assetsMap: ReadonlyMap<AssetId, CubeAsset>
  ): void {
    this.activeLayerId = activeLayerId;
    this.dimInactiveLayers = dimInactiveLayers;
    this.layerVisibility.clear();
    for (const layer of layers) {
      this.layerVisibility.set(layer.id, layer.visible);
    }

    for (const bucket of this.buckets.values()) {
      const visible = this.layerVisibility.get(bucket.layerId) ?? false;
      bucket.mesh.visible = visible;
      const asset = assetsMap.get(bucket.assetId);
      if (asset) {
        const isDimmed = this.isLayerDimmed(bucket.layerId);
        bucket.mesh.material = this.materialRegistry.getOrCreateMaterial(asset, isDimmed);
        bucket.mesh.renderOrder = computeRenderOrder(isDimmed, asset.opacity);
      }
    }
  }

  syncAssetMaterial(asset: CubeAsset): void {
    const entry = this.materialRegistry.syncAsset(asset);
    for (const bucket of this.buckets.values()) {
      if (bucket.assetId !== asset.id) {
        continue;
      }
      const isDimmed = this.isLayerDimmed(bucket.layerId);
      bucket.mesh.material = isDimmed ? entry.dimmed : entry.normal;
      bucket.mesh.renderOrder = computeRenderOrder(isDimmed, asset.opacity);
    }
  }

  syncAssetGeometry(asset: CubeAsset): void {
    const targetGeometry = this.geometryForShape(asset.shape);
    for (const bucket of this.buckets.values()) {
      if (bucket.assetId !== asset.id) {
        continue;
      }
      if (bucket.mesh.geometry !== targetGeometry) {
        bucket.mesh.geometry = targetGeometry;
      }
      for (let i = 0; i < bucket.coords.length; i += 1) {
        const coord = parseCoordKey(bucket.coords[i]!);
        this.tempMatrix.fromArray(computeCellTransformMatrix(coord, asset.rotation));
        bucket.mesh.setMatrixAt(i, this.tempMatrix);
      }
      bucket.mesh.instanceMatrix.needsUpdate = true;
      bucket.mesh.computeBoundingSphere();
    }
  }

  private geometryForShape(shape: AssetShape): THREE.BufferGeometry {
    return shape === 'prism' ? this.prismGeometry : this.cubeGeometry;
  }

  removeAssetBuckets(assetId: AssetId): void {
    const toRemove: string[] = [];
    for (const bucket of this.buckets.values()) {
      if (bucket.assetId === assetId) {
        toRemove.push(bucket.key);
      }
    }
    for (const key of toRemove) {
      this.destroyBucket(key);
    }
    this.materialRegistry.removeAsset(assetId);
  }

  removeLayerBuckets(layerId: LayerId): void {
    const toRemove: string[] = [];
    for (const bucket of this.buckets.values()) {
      if (bucket.layerId === layerId) {
        toRemove.push(bucket.key);
      }
    }
    for (const key of toRemove) {
      this.destroyBucket(key);
    }
  }

  applyDiffs(
    diffs: readonly CubeDiff[],
    assetsMap: ReadonlyMap<AssetId, CubeAsset>
  ): void {
    const touchedBuckets = new Set<LayerAssetBucket>();

    for (const diff of diffs) {
      if (diff.prevAssetId !== null) {
        this.removeCube(diff.layerId, diff.key, touchedBuckets);
      }
      if (diff.nextAssetId !== null) {
        const asset = assetsMap.get(diff.nextAssetId);
        if (asset) {
          this.addCube(diff.layerId, diff.key, diff.coord, asset, touchedBuckets);
        }
      }
    }

    for (const bucket of touchedBuckets) {
      bucket.mesh.instanceMatrix.needsUpdate = true;
      bucket.mesh.computeBoundingSphere();
    }
  }

  rebuildAll(
    layers: readonly CubeLayer[],
    activeLayerId: LayerId,
    dimInactiveLayers: boolean,
    layerCubes: ReadonlyMap<LayerId, ReadonlyMap<CoordKey, AssetId>>,
    assetsMap: ReadonlyMap<AssetId, CubeAsset>
  ): void {
    this.clearAllCubes();
    this.activeLayerId = activeLayerId;
    this.dimInactiveLayers = dimInactiveLayers;
    this.layerVisibility.clear();
    for (const layer of layers) {
      this.layerVisibility.set(layer.id, layer.visible);
    }

    const touchedBuckets = new Set<LayerAssetBucket>();
    for (const layer of layers) {
      const cubes = layerCubes.get(layer.id);
      if (!cubes) {
        continue;
      }
      for (const [key, assetId] of cubes.entries()) {
        const asset = assetsMap.get(assetId);
        if (!asset) {
          continue;
        }
        this.addCube(layer.id, key, parseCoordKey(key), asset, touchedBuckets);
      }
    }

    for (const bucket of touchedBuckets) {
      bucket.mesh.instanceMatrix.needsUpdate = true;
      bucket.mesh.computeBoundingSphere();
    }
  }

  clearAllCubes(): void {
    for (const bucket of this.buckets.values()) {
      this.meshToBucketKey.delete(bucket.mesh);
      this.rootGroup.remove(bucket.mesh);
      bucket.mesh.dispose();
    }
    this.buckets.clear();
    this.coordToLocation.clear();
  }

  private isLayerDimmed(layerId: LayerId): boolean {
    return this.dimInactiveLayers && layerId !== this.activeLayerId;
  }

  private destroyBucket(key: string): void {
    const bucket = this.buckets.get(key);
    if (!bucket) {
      return;
    }
    for (const coordKey of bucket.coords) {
      this.coordToLocation.delete(makeLocationKey(bucket.layerId, coordKey));
    }
    this.meshToBucketKey.delete(bucket.mesh);
    this.rootGroup.remove(bucket.mesh);
    bucket.mesh.dispose();
    this.buckets.delete(key);
  }

  private addCube(
    layerId: LayerId,
    coordKey: CoordKey,
    coord: GridCoord,
    asset: CubeAsset,
    touchedBuckets: Set<LayerAssetBucket>
  ): void {
    const locKey = makeLocationKey(layerId, coordKey);
    if (this.coordToLocation.has(locKey)) {
      this.removeCube(layerId, coordKey, touchedBuckets);
    }
    const bKey = makeBucketKey(layerId, asset.id);
    let bucket = this.buckets.get(bKey);
    if (!bucket) {
      bucket = this.createBucket(layerId, asset, INITIAL_CAPACITY);
    }
    if (bucket.coords.length >= bucket.capacity) {
      bucket = this.growBucket(asset, bucket);
    }

    const instanceId = bucket.coords.length;
    this.tempMatrix.fromArray(computeCellTransformMatrix(coord, asset.rotation));
    bucket.mesh.setMatrixAt(instanceId, this.tempMatrix);
    bucket.coords.push(coordKey);
    bucket.mesh.count = bucket.coords.length;
    this.coordToLocation.set(locKey, { bucketKey: bKey, instanceId });
    touchedBuckets.add(bucket);
  }

  private removeCube(
    layerId: LayerId,
    coordKey: CoordKey,
    touchedBuckets: Set<LayerAssetBucket>
  ): void {
    const locKey = makeLocationKey(layerId, coordKey);
    const loc = this.coordToLocation.get(locKey);
    if (!loc) {
      return;
    }
    const bucket = this.buckets.get(loc.bucketKey);
    if (!bucket) {
      this.coordToLocation.delete(locKey);
      return;
    }

    const lastIdx = bucket.coords.length - 1;
    if (loc.instanceId !== lastIdx) {
      const lastCoordKey = bucket.coords[lastIdx]!;
      bucket.mesh.getMatrixAt(lastIdx, this.tempMatrix);
      bucket.mesh.setMatrixAt(loc.instanceId, this.tempMatrix);
      bucket.coords[loc.instanceId] = lastCoordKey;
      this.coordToLocation.set(makeLocationKey(layerId, lastCoordKey), {
        bucketKey: loc.bucketKey,
        instanceId: loc.instanceId
      });
    }
    bucket.coords.pop();
    bucket.mesh.count = bucket.coords.length;
    this.coordToLocation.delete(locKey);
    touchedBuckets.add(bucket);
  }

  private createBucket(layerId: LayerId, asset: CubeAsset, capacity: number): LayerAssetBucket {
    const isDimmed = this.isLayerDimmed(layerId);
    const material = this.materialRegistry.getOrCreateMaterial(asset, isDimmed);
    const mesh = new THREE.InstancedMesh(this.geometryForShape(asset.shape), material, capacity);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.visible = this.layerVisibility.get(layerId) ?? true;
    mesh.renderOrder = computeRenderOrder(isDimmed, asset.opacity);
    this.rootGroup.add(mesh);

    const key = makeBucketKey(layerId, asset.id);
    this.meshToBucketKey.set(mesh, key);

    const bucket: LayerAssetBucket = { key, layerId, assetId: asset.id, mesh, capacity, coords: [] };
    this.buckets.set(key, bucket);
    return bucket;
  }

  private growBucket(asset: CubeAsset, oldBucket: LayerAssetBucket): LayerAssetBucket {
    const newCapacity = oldBucket.capacity * 2;
    const isDimmed = this.isLayerDimmed(oldBucket.layerId);
    const material = this.materialRegistry.getOrCreateMaterial(asset, isDimmed);
    const newMesh = new THREE.InstancedMesh(
      this.geometryForShape(asset.shape),
      material,
      newCapacity
    );
    newMesh.count = oldBucket.coords.length;
    newMesh.frustumCulled = false;
    newMesh.visible = this.layerVisibility.get(oldBucket.layerId) ?? true;
    newMesh.renderOrder = computeRenderOrder(isDimmed, asset.opacity);

    for (let i = 0; i < oldBucket.coords.length; i += 1) {
      oldBucket.mesh.getMatrixAt(i, this.tempMatrix);
      newMesh.setMatrixAt(i, this.tempMatrix);
    }
    newMesh.instanceMatrix.needsUpdate = true;
    newMesh.computeBoundingSphere();

    this.meshToBucketKey.delete(oldBucket.mesh);
    this.rootGroup.remove(oldBucket.mesh);
    oldBucket.mesh.dispose();

    this.rootGroup.add(newMesh);
    this.meshToBucketKey.set(newMesh, oldBucket.key);
    oldBucket.mesh = newMesh;
    oldBucket.capacity = newCapacity;
    return oldBucket;
  }

  dispose(): void {
    this.clearAllCubes();
    this.cubeGeometry.dispose();
    this.prismGeometry.dispose();
  }
}
