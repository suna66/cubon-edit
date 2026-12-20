import { useRef, useState } from 'react';
import { LuCopy, LuPlus, LuTrash2 } from 'react-icons/lu';
import { useEditorServices, useEditorSnapshot } from './editor-context.tsx';
import type { CubeAsset } from '../model/types.ts';

interface PendingDeleteState {
  readonly asset: CubeAsset;
  readonly usageCount: number;
}

export function AssetPanel() {
  const { dict, store } = useEditorServices();
  const snapshot = useEditorSnapshot();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDeleteState | null>(null);

  const handleRequestDelete = (asset: CubeAsset) => {
    const usageCount = store.countCubesUsingAsset(asset.id);
    if (usageCount === 0) {
      store.deleteAsset(asset.id);
      return;
    }
    setPendingDelete({ asset, usageCount });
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
      store.deleteAsset(target.asset.id);
    }
  };

  return (
    <aside
      aria-label={dict.assetPanel.title}
      className="flex flex-col min-h-0 bg-base-200 border-e border-base-300 overflow-hidden"
    >
      <div className="flex items-center justify-between px-3.5 py-3 border-b border-base-300 shrink-0">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-base-content/75">
          {dict.assetPanel.title}
        </h2>
        <button
          type="button"
          className="btn btn-primary btn-xs btn-square"
          aria-label={dict.assetPanel.addAsset}
          title={dict.assetPanel.addAsset}
          onClick={() => store.addAsset()}
        >
          <LuPlus className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {snapshot.assets.length === 0 ? (
          <p className="text-xs text-base-content/55 my-3">{dict.assetPanel.emptyList}</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {snapshot.assets.map((asset) => {
              const selected = asset.id === snapshot.selectedAssetId;
              return (
                <li
                  key={asset.id}
                  className={`flex items-center gap-2 px-2 py-1.5 rounded-lg border ${
                    selected
                      ? 'border-primary bg-primary/15'
                      : 'border-base-300 bg-base-300/40 hover:bg-base-300/70'
                  }`}
                >
                  <button
                    type="button"
                    aria-pressed={selected}
                    className="flex-1 min-w-0 flex items-center gap-2 text-start cursor-pointer"
                    onClick={() => store.selectAsset(asset.id)}
                  >
                    <span
                      data-shape={asset.shape}
                      className="w-6 h-6 rounded border border-white/20 shrink-0 bg-cover bg-center"
                      style={{
                        backgroundColor: asset.color,
                        opacity: asset.opacity / 100,
                        backgroundImage: asset.texture
                          ? `url(${asset.texture.objectUrl})`
                          : undefined,
                        clipPath:
                          asset.shape === 'prism'
                            ? 'polygon(0 0, 100% 0, 0 100%)'
                            : undefined
                      }}
                    />
                    <span className="truncate text-sm">{asset.name}</span>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs btn-square"
                      aria-label={`${dict.assetPanel.duplicateAsset} ${asset.name}`}
                      title={dict.assetPanel.duplicateAsset}
                      onClick={() => store.duplicateAsset(asset.id)}
                    >
                      <LuCopy className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="btn btn-error btn-soft btn-xs btn-square"
                      aria-label={`${dict.assetPanel.deleteAsset} ${asset.name}`}
                      title={dict.assetPanel.deleteAsset}
                      onClick={() => handleRequestDelete(asset)}
                    >
                      <LuTrash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <dialog
        ref={dialogRef}
        className="modal"
        aria-labelledby="delete-asset-title"
        onClose={handleDialogClose}
      >
        <div className="modal-box max-w-md border border-base-300">
          <h1 id="delete-asset-title" className="text-base font-semibold mb-2">
            {dict.assetPanel.confirmDeleteTitle}
          </h1>
          <p className="text-sm text-base-content/80 mb-4">
            {pendingDelete
              ? dict.assetPanel.confirmDeleteUsed(
                  pendingDelete.asset.name,
                  pendingDelete.usageCount
                )
              : ''}
          </p>
          <form method="dialog" className="modal-action mt-4">
            <button type="submit" value="cancel" className="btn btn-sm" autoFocus>
              {dict.assetPanel.cancelAction}
            </button>
            <button type="submit" value="confirm" className="btn btn-error btn-sm">
              {dict.assetPanel.confirmDeleteAction}
            </button>
          </form>
        </div>
      </dialog>
    </aside>
  );
}
