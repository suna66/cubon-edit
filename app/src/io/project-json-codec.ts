import { EN_DICTIONARY, type UIDictionary } from '../i18n/en.ts';
import type { TextureAssetManager } from '../model/texture-manager.ts';
import {
  DEFAULT_PROJECT_NAME,
  MAX_TEXTURE_BYTES,
  PROJECT_SCHEMA_VERSION,
  type AssetId,
  type CoordKey,
  type CubeAsset,
  type CubeLayer,
  type ExportedTexture,
  type GridSize,
  type LayerId,
  type ProjectExportJsonV2,
  type TextureRef
} from '../model/types.ts';
import {
  buildCubeAssetListForSerialization,
  isPlainRecord,
  serializeLayerCubesArray,
  serializeLayersArray,
  validateCommonProjectPayload
} from './project-schema.ts';

export interface JsonExportOptions {
  readonly embedTextures: boolean;
}

export type JsonImportErrorCode =
  | 'INVALID_JSON'
  | 'UNSUPPORTED_SCHEMA_VERSION'
  | 'INVALID_STRUCTURE'
  | 'INVALID_DIMENSIONS'
  | 'INVALID_ASSET'
  | 'INVALID_CUBE_REF'
  | 'INVALID_TEXTURE';

export type JsonImportResult =
  | {
      readonly ok: true;
      readonly projectName: string;
      readonly maxSize: GridSize;
      readonly layers: readonly CubeLayer[];
      readonly assets: readonly CubeAsset[];
      readonly layerCubes: ReadonlyMap<LayerId, ReadonlyMap<CoordKey, AssetId>>;
      readonly missingTextureFileNames: readonly string[];
    }
  | {
      readonly ok: false;
      readonly errorCode: JsonImportErrorCode;
      readonly message: string;
    };

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    chunks.push(String.fromCharCode(...slice));
  }
  return btoa(chunks.join(''));
}

