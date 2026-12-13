import * as THREE from 'three/webgpu';
import {
  parseCoordKey,
  type AssetId,
  type CoordKey,
  type CubeAsset,
  type CubeDiff,
  type GridCoord
} from '../model/types.ts';
import type { MaterialRegistry } from './material-registry.ts';

interface AssetMeshBucket {
  mesh: THREE.InstancedMesh;
  capacity: number;
  coords: CoordKey[];
}

interface CubeLocation {
  readonly assetId: AssetId;
  readonly instanceId: number;
}

const INITIAL_CAPACITY = 256;

/**
 * Renders placed cubes via per-asset THREE.InstancedMesh with O(1) swap-remove
 * and separate renderOrder for transparent assets (ADR-0002, DES-COMP-004).
 */
export class CubeMeshManager {
  private readonly rootGroup = new THREE.Group();
  private readonly geometry = new THREE.BoxGeometry(1, 1, 1);
  private readonly buckets = new Map<AssetId, AssetMeshBucket>();
  private readonly coordToLocation = new Map<CoordKey, CubeLocation>();
  private readonly meshToAssetId = new Map<THREE.Object3D, AssetId>();
  private readonly materialRegistry: MaterialRegistry;
  private readonly tempMatrix = new THREE.Matrix4();

  constructor(materialRegistry: MaterialRegistry) {
    this.materialRegistry = materialRegistry;
  }

  getGroup(): THREE.Group {
    return this.rootGroup;
  }

  getRaycastTargets(): THREE.InstancedMesh[] {
    const targets: THREE.InstancedMesh[] = [];
    for (const bucket of this.buckets.values()) {
      if (bucket.mesh.count > 0) {
        targets.push(bucket.mesh);
      }
    }
    return targets;
  }

  resolveHitCoord(object: THREE.Object3D, instanceId: number | undefined): GridCoord | null {
    if (instanceId === undefined) {
      return null;
    }
    const assetId = this.meshToAssetId.get(object);
    if (!assetId) {
      return null;
    }
    const bucket = this.buckets.get(assetId);
    if (!bucket || instanceId < 0 || instanceId >= bucket.coords.length) {
      return null;
    }
    const key = bucket.coords[instanceId];
    return key ? parseCoordKey(key) : null;
  }

  syncAssetMaterial(asset: CubeAsset): void {
    const material = this.materialRegistry.syncAsset(asset);
    const bucket = this.buckets.get(asset.id);
    if (bucket) {
      bucket.mesh.material = material;
      bucket.mesh.renderOrder = asset.opacity < 100 ? 1 : 0;
    }
  }

  removeAssetBucket(assetId: AssetId): void {
    const bucket = this.buckets.get(assetId);
    if (bucket) {
      for (const key of bucket.coords) {
        this.coordToLocation.delete(key);
      }
      this.meshToAssetId.delete(bucket.mesh);
      this.rootGroup.remove(bucket.mesh);
      bucket.mesh.dispose();
      this.buckets.delete(assetId);
    }
    this.materialRegistry.removeAsset(assetId);
  }

  applyDiffs(
    diffs: readonly CubeDiff[],
    assetsMap: ReadonlyMap<AssetId, CubeAsset>
  ): void {
    const touchedBuckets = new Set<AssetMeshBucket>();

    for (const diff of diffs) {
      if (diff.prevAssetId !== null) {
        this.removeCube(diff.key, touchedBuckets);
      }
      if (diff.nextAssetId !== null) {
        const asset = assetsMap.get(diff.nextAssetId);
        if (asset) {
          this.addCube(diff.key, diff.coord, asset, touchedBuckets);
        }
      }
    }

    for (const bucket of touchedBuckets) {
      bucket.mesh.instanceMatrix.needsUpdate = true;
      bucket.mesh.computeBoundingSphere();
    }
  }

  rebuildAll(
    cubes: ReadonlyMap<CoordKey, AssetId>,
    assetsMap: ReadonlyMap<AssetId, CubeAsset>
  ): void {
    this.clearAllCubes();
    const touchedBuckets = new Set<AssetMeshBucket>();

    for (const [key, assetId] of cubes.entries()) {
      const asset = assetsMap.get(assetId);
      if (!asset) {
        continue;
      }
      const coord = parseCoordKey(key);
      this.addCube(key, coord, asset, touchedBuckets);
    }

    for (const bucket of touchedBuckets) {
      bucket.mesh.instanceMatrix.needsUpdate = true;
      bucket.mesh.computeBoundingSphere();
    }
  }

