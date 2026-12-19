import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { EN_DICTIONARY, type UIDictionary } from '../i18n/en.ts';
import type { TextureAssetManager } from '../model/texture-manager.ts';
import {
  cloneAssetKeys,
  parseCoordKey,
  type AssetId,
  type CoordKey,
  type CubeAsset,
  type CubeLayer,
  type GridCoord,
  type GridSize,
  type LayerId,
  type TextureRef
} from '../model/types.ts';

export type GlbExportResult =
  | { readonly ok: true; readonly blob: Blob }
  | { readonly ok: false; readonly errorCode: 'EMPTY_MAP' | 'EXPORT_FAILED'; readonly message: string };

export type GlbTextureLoader = (
  texture: TextureRef,
  textureManager: TextureAssetManager
) => Promise<THREE.Texture>;

async function loadDefaultGlbTexture(
  texture: TextureRef,
  textureManager: TextureAssetManager
): Promise<THREE.Texture> {
  const blob = textureManager.getBlob(texture.id);
  let threeTex: THREE.Texture;

  if (blob && typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(blob);
    threeTex = new THREE.Texture(bitmap);
  } else {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode texture image'));
      el.src = texture.objectUrl;
    });
    threeTex = new THREE.Texture(img);
  }

  threeTex.colorSpace = THREE.SRGBColorSpace;
  threeTex.magFilter = THREE.NearestFilter;
  threeTex.minFilter = THREE.LinearFilter;
  // Preserve alpha channel cleanly across glTF viewers using PNG when source was PNG or WebP
  threeTex.userData = {
    mimeType: texture.mimeType === 'image/jpeg' ? 'image/jpeg' : 'image/png'
  };
  threeTex.needsUpdate = true;
  return threeTex;
}

/**
 * Merges a unit cube BoxGeometry across every coordinate in coords into a single BufferGeometry,
 * keeping each cell (x,y,z) centered at (x+0.5, y+0.5, z+0.5) in Y-up right-handed space (1 cube = 1.0 unit).
 */
export function buildMergedCubesGeometry(coords: readonly GridCoord[]): THREE.BufferGeometry {
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const srcPos = unitBox.getAttribute('position') as THREE.BufferAttribute;
  const srcNorm = unitBox.getAttribute('normal') as THREE.BufferAttribute;
  const srcUv = unitBox.getAttribute('uv') as THREE.BufferAttribute;
  const srcIndex = unitBox.getIndex()!;

  const vertCountPerCube = srcPos.count;
  const indexCountPerCube = srcIndex.count;
  const cubeCount = coords.length;

  const positions = new Float32Array(cubeCount * vertCountPerCube * 3);
  const normals = new Float32Array(cubeCount * vertCountPerCube * 3);
  const uvs = new Float32Array(cubeCount * vertCountPerCube * 2);

  const totalVerts = cubeCount * vertCountPerCube;
  const indices =
    totalVerts <= 65535
      ? new Uint16Array(cubeCount * indexCountPerCube)
      : new Uint32Array(cubeCount * indexCountPerCube);

  const posArray = srcPos.array as Float32Array;
  const normArray = srcNorm.array as Float32Array;
  const uvArray = srcUv.array as Float32Array;
  const idxArray = srcIndex.array;

  for (let c = 0; c < cubeCount; c += 1) {
    const coord = coords[c]!;
    const cx = coord.x + 0.5;
    const cy = coord.y + 0.5;
    const cz = coord.z + 0.5;

    const vBase3 = c * vertCountPerCube * 3;
    const vBase2 = c * vertCountPerCube * 2;
    const vertOffset = c * vertCountPerCube;
    const iBase = c * indexCountPerCube;

    for (let v = 0; v < vertCountPerCube; v += 1) {
      const pOff = v * 3;
      positions[vBase3 + pOff] = posArray[pOff]! + cx;
      positions[vBase3 + pOff + 1] = posArray[pOff + 1]! + cy;
      positions[vBase3 + pOff + 2] = posArray[pOff + 2]! + cz;
    }
    normals.set(normArray, vBase3);
    uvs.set(uvArray, vBase2);

    for (let i = 0; i < indexCountPerCube; i += 1) {
      indices[iBase + i] = idxArray[i]! + vertOffset;
    }
  }

  unitBox.dispose();

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  merged.computeBoundingSphere();
  return merged;
}

