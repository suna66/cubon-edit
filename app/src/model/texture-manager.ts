import { EN_DICTIONARY, type UIDictionary } from '../i18n/en.ts';
import { MAX_TEXTURE_BYTES, type SupportedTextureMime, type TextureRef } from './types.ts';

export type TextureUploadErrorCode =
  | 'EMPTY_FILE'
  | 'FILE_TOO_LARGE'
  | 'UNSUPPORTED_FORMAT'
  | 'DECODE_FAILED';

export type TextureUploadResult =
  | { readonly ok: true; readonly texture: TextureRef }
  | { readonly ok: false; readonly errorCode: TextureUploadErrorCode; readonly message: string };

export interface TextureUrlAdapter {
  createObjectUrl(blob: Blob): string;
  revokeObjectUrl(url: string): void;
  verifyImageDecode(url: string): Promise<boolean>;
}

const DEFAULT_ADAPTER: TextureUrlAdapter = {
  createObjectUrl: (blob: Blob) => URL.createObjectURL(blob),
  revokeObjectUrl: (url: string) => URL.revokeObjectURL(url),
  verifyImageDecode: (url: string) =>
    new Promise((resolve) => {
      const img = new Image();
      img.onload = async () => {
        try {
          if (typeof img.decode === 'function') {
            await img.decode();
          }
          resolve(img.naturalWidth > 0 && img.naturalHeight > 0);
        } catch {
          resolve(false);
        }
      };
      img.onerror = () => resolve(false);
      img.src = url;
    })
};

export function detectImageMimeFromMagicBytes(bytes: Uint8Array): SupportedTextureMime | null {
  if (bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'image/png';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

interface ManagedTextureEntry {
  readonly ref: TextureRef;
  readonly blob: Blob;
  refCount: number;
}

/**
 * Validates uploaded texture files (NFR-002) and reference-counts ObjectURLs
 * across active assets and Undo/Redo command snapshots (DES-DATA-002).
 */
export class TextureAssetManager {
  private readonly entries = new Map<string, ManagedTextureEntry>();
  private readonly adapter: TextureUrlAdapter;
  private readonly dict: UIDictionary;
  private nextId = 1;

  constructor(adapter: TextureUrlAdapter = DEFAULT_ADAPTER, dict: UIDictionary = EN_DICTIONARY) {
    this.adapter = adapter;
    this.dict = dict;
  }

  async loadFromFile(file: File): Promise<TextureUploadResult> {
    return this.loadFromBlob(file, file.name);
  }

  async loadFromBlob(blob: Blob, fileName: string): Promise<TextureUploadResult> {
    if (blob.size === 0) {
      return { ok: false, errorCode: 'EMPTY_FILE', message: this.dict.errors.emptyTextureFile };
    }
    if (blob.size > MAX_TEXTURE_BYTES) {
      return { ok: false, errorCode: 'FILE_TOO_LARGE', message: this.dict.errors.textureTooLarge };
    }

    const headerBuf = await blob.slice(0, 12).arrayBuffer();
    const detectedMime = detectImageMimeFromMagicBytes(new Uint8Array(headerBuf));
    if (!detectedMime) {
      return {
        ok: false,
        errorCode: 'UNSUPPORTED_FORMAT',
        message: this.dict.errors.unsupportedTextureFormat
      };
    }

    const normalizedBlob =
      blob.type === detectedMime ? blob : new Blob([blob], { type: detectedMime });
    const objectUrl = this.adapter.createObjectUrl(normalizedBlob);
    const decoded = await this.adapter.verifyImageDecode(objectUrl);
    if (!decoded) {
      this.adapter.revokeObjectUrl(objectUrl);
      return {
        ok: false,
        errorCode: 'DECODE_FAILED',
        message: this.dict.errors.textureDecodeFailed
      };
    }

    const id = `tex-${this.nextId++}`;
    const ref: TextureRef = {
      id,
      fileName: fileName.trim() || 'texture',
      mimeType: detectedMime,
      byteSize: normalizedBlob.size,
      objectUrl
    };
    this.entries.set(id, { ref, blob: normalizedBlob, refCount: 0 });
    return { ok: true, texture: ref };
  }

  getBlob(textureId: string): Blob | null {
    return this.entries.get(textureId)?.blob ?? null;
  }

  retain(texture: TextureRef | null): void {
    if (!texture) {
      return;
    }
    const entry = this.entries.get(texture.id);
    if (entry) {
      entry.refCount += 1;
    }
  }

  release(texture: TextureRef | null): void {
    if (!texture) {
      return;
    }
    const entry = this.entries.get(texture.id);
    if (!entry) {
      return;
    }
    entry.refCount = Math.max(0, entry.refCount - 1);
    if (entry.refCount === 0) {
      this.adapter.revokeObjectUrl(entry.ref.objectUrl);
      this.entries.delete(texture.id);
    }
  }

  getRefCount(textureId: string): number {
    return this.entries.get(textureId)?.refCount ?? 0;
  }

  /**
   * Revokes an uploaded texture immediately if it was never retained by an asset
   * (e.g., target asset was deleted while async image decode was in flight).
   */
  discardIfUnused(texture: TextureRef | null): void {
    if (!texture) {
      return;
    }
    const entry = this.entries.get(texture.id);
    if (entry && entry.refCount === 0) {
      this.adapter.revokeObjectUrl(entry.ref.objectUrl);
      this.entries.delete(texture.id);
    }
  }

  disposeAll(): void {
    for (const entry of this.entries.values()) {
      this.adapter.revokeObjectUrl(entry.ref.objectUrl);
    }
    this.entries.clear();
  }
}
