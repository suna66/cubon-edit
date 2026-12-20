import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { EN_DICTIONARY, type UIDictionary } from '../i18n/en.ts';
import type { TextureAssetManager } from '../model/texture-manager.ts';
import {
  cloneAssetKeys,
  createDefaultAssetRotation,
  DEFAULT_ASSET_SHAPE,
  parseCoordKey,
  type AssetId,
  type AssetRotation,
  type AssetShape,
  type CoordKey,
  type CubeAsset,
  type CubeLayer,
  type GridCoord,
  type GridSize,
  type LayerId,
  type TextureRef
} from '../model/types.ts';
import {
  computeCellTransformMatrix,
  getAssetMeshData
} from '../viewport/geometry-factory.ts';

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
 * Merges a unit cube or triangular prism mesh across every coordinate in coords into a single
 * BufferGeometry, applying asset rotation around cell center (0,0,0) in Euler 'XYZ' order
 * and translating each cell (x,y,z) to (x+0.5, y+0.5, z+0.5) (Y-up right-handed, 1 cell = 1.0 unit).
 */
export function buildMergedCubesGeometry(
  coords: readonly GridCoord[],
  shape: AssetShape = DEFAULT_ASSET_SHAPE,
  rotation: AssetRotation = createDefaultAssetRotation()
): THREE.BufferGeometry {
  const src = getAssetMeshData(shape);
  const vertCountPerItem = src.positions.length / 3;
  const indexCountPerItem = src.indices.length;
  const itemCount = coords.length;

  const positions = new Float32Array(itemCount * vertCountPerItem * 3);
  const normals = new Float32Array(itemCount * vertCountPerItem * 3);
  const uvs = new Float32Array(itemCount * vertCountPerItem * 2);

  const totalVerts = itemCount * vertCountPerItem;
  const indices =
    totalVerts <= 65535
      ? new Uint16Array(itemCount * indexCountPerItem)
      : new Uint32Array(itemCount * indexCountPerItem);

  const posArray = src.positions;
  const normArray = src.normals;
  const uvArray = src.uvs;
  const idxArray = src.indices;

  // Compute rotation submatrix once (identical across all instances of this asset)
  const sampleMat = computeCellTransformMatrix({ x: 0, y: 0, z: 0 }, rotation);
  const m0 = sampleMat[0]!;
  const m1 = sampleMat[1]!;
  const m2 = sampleMat[2]!;
  const m4 = sampleMat[4]!;
  const m5 = sampleMat[5]!;
  const m6 = sampleMat[6]!;
  const m8 = sampleMat[8]!;
  const m9 = sampleMat[9]!;
  const m10 = sampleMat[10]!;

  for (let c = 0; c < itemCount; c += 1) {
    const coord = coords[c]!;
    const cx = coord.x + 0.5;
    const cy = coord.y + 0.5;
    const cz = coord.z + 0.5;

    const vBase3 = c * vertCountPerItem * 3;
    const vBase2 = c * vertCountPerItem * 2;
    const vertOffset = c * vertCountPerItem;
    const iBase = c * indexCountPerItem;

    for (let v = 0; v < vertCountPerItem; v += 1) {
      const pOff = v * 3;
      const px = posArray[pOff]!;
      const py = posArray[pOff + 1]!;
      const pz = posArray[pOff + 2]!;
      positions[vBase3 + pOff] = m0 * px + m4 * py + m8 * pz + cx;
      positions[vBase3 + pOff + 1] = m1 * px + m5 * py + m9 * pz + cy;
      positions[vBase3 + pOff + 2] = m2 * px + m6 * py + m10 * pz + cz;

      const nx = normArray[pOff]!;
      const ny = normArray[pOff + 1]!;
      const nz = normArray[pOff + 2]!;
      normals[vBase3 + pOff] = m0 * nx + m4 * ny + m8 * nz;
      normals[vBase3 + pOff + 1] = m1 * nx + m5 * ny + m9 * nz;
      normals[vBase3 + pOff + 2] = m2 * nx + m6 * ny + m10 * nz;
    }
    uvs.set(uvArray, vBase2);

    for (let i = 0; i < indexCountPerItem; i += 1) {
      indices[iBase + i] = idxArray[i]! + vertOffset;
    }
  }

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

        const geometry = buildMergedCubesGeometry(coords, asset.shape, asset.rotation);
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
