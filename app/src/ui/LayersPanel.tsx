import { useEffect, useRef, useState } from 'react';
import type { CubeLayer } from '../model/types.ts';
import { useEditorServices, useEditorSnapshot } from './editor-context.tsx';

interface PendingDeleteLayer {
  readonly layer: CubeLayer;
  readonly cubeCount: number;
}

function LayerRow({
  layer,
  isActive,
  isFirst,
  isLast,
  canDelete,
  onSelect,
  onToggleVisibility,
  onRename,
  onMove,
  onRequestDelete
}: {
  readonly layer: CubeLayer;
  readonly isActive: boolean;
  readonly isFirst: boolean;
  readonly isLast: boolean;
  readonly canDelete: boolean;
  readonly onSelect: () => void;
  readonly onToggleVisibility: () => void;
  readonly onRename: (name: string) => void;
  readonly onMove: (direction: 'up' | 'down') => void;
  readonly onRequestDelete: () => void;
}) {
  const { dict } = useEditorServices();
  const [nameDraft, setNameDraft] = useState(layer.name);
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) {
      setNameDraft(layer.name);
    }
  }, [layer.name]);

  const commitName = () => {
    focusedRef.current = false;
    const trimmed = nameDraft.trim();
    if (!trimmed) {
      setNameDraft(layer.name);
      return;
    }
    setNameDraft(trimmed);
    onRename(trimmed);
  };

  return (
    <li
      className={`flex flex-col gap-1.5 p-2 rounded-lg border ${
        isActive ? 'border-primary bg-primary/15' : 'border-base-300 bg-base-300/40'
      }`}
    >
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          className="btn btn-ghost btn-xs btn-square shrink-0"
          aria-label={`${layer.visible ? dict.layersPanel.hideLayer : dict.layersPanel.showLayer}: ${layer.name}`}
          aria-pressed={layer.visible}
          title={layer.visible ? dict.layersPanel.hideLayer : dict.layersPanel.showLayer}
          onClick={onToggleVisibility}
        >
          {layer.visible ? (
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              className="w-3.5 h-3.5 fill-none stroke-current"
              strokeWidth={1.6}
            >
              <path d="M1.5 8s2.5-4.5 6.5-4.5S14.5 8 14.5 8s-2.5 4.5-6.5 4.5S1.5 8 1.5 8z" />
              <circle cx="8" cy="8" r="2" />
            </svg>
          ) : (
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              className="w-3.5 h-3.5 fill-none stroke-current opacity-50"
              strokeWidth={1.6}
            >
              <path d="M2 2l12 12" strokeLinecap="round" />
              <path d="M4.2 5.4A8 8 0 0 0 1.5 8s2.5 4.5 6.5 4.5c1.1 0 2.1-.3 3-.7" />
              <path d="M6.8 3.6c.4-.1.8-.1 1.2-.1 4 0 6.5 4.5 6.5 4.5a9 9 0 0 1-1.8 2.2" />
            </svg>
          )}
        </button>

        <button
          type="button"
          className={`btn btn-xs shrink-0 ${isActive ? 'btn-primary' : 'btn-ghost bg-base-100/60'}`}
          aria-pressed={isActive}
          aria-label={`Select ${layer.name}`}
          onClick={onSelect}
        >
          {isActive ? 'Active' : 'Use'}
        </button>

        <input
          type="text"
          aria-label={`Layer name: ${layer.name}`}
          maxLength={40}
          className="input input-bordered input-xs flex-1 min-w-0 bg-base-100"
          value={nameDraft}
          onFocus={() => {
            focusedRef.current = true;
          }}
          onChange={(e) => setNameDraft(e.target.value)}
          onBlur={commitName}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              commitName();
              (e.currentTarget as HTMLInputElement).blur();
            }
          }}
        />
      </div>

      <div className="flex items-center justify-between gap-1 ps-0.5">
        <span className="text-[10px] text-base-content/55">
          {!layer.visible ? dict.layersPanel.hiddenBadge : ''}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="btn btn-ghost btn-xs btn-square"
            disabled={isFirst}
            aria-label={`${dict.layersPanel.moveUp}: ${layer.name}`}
            title={dict.layersPanel.moveUp}
            onClick={() => onMove('up')}
          >
            ↑
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-xs btn-square"
            disabled={isLast}
            aria-label={`${dict.layersPanel.moveDown}: ${layer.name}`}
            title={dict.layersPanel.moveDown}
            onClick={() => onMove('down')}
          >
            ↓
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-xs text-error"
            disabled={!canDelete}
            title={!canDelete ? dict.layersPanel.cannotDeleteLast : undefined}
            aria-label={`${dict.layersPanel.deleteLayer} ${layer.name}`}
            onClick={onRequestDelete}
          >
            {dict.layersPanel.deleteLayer}
          </button>
        </div>
      </div>
    </li>
  );
}

