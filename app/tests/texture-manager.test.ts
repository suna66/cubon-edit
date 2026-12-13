import { describe, expect, it } from 'vitest';
import { EditorStore } from '../src/core/editor-store.ts';
import {
  detectImageMimeFromMagicBytes,
  TextureAssetManager,
  type TextureUrlAdapter
} from '../src/model/texture-manager.ts';
import { MAX_TEXTURE_BYTES } from '../src/model/types.ts';

function makeMockFile(bytes: Uint8Array, name: string, type = ''): File {
  const copy = new Uint8Array(bytes);
  return new File([copy.buffer], name, { type });
}

const PNG_HEADER = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const JPEG_HEADER = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
const WEBP_HEADER = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0, 0, 0, 0x57, 0x45, 0x42, 0x50
]);

describe('TextureAssetManager', () => {
  it('detects PNG, JPEG, and WebP magic bytes and rejects unsupported formats', () => {
    expect(detectImageMimeFromMagicBytes(PNG_HEADER)).toBe('image/png');
    expect(detectImageMimeFromMagicBytes(JPEG_HEADER)).toBe('image/jpeg');
    expect(detectImageMimeFromMagicBytes(WEBP_HEADER)).toBe('image/webp');
    expect(detectImageMimeFromMagicBytes(new Uint8Array([0x3c, 0x73, 0x76, 0x67]))).toBeNull();
  });

  it('rejects empty, oversized (>5MB), unsupported, and undecodable files (AC-010, NFR-002)', async () => {
    const revoked: string[] = [];
    let decodeShouldSucceed = true;
    let seq = 1;
    const adapter: TextureUrlAdapter = {
      createObjectUrl: () => `blob:tex-${seq++}`,
      revokeObjectUrl: (url) => revoked.push(url),
      verifyImageDecode: async () => decodeShouldSucceed
    };
    const mgr = new TextureAssetManager(adapter);

    const emptyRes = await mgr.loadFromFile(makeMockFile(new Uint8Array(), 'empty.png'));
    expect(emptyRes.ok).toBe(false);
    if (!emptyRes.ok) expect(emptyRes.errorCode).toBe('EMPTY_FILE');

    const bigBytes = new Uint8Array(MAX_TEXTURE_BYTES + 1);
    bigBytes.set(PNG_HEADER, 0);
    const bigRes = await mgr.loadFromFile(makeMockFile(bigBytes, 'big.png'));
    expect(bigRes.ok).toBe(false);
    if (!bigRes.ok) expect(bigRes.errorCode).toBe('FILE_TOO_LARGE');

    const badRes = await mgr.loadFromFile(
      makeMockFile(new TextEncoder().encode('<svg></svg>'), 'bad.svg')
    );
    expect(badRes.ok).toBe(false);
    if (!badRes.ok) expect(badRes.errorCode).toBe('UNSUPPORTED_FORMAT');

    decodeShouldSucceed = false;
    const corruptRes = await mgr.loadFromFile(makeMockFile(PNG_HEADER, 'corrupt.png'));
    expect(corruptRes.ok).toBe(false);
    if (!corruptRes.ok) expect(corruptRes.errorCode).toBe('DECODE_FAILED');
    expect(revoked).toEqual(['blob:tex-1']);
  });

  it('retains ObjectURL while referenced in Undo/Redo history and revokes when evicted or cleared', async () => {
    const revoked: string[] = [];
    let seq = 1;
    const adapter: TextureUrlAdapter = {
      createObjectUrl: () => `blob:tex-${seq++}`,
      revokeObjectUrl: (url) => revoked.push(url),
      verifyImageDecode: async () => true
    };
    const mgr = new TextureAssetManager(adapter);
    const store = new EditorStore(mgr);
    const assetId = store.getSnapshot().selectedAssetId!;

    const loaded = await mgr.loadFromFile(makeMockFile(PNG_HEADER, 'brick.png'));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;

    store.updateAsset(assetId, { texture: loaded.texture });
    expect(mgr.getRefCount(loaded.texture.id)).toBeGreaterThan(0);

    // Clear texture -> asset no longer uses it, but Undo command still retains it
    store.updateAsset(assetId, { texture: null });
    expect(revoked).toEqual([]);
    expect(mgr.getRefCount(loaded.texture.id)).toBeGreaterThan(0);

    // Undo restores texture cleanly without recreating URL
    store.undo();
    expect(store.getSelectedAsset()?.texture?.objectUrl).toBe('blob:tex-1');

    // New project disposes all URLs
    store.createNewProject({ x: 8, y: 8, z: 8 });
    expect(revoked).toContain('blob:tex-1');
  });
});
