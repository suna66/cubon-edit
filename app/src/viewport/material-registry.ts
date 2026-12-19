import * as THREE from 'three/webgpu';
import {
  INACTIVE_LAYER_OPACITY_FACTOR,
  type AssetId,
  type CubeAsset,
  type TextureRef
} from '../model/types.ts';

interface MaterialEntry {
  readonly normal: THREE.MeshStandardMaterial;
  readonly dimmed: THREE.MeshStandardMaterial;
  textureId: string | null;
}

/**
 * Maintains two shared MeshStandardMaterial variants per CubeAsset:
 * - normal: asset's configured opacity
 * - dimmed: inactive-layer overlay opacity (60% transparent = opacity * 0.4, depthWrite: false)
 * Never mutates CubeAsset.opacity itself (ADR-0005, R003:FR-002).
 */
export class MaterialRegistry {
  private readonly entries = new Map<AssetId, MaterialEntry>();
  private readonly textures = new Map<string, THREE.Texture>();
  private readonly loader = new THREE.TextureLoader();

  getOrCreateMaterial(asset: CubeAsset, dimmed = false): THREE.MeshStandardMaterial {
    let entry = this.entries.get(asset.id);
    if (!entry) {
      const normal = new THREE.MeshStandardMaterial({
        color: new THREE.Color(asset.color),
        roughness: 0.75,
        metalness: 0.05
      });
      const dimmedMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(asset.color),
        roughness: 0.75,
        metalness: 0.05,
        transparent: true,
        depthWrite: false
      });
      entry = { normal, dimmed: dimmedMat, textureId: null };
      this.entries.set(asset.id, entry);
      this.applyAssetToEntry(entry, asset);
    }
    return dimmed ? entry.dimmed : entry.normal;
  }

  syncAsset(asset: CubeAsset): MaterialEntry {
    let entry = this.entries.get(asset.id);
    if (!entry) {
      this.getOrCreateMaterial(asset, false);
      entry = this.entries.get(asset.id)!;
    } else {
      this.applyAssetToEntry(entry, asset);
    }
    return entry;
  }

  removeAsset(assetId: AssetId): void {
    const entry = this.entries.get(assetId);
    if (!entry) {
      return;
    }
    entry.normal.dispose();
    entry.dimmed.dispose();
    this.entries.delete(assetId);
  }

  private applyAssetToEntry(entry: MaterialEntry, asset: CubeAsset): void {
    const { normal, dimmed } = entry;
    const opacityNorm = Math.min(1, Math.max(0, asset.opacity / 100));
    const isTransparent = opacityNorm < 1;

    normal.color.set(asset.color);
    const prevTransparent = normal.transparent;
    normal.opacity = opacityNorm;
    normal.transparent = isTransparent;
    normal.depthWrite = !isTransparent;

    dimmed.color.set(asset.color);
    dimmed.opacity = opacityNorm * INACTIVE_LAYER_OPACITY_FACTOR;
    dimmed.transparent = true;
    dimmed.depthWrite = false;

    const nextTextureId = asset.texture?.id ?? null;
    if (entry.textureId !== nextTextureId) {
      entry.textureId = nextTextureId;
      const map = asset.texture ? this.getOrLoadTexture(asset.texture, entry) : null;
      normal.map = map;
      dimmed.map = map;
      normal.needsUpdate = true;
      dimmed.needsUpdate = true;
    } else if (prevTransparent !== isTransparent) {
      normal.needsUpdate = true;
    }
  }

  private getOrLoadTexture(ref: TextureRef, entry: MaterialEntry): THREE.Texture {
    const cached = this.textures.get(ref.id);
    if (cached) {
      return cached;
    }
    const tex = this.loader.load(ref.objectUrl, () => {
      entry.normal.needsUpdate = true;
      entry.dimmed.needsUpdate = true;
    });
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    this.textures.set(ref.id, tex);
    return tex;
  }

  dispose(): void {
    for (const entry of this.entries.values()) {
      entry.normal.dispose();
      entry.dimmed.dispose();
    }
    this.entries.clear();
    for (const tex of this.textures.values()) {
      tex.dispose();
    }
    this.textures.clear();
  }
}
