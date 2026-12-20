import { useCallback, useEffect, useRef, useState } from 'react';
import type { AssetPatch } from '../core/commands.ts';
import {
  clampOpacity,
  cloneAssetKeys,
  cloneAssetRotation,
  CUBE_ASSET_KEY_NAMES,
  MAX_ASSET_KEY_LENGTH,
  normalizeHexColor,
  RIGHT_ANGLE_DEGREES,
  type AssetShape,
  type AxisName,
  type CubeAsset,
  type CubeAssetKeyName,
  type CubeAssetKeys,
  type RightAngleDegrees
} from '../model/types.ts';
import { useEditorServices, useEditorSnapshot } from './editor-context.tsx';
import { LayersPanel } from './LayersPanel.tsx';
import { useShowErrorToast } from './ToastRegion.tsx';

interface PendingAssetEdit {
  readonly assetId: string;
  readonly before: AssetPatch;
  latest: AssetPatch;
}

function toPatch(asset: CubeAsset): AssetPatch {
  return {
    name: asset.name,
    color: asset.color,
    opacity: asset.opacity,
    texture: asset.texture,
    keys: cloneAssetKeys(asset.keys),
    shape: asset.shape,
    rotation: cloneAssetRotation(asset.rotation)
  };
}

function PropertyForm({ asset }: { readonly asset: CubeAsset }) {
  const { dict, store, textureManager } = useEditorServices();
  const showError = useShowErrorToast();

  const [nameDraft, setNameDraft] = useState(asset.name);
  const [hexDraft, setHexDraft] = useState(asset.color);
  const [hexError, setHexError] = useState('');
  const [opacityDraft, setOpacityDraft] = useState(asset.opacity);
  const [keysDraft, setKeysDraft] = useState<CubeAssetKeys>(() => cloneAssetKeys(asset.keys));

  const pendingRef = useRef<PendingAssetEdit | null>(null);
  const colorDebounceRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nameFocusedRef = useRef(false);
  const hexFocusedRef = useRef(false);
  const focusedKeyRef = useRef<CubeAssetKeyName | null>(null);

  // Sync external store changes (e.g. Undo/Redo) without overriding active typing
  useEffect(() => {
    if (!nameFocusedRef.current) {
      setNameDraft(asset.name);
    }
    if (!hexFocusedRef.current) {
      setHexDraft(asset.color);
      setHexError('');
    }
    setOpacityDraft(asset.opacity);
    setKeysDraft((prev) => {
      const next = cloneAssetKeys(asset.keys);
      if (focusedKeyRef.current) {
        next[focusedKeyRef.current] = prev[focusedKeyRef.current];
      }
      return next;
    });
  }, [asset.name, asset.color, asset.opacity, asset.keys]);

  const flushPending = useCallback(() => {
    if (colorDebounceRef.current !== null) {
      window.clearTimeout(colorDebounceRef.current);
      colorDebounceRef.current = null;
    }
    const pending = pendingRef.current;
    if (!pending) {
      return;
    }
    pendingRef.current = null;
    if (!store.getProjectData().assets.has(pending.assetId)) {
      return;
    }
    store.commitAssetUpdate(pending.assetId, pending.before, pending.latest);
  }, [store]);

  // Ensure any un-flushed preview (e.g. color picker without blur) commits cleanly on unmount/asset switch
  useEffect(() => {
    return () => {
      flushPending();
    };
  }, [flushPending]);

  const ensurePending = (currentAsset: CubeAsset): PendingAssetEdit => {
    if (pendingRef.current && pendingRef.current.assetId === currentAsset.id) {
      return pendingRef.current;
    }
    const base = toPatch(currentAsset);
    const created: PendingAssetEdit = {
      assetId: currentAsset.id,
      before: base,
      latest: base
    };
    pendingRef.current = created;
    return created;
  };

  const handleNameCommit = () => {
    nameFocusedRef.current = false;
    const pending = ensurePending(asset);
    const nextName = nameDraft.trim() || pending.before.name;
    setNameDraft(nextName);
    pending.latest = { ...pending.latest, name: nextName };
    flushPending();
  };

  const handleColorPickerInput = (color: string) => {
    const pending = ensurePending(asset);
    pending.latest = { ...pending.latest, color };
    setHexDraft(color);
    setHexError('');
    store.previewAssetMaterial(asset.id, { color });

    // Debounce commit so color changes still record Undo history even if <input type="color"> never blurs
    if (colorDebounceRef.current !== null) {
      window.clearTimeout(colorDebounceRef.current);
    }
    colorDebounceRef.current = window.setTimeout(() => {
      flushPending();
    }, 250);
  };

  const handleColorPickerBlur = (color: string) => {
    const pending = pendingRef.current;
    if (pending && pending.assetId === asset.id) {
      pending.latest = { ...pending.latest, color };
    }
    flushPending();
  };

  const handleHexCommit = () => {
    hexFocusedRef.current = false;
    const normalized = normalizeHexColor(hexDraft);
    if (!normalized) {
      setHexError(dict.errors.invalidColorHex);
      return;
    }
    const pending = ensurePending(asset);
    pending.latest = { ...pending.latest, color: normalized };
    setHexDraft(normalized);
    setHexError('');
    flushPending();
  };

  const handleOpacityInput = (rawValue: number) => {
    const opacity = clampOpacity(rawValue);
    const pending = ensurePending(asset);
    pending.latest = { ...pending.latest, opacity };
    setOpacityDraft(opacity);
    store.previewAssetMaterial(asset.id, { opacity });
  };

  const handleOpacityCommit = (rawValue: number) => {
    const opacity = clampOpacity(rawValue);
    const pending = pendingRef.current;
    if (pending && pending.assetId === asset.id) {
      pending.latest = { ...pending.latest, opacity };
    }
    flushPending();
  };

  const handleKeyChange = (keyName: CubeAssetKeyName, value: string) => {
    const pending = ensurePending(asset);
    setKeysDraft((prev) => ({ ...prev, [keyName]: value }));
    pending.latest = {
      ...pending.latest,
      keys: {
        ...pending.latest.keys,
        [keyName]: value
      }
    };
  };

  const handleKeyCommit = (keyName: CubeAssetKeyName) => {
    if (focusedKeyRef.current === keyName) {
      focusedKeyRef.current = null;
    }
    flushPending();
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) {
      return;
    }
    const targetAssetId = asset.id;
    const result = await textureManager.loadFromFile(file);
    if (!result.ok) {
      showError(result.message);
      return;
    }
    if (!store.getProjectData().assets.has(targetAssetId)) {
      textureManager.discardIfUnused(result.texture);
      return;
    }
    flushPending();
    store.updateAsset(targetAssetId, { texture: result.texture });
  };

  return (
    <form aria-labelledby="prop-form-title" onSubmit={(e) => e.preventDefault()}>
      <span id="prop-form-title" className="sr-only">
        {dict.propertyPanel.title}
      </span>

      <div className="flex flex-col gap-1.5 mb-4">
        <label htmlFor="prop-name" className="text-xs font-medium text-base-content/75">
          {dict.propertyPanel.nameLabel}
        </label>
        <input
          id="prop-name"
          name="assetName"
          type="text"
          maxLength={40}
          className="input input-bordered input-sm w-full bg-base-100"
          value={nameDraft}
          onFocus={() => {
            nameFocusedRef.current = true;
            ensurePending(asset);
          }}
          onChange={(e) => setNameDraft(e.target.value)}
          onBlur={handleNameCommit}
        />
      </div>

      <div className="flex flex-col gap-1.5 mb-4">
        <label htmlFor="prop-shape" className="text-xs font-medium text-base-content/75">
          {dict.propertyPanel.shapeLabel}
        </label>
        <select
          id="prop-shape"
          name="shape"
          className="select select-bordered select-sm w-full bg-base-100"
          value={asset.shape}
          onChange={(e) => {
            flushPending();
            store.updateAsset(asset.id, { shape: e.target.value as AssetShape });
          }}
        >
          <option value="cube">{dict.propertyPanel.shapeCube}</option>
          <option value="prism">{dict.propertyPanel.shapePrism}</option>
        </select>
      </div>

      <fieldset className="flex flex-col gap-1.5 mb-4">
        <legend className="text-xs font-medium text-base-content/75 mb-1">
          {dict.propertyPanel.rotationLabel}
        </legend>
        <div className="grid grid-cols-3 gap-1.5">
          {(['x', 'y', 'z'] as const satisfies readonly AxisName[]).map((axis) => {
            const selectId = `prop-rot-${axis}`;
            return (
              <div key={axis} className="flex flex-col gap-0.5">
                <label
                  htmlFor={selectId}
                  className="text-[11px] text-base-content/70 text-center"
                >
                  {dict.propertyPanel.rotationAxes[axis]}
                </label>
                <select
                  id={selectId}
                  name={`rotation-${axis}`}
                  aria-label={`${dict.propertyPanel.rotationLabel} ${dict.propertyPanel.rotationAxes[axis]}`}
                  className="select select-bordered select-xs w-full bg-base-100 px-1.5"
                  value={asset.rotation[axis]}
                  onChange={(e) => {
                    flushPending();
                    const degrees = Number(e.target.value) as RightAngleDegrees;
                    store.updateAsset(asset.id, { rotation: { [axis]: degrees } });
                  }}
                >
                  {RIGHT_ANGLE_DEGREES.map((deg) => (
                    <option key={deg} value={deg}>
                      {deg}°
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
      </fieldset>

      <div className="flex flex-col gap-1.5 mb-4">
        <label htmlFor="prop-color-hex" className="text-xs font-medium text-base-content/75">
          {dict.propertyPanel.colorLabel}
        </label>
        <div className="flex items-center gap-2">
          <input
            id="prop-color-picker"
            type="color"
            aria-label={dict.propertyPanel.colorLabel}
            className="w-10 h-8 p-0.5 rounded border border-base-300 bg-base-100 cursor-pointer shrink-0"
            value={asset.color}
            onPointerDown={() => ensurePending(asset)}
            onFocus={() => ensurePending(asset)}
            onChange={(e) => handleColorPickerInput(e.target.value)}
            onBlur={(e) => handleColorPickerBlur(e.target.value)}
          />
          <input
            id="prop-color-hex"
            name="colorHex"
            type="text"
            aria-label={dict.propertyPanel.colorHexAria}
            aria-describedby="prop-color-err"
            aria-invalid={hexError ? 'true' : undefined}
            spellCheck={false}
            autoCapitalize="none"
            className="input input-bordered input-sm flex-1 bg-base-100"
            value={hexDraft}
            onFocus={() => {
              hexFocusedRef.current = true;
              ensurePending(asset);
            }}
            onChange={(e) => {
              setHexDraft(e.target.value);
              setHexError('');
            }}
            onBlur={handleHexCommit}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                handleHexCommit();
              }
            }}
          />
        </div>
        <span id="prop-color-err" aria-live="polite" className="text-xs text-error min-h-4">
          {hexError}
        </span>
      </div>

      <div className="flex flex-col gap-1.5 mb-4">
        <label htmlFor="prop-opacity" className="text-xs font-medium text-base-content/75">
          {dict.propertyPanel.opacityLabel}
        </label>
        <div className="flex items-center gap-2.5">
          <input
            id="prop-opacity"
            name="opacity"
            type="range"
            min={0}
            max={100}
            step={1}
            className="range range-primary range-xs flex-1"
            value={opacityDraft}
            onPointerDown={() => ensurePending(asset)}
            onFocus={() => ensurePending(asset)}
            onChange={(e) => handleOpacityInput(Number(e.target.value))}
            onPointerUp={(e) =>
              handleOpacityCommit(Number((e.target as HTMLInputElement).value))
            }
            onKeyUp={(e) =>
              handleOpacityCommit(Number((e.target as HTMLInputElement).value))
            }
            onBlur={(e) =>
              handleOpacityCommit(Number((e.target as HTMLInputElement).value))
            }
          />
          <span className="min-w-10 text-end text-xs tabular-nums">{opacityDraft}%</span>
        </div>
      </div>

      <div className="flex flex-col gap-2 mb-4">
        <span className="text-xs font-medium text-base-content/75">
          {dict.propertyPanel.textureLabel}
        </span>
        <div className="flex items-center gap-2.5 p-2 rounded-lg border border-base-300 bg-base-100">
          {asset.texture ? (
            <img
              src={asset.texture.objectUrl}
              alt=""
              className="w-9 h-9 rounded border border-base-300 object-cover [image-rendering:pixelated]"
            />
          ) : null}
          <span className="flex-1 min-w-0 truncate text-xs text-base-content/75">
            {asset.texture ? asset.texture.fileName : dict.propertyPanel.textureNone}
          </span>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            className="btn btn-sm flex-1"
            onClick={() => fileInputRef.current?.click()}
          >
            {dict.propertyPanel.uploadTexture}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={!asset.texture}
            onClick={() => {
              flushPending();
              store.updateAsset(asset.id, { texture: null });
            }}
          >
            {dict.propertyPanel.clearTexture}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              void handleFileChange(file);
            }}
          />
        </div>
        <span className="text-[11px] text-base-content/55">
          {dict.propertyPanel.textureHint}
        </span>
      </div>

      <fieldset className="flex flex-col gap-2 mb-4 border-t border-base-300 pt-3">
        <legend className="text-xs font-medium text-base-content/75 mb-1">
          {dict.propertyPanel.customKeysLabel}
        </legend>
        {CUBE_ASSET_KEY_NAMES.map((keyName) => {
          const inputId = `prop-${keyName}`;
          return (
            <div key={keyName} className="flex items-center gap-2">
              <label
                htmlFor={inputId}
                className="w-11 shrink-0 text-xs font-mono text-base-content/75"
              >
                {dict.propertyPanel.keyLabels[keyName]}
              </label>
              <input
                id={inputId}
                name={keyName}
                type="text"
                maxLength={MAX_ASSET_KEY_LENGTH}
                className="input input-bordered input-xs flex-1 bg-base-100"
                value={keysDraft[keyName]}
                onFocus={() => {
                  focusedKeyRef.current = keyName;
                  ensurePending(asset);
                }}
                onChange={(e) => handleKeyChange(keyName, e.target.value)}
                onBlur={() => handleKeyCommit(keyName)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    handleKeyCommit(keyName);
                  }
                }}
              />
            </div>
          );
        })}
      </fieldset>
    </form>
  );
}

