// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { EditorStore } from '../src/core/editor-store.ts';
import { GridController } from '../src/core/grid-controller.ts';
import { InputDispatcher } from '../src/core/input-dispatcher.ts';
import { ToolEngine } from '../src/core/tool-engine.ts';
import { GlbExporter } from '../src/io/glb-exporter.ts';
import {
  OpfsProjectRepository,
  type OpfsDirectoryHandleLike,
  type OpfsFileHandleLike
} from '../src/io/opfs-repository.ts';
import { ProjectJsonCodec } from '../src/io/project-json-codec.ts';
import { EN_DICTIONARY } from '../src/i18n/en.ts';
import { TextureAssetManager, type TextureUrlAdapter } from '../src/model/texture-manager.ts';
import { DEFAULT_LAYER_ID, DEFAULT_LAYER_NAME, toCoordKey } from '../src/model/types.ts';
import { AssetPanel } from '../src/ui/AssetPanel.tsx';
import { DiscardConfirmDialog, type DiscardConfirmDialogHandle } from '../src/ui/DiscardConfirmDialog.tsx';
import { EditorProvider, type EditorServices } from '../src/ui/editor-context.tsx';
import { HeaderMenu } from '../src/ui/HeaderMenu.tsx';
import { ProjectListDialog, type ProjectListDialogHandle } from '../src/ui/ProjectListDialog.tsx';
import { PropertyPanel } from '../src/ui/PropertyPanel.tsx';
import { ToastProvider } from '../src/ui/ToastRegion.tsx';
import { useRef, useState } from 'react';
import { getWorkspaceGridColsClass } from '../src/ui/AppShell.tsx';

function createMemoryOpfsRoot(): OpfsDirectoryHandleLike {
  const entries = new Map<string, OpfsDirectoryHandleLike | OpfsFileHandleLike>();
  const makeDir = (dirName: string): OpfsDirectoryHandleLike => {
    const children = new Map<string, OpfsDirectoryHandleLike | OpfsFileHandleLike>();
    const makeFile = (fileName: string): OpfsFileHandleLike => {
      let stored = new Blob([]);
      return {
        kind: 'file',
        name: fileName,
        getFile: async () => stored,
        createWritable: async () => {
          let buf = new Blob([]);
          return {
            write: async (data) => {
              buf = typeof data === 'string' ? new Blob([data]) : (data as Blob);
            },
            close: async () => {
              stored = buf;
            }
          };
        }
      };
    };
    return {
      kind: 'directory',
      name: dirName,
      getDirectoryHandle: async (name, opts) => {
        const hit = children.get(name);
        if (hit && hit.kind === 'directory') return hit;
        if (!opts?.create) throw new Error('missing dir');
        const created = makeDir(name);
        children.set(name, created);
        return created;
      },
      getFileHandle: async (name, opts) => {
        const hit = children.get(name);
        if (hit && hit.kind === 'file') return hit;
        if (!opts?.create) throw new Error('missing file');
        const created = makeFile(name);
        children.set(name, created);
        return created;
      },
      removeEntry: async (name) => {
        children.delete(name);
      },
      entries: async function* () {
        for (const pair of children.entries()) {
          yield pair;
        }
      }
    };
  };
  void entries;
  return makeDir('root');
}

