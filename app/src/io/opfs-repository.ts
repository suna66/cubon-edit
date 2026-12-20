import { EN_DICTIONARY, type UIDictionary } from '../i18n/en.ts';
import type { TextureAssetManager } from '../model/texture-manager.ts';
import {
  DEFAULT_PROJECT_NAME,
  PROJECT_SCHEMA_VERSION,
  type AssetId,
  type CoordKey,
  type CubeAsset,
  type CubeLayer,
  type GridSize,
  type LayerId,
  type LoadedProjectInput,
  type OpfsProjectDocument,
  type OpfsTextureEntry,
  type ProjectSummary,
  type TextureRef
} from '../model/types.ts';
import {
  buildCubeAssetListForSerialization,
  isPlainRecord,
  isSupportedTextureMime,
  serializeLayerCubesArray,
  serializeLayersArray,
  validateCommonProjectPayload
} from './project-schema.ts';

export interface OpfsWritableStreamLike {
  write(data: Blob | Uint8Array | string): Promise<void>;
  close(): Promise<void>;
}

export interface OpfsFileHandleLike {
  readonly kind: 'file';
  readonly name: string;
  getFile(): Promise<File | Blob>;
  createWritable(): Promise<OpfsWritableStreamLike>;
}

export interface OpfsDirectoryHandleLike {
  readonly kind: 'directory';
  readonly name: string;
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<OpfsDirectoryHandleLike>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<OpfsFileHandleLike>;
  removeEntry(name: string, options?: { recursive?: boolean }): Promise<void>;
  entries(): AsyncIterableIterator<[string, OpfsDirectoryHandleLike | OpfsFileHandleLike]>;
}

export interface OpfsRepositoryEnvironment {
  readonly getRootDirectory?: () => Promise<OpfsDirectoryHandleLike>;
  readonly createObjectUrl?: (blob: Blob) => string;
  readonly revokeObjectUrl?: (url: string) => void;
}

export interface OpfsSaveInput {
  readonly id: string;
  readonly name: string;
  readonly maxSize: GridSize;
  readonly layers: readonly CubeLayer[];
  readonly assets: readonly CubeAsset[];
  readonly layerCubes: ReadonlyMap<LayerId, ReadonlyMap<CoordKey, AssetId>>;
  readonly thumbnailBlob: Blob | null;
}

const PROJECTS_DIR = 'projects';
const TEXTURES_DIR = 'textures';
const PROJECT_JSON_FILE = 'project.json';
const THUMBNAIL_FILE = 'thumbnail.png';
const SAFE_PROJECT_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

function sanitizeStorageFileName(index: number, originalName: string): string {
  const safeBase = originalName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64) || 'texture';
  return `${index}_${safeBase}`;
}

async function writeFileAtomically(
  dir: OpfsDirectoryHandleLike,
  fileName: string,
  data: Blob | Uint8Array | string
): Promise<void> {
  const fileHandle = await dir.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(data);
  await writable.close();
}