export function PropertyPanel({
  collapsed = false,
  onToggleCollapse
}: {
  readonly collapsed?: boolean;
  readonly onToggleCollapse?: () => void;
} = {}) {
  const { dict } = useEditorServices();
  const snapshot = useEditorSnapshot();
  const [activeTab, setActiveTab] = useState<'properties' | 'layers'>('properties');

  const selectedAsset =
    snapshot.assets.find((a) => a.id === snapshot.selectedAssetId) ?? null;

  if (collapsed) {
    return (
      <aside
        aria-label={dict.propertyPanel.title}
        className="flex flex-col items-center min-h-0 bg-base-200 border-s border-base-300 overflow-hidden py-2.5 gap-3"
      >
        <button
          type="button"
          className="btn btn-ghost btn-xs btn-square"
          aria-expanded={false}
          aria-controls="property-panel-body"
          aria-label={dict.propertyPanel.expandPanel}
          title={dict.propertyPanel.expandPanel}
          onClick={onToggleCollapse}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            className="w-3.5 h-3.5 fill-none stroke-current"
            strokeWidth={1.8}
          >
            <path d="M10 3L5 8l5 5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <span
          aria-hidden="true"
          className="text-[11px] font-semibold uppercase tracking-widest text-base-content/65 select-none [writing-mode:vertical-rl]"
        >
          {activeTab === 'layers' ? dict.layersPanel.tabLabel : dict.propertyPanel.title}
        </span>
      </aside>
    );
  }

  return (
    <aside
      aria-label={dict.propertyPanel.title}
      className="flex flex-col min-h-0 bg-base-200 border-s border-base-300 overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2 px-2.5 py-2 border-b border-base-300 shrink-0">
        <div role="tablist" aria-label={dict.propertyPanel.title} className="tabs tabs-box tabs-xs bg-base-300/60 p-0.5">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'properties'}
            aria-controls="property-panel-body"
            className={`tab font-semibold ${activeTab === 'properties' ? 'tab-active' : ''}`}
            onClick={() => setActiveTab('properties')}
          >
            {dict.layersPanel.propertiesTabLabel}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'layers'}
            aria-controls="property-panel-body"
            className={`tab font-semibold ${activeTab === 'layers' ? 'tab-active' : ''}`}
            onClick={() => setActiveTab('layers')}
          >
            {dict.layersPanel.tabLabel}
          </button>
        </div>

        {onToggleCollapse ? (
          <button
            type="button"
            className="btn btn-ghost btn-xs btn-square shrink-0"
            aria-expanded={true}
            aria-controls="property-panel-body"
            aria-label={dict.propertyPanel.collapsePanel}
            title={dict.propertyPanel.collapsePanel}
            onClick={onToggleCollapse}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              className="w-3.5 h-3.5 fill-none stroke-current"
              strokeWidth={1.8}
            >
              <path d="M6 3l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        ) : null}
      </div>

      <div id="property-panel-body" role="tabpanel" className="flex-1 overflow-y-auto p-3.5">
        {activeTab === 'layers' ? (
          <LayersPanel />
        ) : !selectedAsset ? (
          <p className="text-sm text-base-content/55 my-3">{dict.propertyPanel.noSelection}</p>
        ) : (
          <PropertyForm key={selectedAsset.id} asset={selectedAsset} />
        )}
      </div>
    </aside>
  );
}