export function LayersPanel() {
  const { dict, store } = useEditorServices();
  const snapshot = useEditorSnapshot();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDeleteLayer | null>(null);

  const handleRequestDelete = (layer: CubeLayer) => {
    if (snapshot.layers.length <= 1) {
      return;
    }
    const cubeCount = store.countCubesInLayer(layer.id);
    if (cubeCount === 0) {
      store.deleteLayer(layer.id);
      return;
    }
    setPendingDelete({ layer, cubeCount });
    dialogRef.current?.showModal();
  };

  const handleDialogClose = () => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    const decision = dialog.returnValue;
    dialog.returnValue = '';
    const target = pendingDelete;
    setPendingDelete(null);
    if (decision === 'confirm' && target) {
      store.deleteLayer(target.layer.id);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          className="btn btn-primary btn-xs flex-1"
          onClick={() => store.addLayer()}
        >
          {dict.layersPanel.addLayer}
        </button>
      </div>

      <label className="flex items-center gap-2 cursor-pointer select-none px-2 py-1.5 rounded bg-base-100/70 border border-base-300">
        <input
          type="checkbox"
          className="checkbox checkbox-primary checkbox-xs"
          checked={snapshot.dimInactiveLayers}
          onChange={(e) => store.setDimInactiveLayers(e.target.checked)}
        />
        <span className="text-[11px] text-base-content/85">
          {dict.layersPanel.dimInactiveLabel}
        </span>
      </label>

      <ul className="flex flex-col gap-1.5" aria-label={dict.layersPanel.tabLabel}>
        {snapshot.layers.map((layer, index) => (
          <LayerRow
            key={layer.id}
            layer={layer}
            isActive={layer.id === snapshot.activeLayerId}
            isFirst={index === 0}
            isLast={index === snapshot.layers.length - 1}
            canDelete={snapshot.layers.length > 1}
            onSelect={() => store.selectLayer(layer.id)}
            onToggleVisibility={() => store.toggleLayerVisibility(layer.id)}
            onRename={(name) => store.renameLayer(layer.id, name)}
            onMove={(dir) => store.moveLayer(layer.id, dir)}
            onRequestDelete={() => handleRequestDelete(layer)}
          />
        ))}
      </ul>

      <dialog
        ref={dialogRef}
        className="modal"
        aria-labelledby="delete-layer-title"
        onClose={handleDialogClose}
      >
        <div className="modal-box max-w-sm border border-base-300">
          <h3 id="delete-layer-title" className="text-base font-semibold mb-2">
            {dict.layersPanel.confirmDeleteTitle}
          </h3>
          <p className="text-sm text-base-content/80">
            {pendingDelete
              ? dict.layersPanel.confirmDeleteUsed(
                  pendingDelete.layer.name,
                  pendingDelete.cubeCount
                )
              : ''}
          </p>
          <div className="modal-action mt-4">
            <button
              type="button"
              autoFocus
              className="btn btn-sm"
              onClick={() => dialogRef.current?.close('cancel')}
            >
              {dict.layersPanel.cancelAction}
            </button>
            <button
              type="button"
              className="btn btn-error btn-sm"
              onClick={() => dialogRef.current?.close('confirm')}
            >
              {dict.layersPanel.confirmDeleteAction}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