export function generateProjectId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export class OpfsProjectRepository {
  private readonly env: OpfsRepositoryEnvironment;
  private readonly dict: UIDictionary;

  constructor(env: OpfsRepositoryEnvironment = {}, dict: UIDictionary = EN_DICTIONARY) {
    this.env = env;
    this.dict = dict;
  }

  private async resolveRoot(): Promise<OpfsDirectoryHandleLike> {
    if (this.env.getRootDirectory) {
      return this.env.getRootDirectory();
    }
    if (typeof navigator === 'undefined' || typeof navigator.storage?.getDirectory !== 'function') {
      throw new Error(this.dict.errors.opfsUnavailable);
    }
    return (await navigator.storage.getDirectory()) as unknown as OpfsDirectoryHandleLike;
  }

  private createThumbUrl(blob: Blob): string {
    return (this.env.createObjectUrl ?? URL.createObjectURL)(blob);
  }

  async isAvailable(): Promise<boolean> {
    try {
      await this.resolveRoot();
      return true;
    } catch {
      return false;
    }
  }

  async listProjects(): Promise<readonly ProjectSummary[]> {
    const root = await this.resolveRoot();
    let projectsDir: OpfsDirectoryHandleLike;
    try {
      projectsDir = await root.getDirectoryHandle(PROJECTS_DIR, { create: false });
    } catch {
      return [];
    }

    const summaries: ProjectSummary[] = [];
    for await (const [entryName, handle] of projectsDir.entries()) {
      if (handle.kind !== 'directory' || !SAFE_PROJECT_ID_RE.test(entryName)) {
        continue;
      }
      try {
        const jsonHandle = await handle.getFileHandle(PROJECT_JSON_FILE, { create: false });
        const jsonFile = await jsonHandle.getFile();
        const parsed = JSON.parse(await jsonFile.text()) as unknown;
        const base = validateCommonProjectPayload(parsed);
        if (!base.ok || !isPlainRecord(parsed)) {
          continue;
        }
        const id = typeof parsed.id === 'string' && SAFE_PROJECT_ID_RE.test(parsed.id)
          ? parsed.id
          : entryName;
        const name =
          typeof parsed.name === 'string' && parsed.name.trim().length > 0
            ? parsed.name.trim()
            : DEFAULT_PROJECT_NAME;
        const updatedAt =
          typeof parsed.updatedAt === 'string' && parsed.updatedAt.length > 0
            ? parsed.updatedAt
            : new Date(0).toISOString();

        let thumbnailUrl: string | null = null;
        try {
          const thumbHandle = await handle.getFileHandle(THUMBNAIL_FILE, { create: false });
          const thumbBlob = await thumbHandle.getFile();
          if (thumbBlob.size > 0) {
            thumbnailUrl = this.createThumbUrl(thumbBlob);
          }
        } catch {
          thumbnailUrl = null;
        }

        summaries.push({
          id,
          name,
          maxSize: base.maxSize,
          updatedAt,
          thumbnailUrl
        });
      } catch {
        // Skip corrupted project directory rather than breaking the entire project list
      }
    }

    summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return summaries;
  }

  async saveProject(
    input: OpfsSaveInput,
    textureManager: TextureAssetManager
  ): Promise<ProjectSummary> {
    if (!SAFE_PROJECT_ID_RE.test(input.id)) {
      throw new Error(this.dict.errors.opfsSaveFailed);
    }

    const root = await this.resolveRoot();
    const projectsDir = await root.getDirectoryHandle(PROJECTS_DIR, { create: true });
    const projectDir = await projectsDir.getDirectoryHandle(input.id, { create: true });
    const texturesDir = await projectDir.getDirectoryHandle(TEXTURES_DIR, { create: true });

    const referencedFiles = new Set<string>();
    const serializedAssets = await buildCubeAssetListForSerialization<OpfsTextureEntry>(
      input.assets,
      async (asset, index) => {
        if (!asset.texture) {
          return null;
        }
        const blob = textureManager.getBlob(asset.texture.id);
        if (!blob) {
          throw new Error(this.dict.errors.opfsSaveFailed);
        }
        const storageFile = sanitizeStorageFileName(index, asset.texture.fileName);
        referencedFiles.add(storageFile);
        await writeFileAtomically(texturesDir, storageFile, blob);
        return {
          fileName: asset.texture.fileName,
          mimeType: asset.texture.mimeType,
          storageFile
        };
      }
    );

    if (input.thumbnailBlob && input.thumbnailBlob.size > 0) {
      await writeFileAtomically(projectDir, THUMBNAIL_FILE, input.thumbnailBlob);
    }

    const updatedAt = new Date().toISOString();
    const normalizedName = input.name.trim() || DEFAULT_PROJECT_NAME;
    const doc: OpfsProjectDocument = {
      schemaVersion: PROJECT_SCHEMA_VERSION,
      id: input.id,
      name: normalizedName,
      updatedAt,
      maxSize: { ...input.maxSize },
      layers: serializeLayersArray(input.layers),
      assets: serializedAssets,
      cubes: serializeLayerCubesArray(input.layers, input.layerCubes)
    };

    await writeFileAtomically(projectDir, PROJECT_JSON_FILE, JSON.stringify(doc));

    // Prune unused texture binaries after project.json has been safely committed
    const staleFiles: string[] = [];
    for await (const [fileName, handle] of texturesDir.entries()) {
      if (handle.kind === 'file' && !referencedFiles.has(fileName)) {
        staleFiles.push(fileName);
      }
    }
    for (const stale of staleFiles) {
      await texturesDir.removeEntry(stale);
    }

    return {
      id: input.id,
      name: normalizedName,
      maxSize: { ...input.maxSize },
      updatedAt,
      thumbnailUrl:
        input.thumbnailBlob && input.thumbnailBlob.size > 0
          ? this.createThumbUrl(input.thumbnailBlob)
          : null
    };
  }

  async loadProject(
    projectId: string,
    textureManager: TextureAssetManager
  ): Promise<LoadedProjectInput> {
    if (!SAFE_PROJECT_ID_RE.test(projectId)) {
      throw new Error(this.dict.errors.opfsLoadFailed);
    }

    const root = await this.resolveRoot();
    const projectsDir = await root.getDirectoryHandle(PROJECTS_DIR, { create: false });
    const projectDir = await projectsDir.getDirectoryHandle(projectId, { create: false });
    const jsonHandle = await projectDir.getFileHandle(PROJECT_JSON_FILE, { create: false });
    const parsed = JSON.parse(await (await jsonHandle.getFile()).text()) as unknown;

    const base = validateCommonProjectPayload(parsed);
    if (!base.ok || !isPlainRecord(parsed)) {
      throw new Error(this.dict.errors.opfsLoadFailed);
    }

    const name =
      typeof parsed.name === 'string' && parsed.name.trim().length > 0
        ? parsed.name.trim()
        : DEFAULT_PROJECT_NAME;
    const updatedAt = typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null;

    let texturesDir: OpfsDirectoryHandleLike | null = null;
    try {
      texturesDir = await projectDir.getDirectoryHandle(TEXTURES_DIR, { create: false });
    } catch {
      texturesDir = null;
    }

    const createdTextures: TextureRef[] = [];
    const rollback = () => {
      for (const tex of createdTextures) {
        textureManager.discardIfUnused(tex);
      }
    };

    try {
      const assets: CubeAsset[] = [];
      for (const rawAsset of base.rawAssets) {
        let texture: TextureRef | null = null;
        const rawTex = rawAsset.rawTexture;
        if (rawTex !== null) {
          if (
            !isPlainRecord(rawTex) ||
            typeof rawTex.fileName !== 'string' ||
            !isSupportedTextureMime(rawTex.mimeType) ||
            typeof rawTex.storageFile !== 'string' ||
            !texturesDir
          ) {
            throw new Error(this.dict.errors.opfsLoadFailed);
          }
          const texHandle = await texturesDir.getFileHandle(rawTex.storageFile, { create: false });
          const texBlob = await texHandle.getFile();
          const result = await textureManager.loadFromBlob(texBlob, rawTex.fileName);
          if (!result.ok) {
            throw new Error(result.message);
          }
          createdTextures.push(result.texture);
          texture = result.texture;
        }

        assets.push({
          id: rawAsset.id,
          name: rawAsset.name,
          color: rawAsset.color,
          opacity: rawAsset.opacity,
          texture,
          keys: rawAsset.keys,
          shape: rawAsset.shape,
          rotation: rawAsset.rotation
        });
      }

      return {
        meta: {
          id: projectId,
          name,
          updatedAt
        },
        maxSize: base.maxSize,
        layers: base.layers,
        assets,
        layerCubes: base.layerCubes
      };
    } catch (error) {
      rollback();
      throw error;
    }
  }

  async deleteProject(projectId: string): Promise<void> {
    if (!SAFE_PROJECT_ID_RE.test(projectId)) {
      throw new Error(this.dict.errors.opfsDeleteFailed);
    }
    const root = await this.resolveRoot();
    const projectsDir = await root.getDirectoryHandle(PROJECTS_DIR, { create: false });
    await projectsDir.removeEntry(projectId, { recursive: true });
  }
}