function createServices(options?: { readonly opfsAvailable?: boolean }) {
  const revoked: string[] = [];
  let seq = 1;
  let resolveDecode: ((ok: boolean) => void) | null = null;
  let asyncDecodeMode = false;

  const adapter: TextureUrlAdapter = {
    createObjectUrl: () => `blob:ui-${seq++}`,
    revokeObjectUrl: (url) => revoked.push(url),
    verifyImageDecode: () => {
      if (!asyncDecodeMode) {
        return Promise.resolve(true);
      }
      return new Promise<boolean>((resolve) => {
        resolveDecode = resolve;
      });
    }
  };

  const opfsAvailable = options?.opfsAvailable ?? true;
  const memRoot = createMemoryOpfsRoot();
  const textureManager = new TextureAssetManager(adapter, EN_DICTIONARY);
  const store = new EditorStore(textureManager, EN_DICTIONARY);
  const gridController = new GridController(store.getSnapshot().maxSize);
  const toolEngine = new ToolEngine(store, gridController);
  const opfsRepository = new OpfsProjectRepository(
    opfsAvailable
      ? { getRootDirectory: async () => memRoot }
      : {
          getRootDirectory: async () => {
            throw new Error('OPFS unavailable');
          }
        },
    EN_DICTIONARY
  );
  const jsonCodec = new ProjectJsonCodec(EN_DICTIONARY);
  const glbExporter = new GlbExporter(EN_DICTIONARY);

  const services: EditorServices = {
    dict: EN_DICTIONARY,
    textureManager,
    store,
    gridController,
    toolEngine,
    opfsRepository,
    jsonCodec,
    glbExporter,
    opfsAvailableOverride: opfsAvailable
  };

  return {
    services,
    revoked,
    setAsyncDecode: (v: boolean) => {
      asyncDecodeMode = v;
    },
    isDecodePending: () => resolveDecode !== null,
    finishDecode: (ok: boolean) => resolveDecode?.(ok)
  };
}

afterEach(() => {
  cleanup();
});