  clearAllCubes(): void {
    for (const bucket of this.buckets.values()) {
      this.meshToAssetId.delete(bucket.mesh);
      this.rootGroup.remove(bucket.mesh);
      bucket.mesh.dispose();
    }
    this.buckets.clear();
    this.coordToLocation.clear();
  }

  private addCube(
    key: CoordKey,
    coord: GridCoord,
    asset: CubeAsset,
    touchedBuckets: Set<AssetMeshBucket>
  ): void {
    if (this.coordToLocation.has(key)) {
      this.removeCube(key, touchedBuckets);
    }
    let bucket = this.buckets.get(asset.id);
    if (!bucket) {
      bucket = this.createBucket(asset, INITIAL_CAPACITY);
    }
    if (bucket.coords.length >= bucket.capacity) {
      bucket = this.growBucket(asset, bucket);
    }

    const instanceId = bucket.coords.length;
    this.tempMatrix.makeTranslation(coord.x + 0.5, coord.y + 0.5, coord.z + 0.5);
    bucket.mesh.setMatrixAt(instanceId, this.tempMatrix);
    bucket.coords.push(key);
    bucket.mesh.count = bucket.coords.length;
    this.coordToLocation.set(key, { assetId: asset.id, instanceId });
    touchedBuckets.add(bucket);
  }

  private removeCube(key: CoordKey, touchedBuckets: Set<AssetMeshBucket>): void {
    const loc = this.coordToLocation.get(key);
    if (!loc) {
      return;
    }
    const bucket = this.buckets.get(loc.assetId);
    if (!bucket) {
      this.coordToLocation.delete(key);
      return;
    }

    const lastIdx = bucket.coords.length - 1;
    if (loc.instanceId !== lastIdx) {
      const lastKey = bucket.coords[lastIdx]!;
      bucket.mesh.getMatrixAt(lastIdx, this.tempMatrix);
      bucket.mesh.setMatrixAt(loc.instanceId, this.tempMatrix);
      bucket.coords[loc.instanceId] = lastKey;
      this.coordToLocation.set(lastKey, { assetId: loc.assetId, instanceId: loc.instanceId });
    }
    bucket.coords.pop();
    bucket.mesh.count = bucket.coords.length;
    this.coordToLocation.delete(key);
    touchedBuckets.add(bucket);
  }

  private createBucket(asset: CubeAsset, capacity: number): AssetMeshBucket {
    const material = this.materialRegistry.getOrCreateMaterial(asset);
    const mesh = new THREE.InstancedMesh(this.geometry, material, capacity);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.renderOrder = asset.opacity < 100 ? 1 : 0;
    this.rootGroup.add(mesh);
    this.meshToAssetId.set(mesh, asset.id);

    const bucket: AssetMeshBucket = { mesh, capacity, coords: [] };
    this.buckets.set(asset.id, bucket);
    return bucket;
  }

  private growBucket(asset: CubeAsset, oldBucket: AssetMeshBucket): AssetMeshBucket {
    const newCapacity = oldBucket.capacity * 2;
    const material = this.materialRegistry.getOrCreateMaterial(asset);
    const newMesh = new THREE.InstancedMesh(this.geometry, material, newCapacity);
    newMesh.count = oldBucket.coords.length;
    newMesh.frustumCulled = false;
    newMesh.renderOrder = asset.opacity < 100 ? 1 : 0;

    for (let i = 0; i < oldBucket.coords.length; i += 1) {
      oldBucket.mesh.getMatrixAt(i, this.tempMatrix);
      newMesh.setMatrixAt(i, this.tempMatrix);
    }
    newMesh.instanceMatrix.needsUpdate = true;
    newMesh.computeBoundingSphere();

    this.meshToAssetId.delete(oldBucket.mesh);
    this.rootGroup.remove(oldBucket.mesh);
    oldBucket.mesh.dispose();

    this.rootGroup.add(newMesh);
    this.meshToAssetId.set(newMesh, asset.id);
    oldBucket.mesh = newMesh;
    oldBucket.capacity = newCapacity;
    return oldBucket;
  }

  dispose(): void {
    this.clearAllCubes();
    this.geometry.dispose();
  }
}
