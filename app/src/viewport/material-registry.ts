import * as THREE from 'three/webgpu';
import type { AssetId, CubeAsset, TextureRef } from '../model/types.ts';

interface MaterialEntry {
  readonly material: THREE.MeshStandardMaterial;
  textureId: string | null;
}

/**
 * Maintains one shared MeshStandardMaterial per CubeAsset and caches loaded THREE.Texture objects.
 */
export class MaterialRegistry {
  private readonly entries = new Map<AssetId, MaterialEntry>();
  private readonly textures = new Map<string, THREE.Texture>();
  private readonly loader = new THREE.TextureLoader();

  getOrCreateMaterial(asset: CubeAsset): THREE.MeshStandardMaterial {
    const existing = this.entries.get(asset.id);
    if (existing) {
      return existing.material;
    }
    const material = new THREE.MeshStandardMaterial({
      color: new THREE.Color(asset.color),
      roughness: 0.75,
      metalness: 0.05
    });
    const entry: MaterialEntry = { material, textureId: null };
    this.entries.set(asset.id, entry);
    this.applyAssetToEntry(entry, asset);
    return material;
  }

  syncAsset(asset: CubeAsset): THREE.MeshStandardMaterial {
    const existing = this.entries.get(asset.id);
    if (!existing) {
      return this.getOrCreateMaterial(asset);
    }
    this.applyAssetToEntry(existing, asset);
    return existing.material;
  }

  removeAsset(assetId: AssetId): void {
    const entry = this.entries.get(assetId);
    if (!entry) {
      return;
    }
    entry.material.dispose();
    this.entries.delete(assetId);
  }

  private applyAssetToEntry(entry: MaterialEntry, asset: CubeAsset): void {
    const { material } = entry;
    material.color.set(asset.color);
    const opacityNorm = Math.min(1, Math.max(0, asset.opacity / 100));
    const isTransparent = opacityNorm < 1;

    const prevTransparent = material.transparent;
    material.opacity = opacityNorm;
    material.transparent = isTransparent;
    material.depthWrite = !isTransparent;

    const nextTextureId = asset.texture?.id ?? null;
    if (entry.textureId !== nextTextureId) {
      entry.textureId = nextTextureId;
      if (asset.texture) {
        material.map = this.getOrLoadTexture(asset.texture, material);
      } else {
        material.map = null;
      }
      material.needsUpdate = true;
    } else if (prevTransparent !== isTransparent) {
      material.needsUpdate = true;
    }
  }

  private getOrLoadTexture(ref: TextureRef, targetMaterial: THREE.MeshStandardMaterial): THREE.Texture {
    const cached = this.textures.get(ref.id);
    if (cached) {
      return cached;
    }
    const tex = this.loader.load(ref.objectUrl, () => {
      targetMaterial.needsUpdate = true;
    });
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    this.textures.set(ref.id, tex);
    return tex;
  }

  dispose(): void {
    for (const entry of this.entries.values()) {
      entry.material.dispose();
    }
    this.entries.clear();
    for (const tex of this.textures.values()) {
      tex.dispose();
    }
    this.textures.clear();
  }
}