describe('React UI components (CHG-0002, REV-001)', () => {
  it('keeps PropertyPanel pending edits isolated per asset when switching assets (REV-F001)', () => {
    const { services } = createServices();
    const assetA = services.store.getSnapshot().assets[0]!;
    const assetBId = services.store.addAsset();
    const assetBColorBefore = services.store
      .getSnapshot()
      .assets.find((a) => a.id === assetBId)!.color;

    act(() => {
      services.store.selectAsset(assetA.id);
    });

    render(
      <ToastProvider>
        <EditorProvider injectedServices={services}>
          <AssetPanel />
          <PropertyPanel />
        </EditorProvider>
      </ToastProvider>
    );

    const colorPicker = screen.getByLabelText(EN_DICTIONARY.propertyPanel.colorLabel, {
      selector: 'input[type="color"]'
    });
    fireEvent.pointerDown(colorPicker);
    fireEvent.change(colorPicker, { target: { value: '#123456' } });

    // Switch directly to assetB without manually blurring colorPicker first
    act(() => {
      services.store.selectAsset(assetBId);
    });

    // Asset A got its change committed cleanly and Asset B remained untouched
    const snap = services.store.getSnapshot();
    const updatedA = snap.assets.find((a) => a.id === assetA.id)!;
    const updatedB = snap.assets.find((a) => a.id === assetBId)!;
    expect(updatedA.color).toBe('#123456');
    expect(updatedB.color).toBe(assetBColorBefore);
    expect(snap.canUndo).toBe(true);

    // Undo restores Asset A's original color
    act(() => {
      services.store.undo();
    });
    expect(services.store.getSnapshot().assets.find((a) => a.id === assetA.id)!.color).toBe(
      assetA.color
    );
  });

  it('discards uploaded ObjectURL if the target asset is deleted while image decode is in flight (REV-F005)', async () => {
    const { services, revoked, setAsyncDecode, isDecodePending, finishDecode } = createServices();
    setAsyncDecode(true);
    const assetA = services.store.getSnapshot().assets[0]!;
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const file = new File([pngBytes.buffer], 'tile.png', { type: 'image/png' });

    const { container } = render(
      <ToastProvider>
        <EditorProvider injectedServices={services}>
          <PropertyPanel />
        </EditorProvider>
      </ToastProvider>
    );

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [file] } });

    // Wait until header slicing finishes and image decode is in flight
    for (let i = 0; i < 10 && !isDecodePending(); i += 1) {
      await new Promise((r) => setTimeout(r, 5));
    }
    expect(isDecodePending()).toBe(true);

    // Delete assetA while decode promise is still pending
    act(() => {
      services.store.deleteAsset(assetA.id);
    });

    await act(async () => {
      finishDecode(true);
      await Promise.resolve();
    });

    expect(revoked).toContain('blob:ui-1');
    expect(services.textureManager.getRefCount('tex-1')).toBe(0);
  });

  it('preserves TextureAssetManager entries across React StrictMode double mount (REV-F002)', async () => {
    const { services, revoked } = createServices();
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const loaded = await services.textureManager.loadFromFile(
      new File([pngBytes.buffer], 'brick.png', { type: 'image/png' })
    );
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;

    services.store.updateAsset(services.store.getSnapshot().assets[0]!.id, {
      texture: loaded.texture
    });

    render(
      <StrictMode>
        <ToastProvider>
          <EditorProvider injectedServices={services}>
            <PropertyPanel />
          </EditorProvider>
        </ToastProvider>
      </StrictMode>
    );

    await new Promise((r) => setTimeout(r, 20));
    expect(revoked).toEqual([]);
    expect(services.textureManager.getRefCount(loaded.texture.id)).toBeGreaterThan(0);
  });

  it('exposes accessible group roles and layer button labels in HeaderMenu (REV-F008)', () => {
    const { services } = createServices();
    render(
      <ToastProvider>
        <EditorProvider injectedServices={services}>
          <HeaderMenu
            onOpenHome={() => {}}
            onSaveProject={() => {}}
            onExportJson={() => {}}
            onExportGlb={() => {}}
          />
        </EditorProvider>
      </ToastProvider>
    );

    expect(screen.getByRole('button', { name: EN_DICTIONARY.header.home })).toBeTruthy();
    expect(screen.getByRole('button', { name: EN_DICTIONARY.header.save })).toBeTruthy();
    expect(screen.getByRole('button', { name: new RegExp(EN_DICTIONARY.header.exportMenu) })).toBeTruthy();
    expect(screen.getByRole('group', { name: EN_DICTIONARY.header.toolGroupLabel })).toBeTruthy();
    expect(screen.getByRole('group', { name: EN_DICTIONARY.header.gridPlaneLabel })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: EN_DICTIONARY.header.decreaseLayerLabel })
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: EN_DICTIONARY.header.increaseLayerLabel })
    ).toBeTruthy();
    const sliceDisplay = screen.getByText(new RegExp(`^${EN_DICTIONARY.header.offsetLabel}: 0 /`));
    expect(sliceDisplay.className).toContain('border-0');
  });

  it('disables Save button when OPFS is unavailable while allowing Export menu actions (CHG-0004, AC-011)', () => {
    const { services } = createServices({ opfsAvailable: false });
    let exportJsonClicked = 0;

    render(
      <ToastProvider>
        <EditorProvider injectedServices={services}>
          <HeaderMenu
            onOpenHome={() => {}}
            onSaveProject={() => {}}
            onExportJson={() => {
              exportJsonClicked += 1;
            }}
            onExportGlb={() => {}}
          />
        </EditorProvider>
      </ToastProvider>
    );

    const saveBtn = screen.getByRole('button', { name: EN_DICTIONARY.header.save }) as HTMLButtonElement;
    expect(saveBtn.disabled).toBe(true);

    const exportBtn = screen.getByRole('button', { name: new RegExp(EN_DICTIONARY.header.exportMenu) });
    fireEvent.click(exportBtn);
    const jsonItem = screen.getByRole('menuitem', { name: EN_DICTIONARY.header.exportJson });
    fireEvent.click(jsonItem);
    expect(exportJsonClicked).toBe(1);
  });

  it('lists OPFS projects, handles Import as new project with discard prompt, and updates projects cleanly (CHG-0004)', async () => {
    const { services } = createServices({ opfsAvailable: true });
    await services.opfsRepository!.saveProject(
      {
        id: 'saved-1',
        name: 'Saved Map',
        maxSize: { x: 10, y: 8, z: 10 },
        layers: [{ id: DEFAULT_LAYER_ID, name: DEFAULT_LAYER_NAME, visible: true }],
        assets: services.store.getSnapshot().assets,
        layerCubes: new Map([
          [
            DEFAULT_LAYER_ID,
            new Map([[toCoordKey({ x: 0, y: 0, z: 0 }), services.store.getSnapshot().assets[0]!.id]])
          ]
        ]),
        thumbnailBlob: null
      },
      services.textureManager
    );

    // Dirty the current project so discard confirmation is exercised
    act(() => {
      services.store.updateAsset(services.store.getSelectedAsset()!.id, { name: 'Edited' });
    });
    expect(services.store.isDirty()).toBe(true);

    function Harness() {
      const listRef = useRef<ProjectListDialogHandle | null>(null);
      const discardRef = useRef<DiscardConfirmDialogHandle | null>(null);
      return (
        <>
          <HeaderMenu
            onOpenHome={() => listRef.current?.open()}
            onSaveProject={() => {}}
            onExportJson={() => {}}
            onExportGlb={() => {}}
          />
          <ProjectListDialog
            ref={listRef}
            onRequestNewProject={() => {}}
            onConfirmDiscard={async () => (await discardRef.current?.confirm()) ?? false}
            onCaptureThumbnail={async () => null}
          />
          <DiscardConfirmDialog ref={discardRef} />
        </>
      );
    }

    const { container } = render(
      <ToastProvider>
        <EditorProvider injectedServices={services}>
          <Harness />
        </EditorProvider>
      </ToastProvider>
    );

    // Open Home dialog -> see "Saved Map"
    fireEvent.click(screen.getByRole('button', { name: EN_DICTIONARY.header.home }));
    expect(await screen.findByText('Saved Map')).toBeTruthy();

    // Import JSON via hidden input -> prompts discard -> cancel preserves dirty state -> confirm loads new project
    const importPayload = await services.jsonCodec!.serialize(
      {
        projectName: 'Imported Town',
        maxSize: { x: 12, y: 6, z: 12 },
        layers: [{ id: DEFAULT_LAYER_ID, name: DEFAULT_LAYER_NAME, visible: true }],
        assets: [
          {
            id: 'asset-1',
            name: 'Road',
            color: '#333333',
            opacity: 100,
            texture: null,
            keys: { key0: 'road', key1: '', key2: '', key3: '', key4: '', key5: '' },
            shape: 'cube',
            rotation: { x: 0, y: 0, z: 0 }
          }
        ],
        layerCubes: new Map([[DEFAULT_LAYER_ID, new Map([[toCoordKey({ x: 1, y: 0, z: 1 }), 'asset-1']])]])
      },
      services.textureManager,
      { embedTextures: false }
    );
    const jsonFile = new File([importPayload], 'town.json', { type: 'application/json' });
    const fileInput = container.querySelector('input[type="file"][accept*=".json"]') as HTMLInputElement;

    fireEvent.change(fileInput, { target: { files: [jsonFile] } });
    const discardBtn = await screen.findByRole('button', {
      name: EN_DICTIONARY.discardDialog.discardAction
    });
    fireEvent.click(discardBtn);

    await new Promise((r) => setTimeout(r, 30));
    expect(services.store.getSnapshot().projectName).toBe('Imported Town');
    expect(services.store.getSnapshot().maxSize).toEqual({ x: 12, y: 6, z: 12 });
    expect(services.store.getSnapshot().assets[0]!.keys.key0).toBe('road');
    expect(services.store.isDirty()).toBe(false);
  });

  it('edits key0-key5 in PropertyPanel with Undo/Redo, asset-switch isolation, and shortcut suppression (CHG-0003, AC-018)', () => {
    const { services } = createServices();
    const assetA = services.store.getSnapshot().assets[0]!;
    const assetBId = services.store.addAsset();
    const dispatcher = new InputDispatcher(
      services.store,
      services.gridController,
      services.toolEngine,
      window
    );
    const detach = dispatcher.attach();

    try {
      act(() => {
        services.store.selectAsset(assetA.id);
      });

      render(
        <ToastProvider>
          <EditorProvider injectedServices={services}>
            <PropertyPanel />
          </EditorProvider>
        </ToastProvider>
      );

      const key0Input = screen.getByLabelText('key0') as HTMLInputElement;
      const key5Input = screen.getByLabelText('key5') as HTMLInputElement;
      expect(key0Input.maxLength).toBe(128);
      expect(key5Input.maxLength).toBe(128);

      // Typing in key0 and pressing 'k' while focused must not move grid offset
      key0Input.focus();
      const offsetBefore = services.gridController.getGridState().offset;
      fireEvent.keyDown(key0Input, { key: 'k' });
      expect(services.gridController.getGridState().offset).toBe(offsetBefore);

      // Commit key0 on Enter
      fireEvent.change(key0Input, { target: { value: 'spawn_point' } });
      fireEvent.keyDown(key0Input, { key: 'Enter' });
      expect(services.store.getSelectedAsset()!.keys.key0).toBe('spawn_point');

      // Undo & Redo reflect back into input value
      act(() => {
        services.store.undo();
      });
      expect((screen.getByLabelText('key0') as HTMLInputElement).value).toBe('');

      act(() => {
        services.store.redo();
      });
      expect((screen.getByLabelText('key0') as HTMLInputElement).value).toBe('spawn_point');

      // Pending key5 edit flushes cleanly to Asset A when switching to Asset B
      fireEvent.focus(key5Input);
      fireEvent.change(key5Input, { target: { value: 'tag_a' } });
      act(() => {
        services.store.selectAsset(assetBId);
      });

      const snap = services.store.getSnapshot();
      expect(snap.assets.find((a) => a.id === assetA.id)!.keys.key5).toBe('tag_a');
      expect(snap.assets.find((a) => a.id === assetBId)!.keys.key5).toBe('');
      expect((screen.getByLabelText('key5') as HTMLInputElement).value).toBe('');
    } finally {
      detach();
    }
  });

  it('collapses PropertyPanel into a 40px slim rail while flushing pending edits and expands with latest values (CHG-0005, AC-019)', () => {
    const { services } = createServices();
    const assetA = services.store.getSnapshot().assets[0]!;
    const assetBId = services.store.addAsset();
    act(() => {
      services.store.selectAsset(assetA.id);
    });

    function CollapsibleHarness() {
      const [collapsed, setCollapsed] = useState(false);
      return (
        <div className={getWorkspaceGridColsClass(collapsed)} data-testid="workspace-grid">
          <PropertyPanel
            collapsed={collapsed}
            onToggleCollapse={() => setCollapsed((prev) => !prev)}
          />
        </div>
      );
    }

    render(
      <ToastProvider>
        <EditorProvider injectedServices={services}>
          <CollapsibleHarness />
        </EditorProvider>
      </ToastProvider>
    );

    const grid = screen.getByTestId('workspace-grid');
    expect(grid.className).toContain('grid-cols-[248px_minmax(480px,1fr)_288px]');

    const collapseBtn = screen.getByRole('button', {
      name: EN_DICTIONARY.propertyPanel.collapsePanel
    });
    expect(collapseBtn.getAttribute('aria-expanded')).toBe('true');

    // Start editing color via picker without blurring, then collapse PropertyPanel directly
    const colorPicker = screen.getByLabelText(EN_DICTIONARY.propertyPanel.colorLabel, {
      selector: 'input[type="color"]'
    });
    fireEvent.pointerDown(colorPicker);
    fireEvent.change(colorPicker, { target: { value: '#abcdef' } });

    fireEvent.click(collapseBtn);

    // Collapsed slim rail state: grid shrinks right column to 40px, form unmounts, and pending edit is committed
    expect(grid.className).toContain('grid-cols-[248px_minmax(480px,1fr)_40px]');
    expect(screen.queryByLabelText('key0')).toBeNull();
    expect(services.store.getSnapshot().assets.find((a) => a.id === assetA.id)!.color).toBe(
      '#abcdef'
    );

    const expandBtn = screen.getByRole('button', {
      name: EN_DICTIONARY.propertyPanel.expandPanel
    });
    expect(expandBtn.getAttribute('aria-expanded')).toBe('false');

    // Switch asset while collapsed, then expand -> displays newly selected asset's properties
    act(() => {
      services.store.selectAsset(assetBId);
    });
    fireEvent.click(expandBtn);

    expect(grid.className).toContain('grid-cols-[248px_minmax(480px,1fr)_288px]');
    expect(
      (screen.getByLabelText(EN_DICTIONARY.propertyPanel.nameLabel) as HTMLInputElement).value
    ).toBe(services.store.getSnapshot().assets.find((a) => a.id === assetBId)!.name);
  });

  it('switches between Properties and Layers tabs, flushes pending edits, and manages layers in LayersPanel (CHG-0006)', () => {
    const { services } = createServices();
    const assetA = services.store.getSnapshot().assets[0]!;

    render(
      <ToastProvider>
        <EditorProvider injectedServices={services}>
          <PropertyPanel />
        </EditorProvider>
      </ToastProvider>
    );

    const propertiesTab = screen.getByRole('tab', {
      name: EN_DICTIONARY.layersPanel.propertiesTabLabel
    });
    const layersTab = screen.getByRole('tab', {
      name: EN_DICTIONARY.layersPanel.tabLabel
    });
    expect(propertiesTab.getAttribute('aria-selected')).toBe('true');

    // Start editing asset color without blur, then switch to Layers tab -> pending edit must flush
    const colorPicker = screen.getByLabelText(EN_DICTIONARY.propertyPanel.colorLabel, {
      selector: 'input[type="color"]'
    });
    fireEvent.pointerDown(colorPicker);
    fireEvent.change(colorPicker, { target: { value: '#00ff88' } });

    fireEvent.click(layersTab);
    expect(layersTab.getAttribute('aria-selected')).toBe('true');
    expect(services.store.getSnapshot().assets.find((a) => a.id === assetA.id)!.color).toBe(
      '#00ff88'
    );

    // Add Layer from LayersPanel
    fireEvent.click(screen.getByRole('button', { name: EN_DICTIONARY.layersPanel.addLayer }));
    expect(services.store.getSnapshot().layers).toHaveLength(2);

    // Toggle dimming checkbox
    const dimToggle = screen.getByRole('checkbox', {
      name: EN_DICTIONARY.layersPanel.dimInactiveLabel
    }) as HTMLInputElement;
    expect(dimToggle.checked).toBe(true);
    fireEvent.click(dimToggle);
    expect(services.store.getSnapshot().dimInactiveLayers).toBe(false);
    expect(dimToggle.checked).toBe(false);

    // Switch back to Properties tab
    fireEvent.click(propertiesTab);
    expect(propertiesTab.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByLabelText(EN_DICTIONARY.propertyPanel.nameLabel)).toBeTruthy();
  });

  it('duplicates assets in AssetPanel, switches Shape to Prism with triangular swatch, and updates XYZ rotation (CHG-0007)', () => {
    const { services } = createServices();
    const initialAsset = services.store.getSnapshot().assets[0]!;

    const { container } = render(
      <ToastProvider>
        <EditorProvider injectedServices={services}>
          <AssetPanel />
          <PropertyPanel />
        </EditorProvider>
      </ToastProvider>
    );

    // Change shape to Prism and rotation Y to 90 deg
    const shapeSelect = screen.getByLabelText(EN_DICTIONARY.propertyPanel.shapeLabel) as HTMLSelectElement;
    fireEvent.change(shapeSelect, { target: { value: 'prism' } });
    expect(services.store.getSelectedAsset()!.shape).toBe('prism');

    const rotYSelect = screen.getByLabelText(
      `${EN_DICTIONARY.propertyPanel.rotationLabel} ${EN_DICTIONARY.propertyPanel.rotationAxes.y}`
    ) as HTMLSelectElement;
    fireEvent.change(rotYSelect, { target: { value: '90' } });
    expect(services.store.getSelectedAsset()!.rotation).toEqual({ x: 0, y: 90, z: 0 });

    // Prism swatch uses data-shape="prism"
    expect(container.querySelector('[data-shape="prism"]')).toBeTruthy();

    // Duplicate asset from AssetPanel
    const dupBtn = screen.getByRole('button', {
      name: `${EN_DICTIONARY.assetPanel.duplicateAsset} ${initialAsset.name}`
    });
    fireEvent.click(dupBtn);

    const assets = services.store.getSnapshot().assets;
    expect(assets).toHaveLength(2);
    expect(assets[1]!.name).toBe(`${initialAsset.name} Copy`);
    expect(assets[1]!.shape).toBe('prism');
    expect(assets[1]!.rotation).toEqual({ x: 0, y: 90, z: 0 });
    expect(services.store.getSnapshot().selectedAssetId).toBe(assets[1]!.id);
  });
});