export function base64ToUint8Array(base64: string): Uint8Array | null {
  const cleaned = base64.replace(/\s+/g, '');
  if (cleaned.length === 0) {
    return null;
  }
  try {
    const binary = atob(cleaned);
    if (binary.length > MAX_TEXTURE_BYTES) {
      return null;
    }
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

export class ProjectJsonCodec {
  private readonly dict: UIDictionary;

  constructor(dict: UIDictionary = EN_DICTIONARY) {
    this.dict = dict;
  }

  async serialize(
    project: Readonly<{
      projectName: string;
      maxSize: GridSize;
      layers: readonly CubeLayer[];
      assets: readonly CubeAsset[];
      layerCubes: ReadonlyMap<LayerId, ReadonlyMap<CoordKey, AssetId>>;
    }>,
    textureManager: TextureAssetManager,
    options: JsonExportOptions
  ): Promise<string> {
    const serializedAssets = await buildCubeAssetListForSerialization<ExportedTexture>(
      project.assets,
      async (asset) => {
        if (!asset.texture) {
          return null;
        }
        if (!options.embedTextures) {
          return { fileName: asset.texture.fileName };
        }
        const blob = textureManager.getBlob(asset.texture.id);
        if (!blob) {
          return { fileName: asset.texture.fileName };
        }
        const bytes = new Uint8Array(await blob.arrayBuffer());
        return {
          fileName: asset.texture.fileName,
          mimeType: asset.texture.mimeType,
          dataBase64: uint8ArrayToBase64(bytes)
        };
      }
    );

    const payload: ProjectExportJsonV2 = {
      schemaVersion: PROJECT_SCHEMA_VERSION,
      projectName: project.projectName.trim() || DEFAULT_PROJECT_NAME,
      maxSize: { ...project.maxSize },
      layers: serializeLayersArray(project.layers),
      assets: serializedAssets,
      cubes: serializeLayerCubesArray(project.layers, project.layerCubes)
    };

    return JSON.stringify(payload, null, 2);
  }

  async parseAndValidate(
    rawJsonText: string,
    fallbackProjectName: string,
    textureManager: TextureAssetManager
  ): Promise<JsonImportResult> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawJsonText);
    } catch {
      return {
        ok: false,
        errorCode: 'INVALID_JSON',
        message: this.dict.errors.jsonInvalidSyntax
      };
    }

    const baseResult = validateCommonProjectPayload(parsed);
    if (!baseResult.ok) {
      return {
        ok: false,
        errorCode: baseResult.errorCode,
        message: this.errorMessageForCode(baseResult.errorCode)
      };
    }

    const rootRecord = parsed as Record<string, unknown>;
    const rawProjectName =
      typeof rootRecord.projectName === 'string' && rootRecord.projectName.trim().length > 0
        ? rootRecord.projectName.trim()
        : fallbackProjectName.trim() || DEFAULT_PROJECT_NAME;

    const createdTextures: TextureRef[] = [];
    const rollbackTextures = () => {
      for (const tex of createdTextures) {
        textureManager.discardIfUnused(tex);
      }
    };

    const assets: CubeAsset[] = [];
    const missingTextureFileNames: string[] = [];

    for (const rawAsset of baseResult.rawAssets) {
      let resolvedTexture: TextureRef | null = null;
      const rawTex = rawAsset.rawTexture;

      if (rawTex !== null) {
        if (!isPlainRecord(rawTex) || typeof rawTex.fileName !== 'string' || !rawTex.fileName.trim()) {
          rollbackTextures();
          return {
            ok: false,
            errorCode: 'INVALID_TEXTURE',
            message: this.dict.errors.jsonInvalidTexture
          };
        }

        const fileName = rawTex.fileName.trim();
        if (rawTex.dataBase64 === undefined) {
          // Filename-only export: restore as solid color and record warning (R002:FR-007)
          missingTextureFileNames.push(fileName);
        } else if (typeof rawTex.dataBase64 === 'string') {
          const bytes = base64ToUint8Array(rawTex.dataBase64);
          if (!bytes) {
            rollbackTextures();
            return {
              ok: false,
              errorCode: 'INVALID_TEXTURE',
              message: this.dict.errors.jsonInvalidTexture
            };
          }
          const copy = new Uint8Array(bytes.byteLength);
          copy.set(bytes);
          const blob = new Blob([copy.buffer]);
          const uploadResult = await textureManager.loadFromBlob(blob, fileName);
          if (!uploadResult.ok) {
            rollbackTextures();
            return {
              ok: false,
              errorCode: 'INVALID_TEXTURE',
              message: `${this.dict.errors.jsonInvalidTexture} (${uploadResult.message})`
            };
          }
          createdTextures.push(uploadResult.texture);
          resolvedTexture = uploadResult.texture;
        } else {
          rollbackTextures();
          return {
            ok: false,
            errorCode: 'INVALID_TEXTURE',
            message: this.dict.errors.jsonInvalidTexture
          };
        }
      }

      assets.push({
        id: rawAsset.id,
        name: rawAsset.name,
        color: rawAsset.color,
        opacity: rawAsset.opacity,
        texture: resolvedTexture,
        keys: rawAsset.keys,
        shape: rawAsset.shape,
        rotation: rawAsset.rotation
      });
    }

    return {
      ok: true,
      projectName: rawProjectName,
      maxSize: baseResult.maxSize,
      layers: baseResult.layers,
      assets,
      layerCubes: baseResult.layerCubes,
      missingTextureFileNames
    };
  }

  private errorMessageForCode(
    code:
      | 'UNSUPPORTED_SCHEMA_VERSION'
      | 'INVALID_STRUCTURE'
      | 'INVALID_DIMENSIONS'
      | 'INVALID_ASSET'
      | 'INVALID_CUBE_REF'
  ): string {
    switch (code) {
      case 'UNSUPPORTED_SCHEMA_VERSION':
        return this.dict.errors.jsonUnsupportedVersion;
      case 'INVALID_STRUCTURE':
        return this.dict.errors.jsonInvalidStructure;
      case 'INVALID_DIMENSIONS':
        return this.dict.errors.jsonInvalidDimensions;
      case 'INVALID_ASSET':
        return this.dict.errors.jsonInvalidAsset;
      case 'INVALID_CUBE_REF':
        return this.dict.errors.jsonInvalidCubeRef;
    }
  }
}