export class GlbExporter {
  private readonly dict: UIDictionary;
  private readonly loadTexture: GlbTextureLoader;

  constructor(
    dict: UIDictionary = EN_DICTIONARY,
    loadTexture: GlbTextureLoader = loadDefaultGlbTexture
  ) {
    this.dict = dict;
    this.loadTexture = loadTexture;
  }

  async exportToGlb(
    project: Readonly<{
      maxSize: GridSize;
      layers: readonly CubeLayer[];
      assets: readonly CubeAsset[];
      layerCubes: ReadonlyMap<LayerId, ReadonlyMap<CoordKey, AssetId>>;
    }>,
    textureManager: TextureAssetManager
  ): Promise<GlbExportResult> {
    // Export only visible layers at full asset opacity (no inactive-layer dimming) (R003:FR-005)
    const groupedCoords = new Map<AssetId, GridCoord[]>();
    let totalCubeCount = 0;

    for (const layer of project.layers) {
      if (!layer.visible) {
        continue;
      }
      const cubes = project.layerCubes.get(layer.id);
      if (!cubes) {
        continue;
      }
      for (const [key, assetId] of cubes.entries()) {
        let list = groupedCoords.get(assetId);
        if (!list) {
          list = [];
          groupedCoords.set(assetId, list);
        }
        list.push(parseCoordKey(key));
        totalCubeCount += 1;
      }
    }

    if (totalCubeCount === 0) {
      return {
        ok: false,
        errorCode: 'EMPTY_MAP',
        message: this.dict.errors.glbEmptyMap
      };
    }

    const scene = new THREE.Scene();
    scene.name = 'CubeEditLevel';
    const disposableGeometries: THREE.BufferGeometry[] = [];
    const disposableMaterials: THREE.Material[] = [];
    const disposableTextures: THREE.Texture[] = [];

    try {
      for (const asset of project.assets) {
        const coords = groupedCoords.get(asset.id);
        if (!coords || coords.length === 0) {
          continue;
        }

        const geometry = buildMergedCubesGeometry(coords);
        disposableGeometries.push(geometry);

        let map: THREE.Texture | null = null;
        if (asset.texture) {
          map = await this.loadTexture(asset.texture, textureManager);
          disposableTextures.push(map);
        }

        const isTranslucent = asset.opacity < 100;
        const material = new THREE.MeshStandardMaterial({
          name: asset.name || asset.id,
          color: new THREE.Color(asset.color),
          opacity: asset.opacity / 100,
          transparent: isTranslucent,
          depthWrite: !isTranslucent,
          roughness: 0.7,
          metalness: 0.05,
          map
        });
        const metadata = {
          assetId: asset.id,
          assetName: asset.name,
          keys: cloneAssetKeys(asset.keys)
        };
        geometry.userData = metadata;
        material.userData = metadata;
        disposableMaterials.push(material);

        const mesh = new THREE.Mesh(geometry, material);
        mesh.name = asset.name || asset.id;
        mesh.userData = metadata;
        scene.add(mesh);
      }

      const exporter = new GLTFExporter();
      const buffer = (await exporter.parseAsync(scene, { binary: true })) as ArrayBuffer;
      return {
        ok: true,
        blob: new Blob([buffer], { type: 'model/gltf-binary' })
      };
    } catch (error) {
      const detail = error instanceof Error ? error.message : '';
      return {
        ok: false,
        errorCode: 'EXPORT_FAILED',
        message: detail ? `${this.dict.errors.glbExportFailed} (${detail})` : this.dict.errors.glbExportFailed
      };
    } finally {
      for (const geom of disposableGeometries) {
        geom.dispose();
      }
      for (const mat of disposableMaterials) {
        mat.dispose();
      }
      for (const tex of disposableTextures) {
        const image = tex.image as { close?: () => void } | undefined;
        image?.close?.();
        tex.dispose();
      }
    }
  }
}
