import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { stripFileExtension } from '../io/download.ts';
import { generateProjectId } from '../io/opfs-repository.ts';
import type { ProjectSummary } from '../model/types.ts';
import { useEditorServices } from './editor-context.tsx';
import { useShowToast } from './ToastRegion.tsx';

export interface ProjectListDialogHandle {
  open(): void;
}

function formatUpdatedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString();
}

export function ProjectListDialog({
  ref,
  onRequestNewProject,
  onConfirmDiscard,
  onCaptureThumbnail
}: {
  readonly ref: Ref<ProjectListDialogHandle>;
  readonly onRequestNewProject: () => void;
  readonly onConfirmDiscard: () => Promise<boolean>;
  readonly onCaptureThumbnail: () => Promise<Blob | null>;
}) {
  const { dict, opfsRepository, jsonCodec, textureManager, store, gridController, opfsAvailable } =
    useEditorServices();
  const showToast = useShowToast();

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const confirmDeleteRef = useRef<HTMLDialogElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const thumbUrlsRef = useRef<string[]>([]);

  const [projects, setProjects] = useState<readonly ProjectSummary[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ProjectSummary | null>(null);

  const revokeThumbnailUrls = useCallback(() => {
    for (const url of thumbUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    thumbUrlsRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      revokeThumbnailUrls();
    };
  }, [revokeThumbnailUrls]);

  const refreshList = useCallback(async () => {
    setIsLoading(true);
    setDialogError(null);
    revokeThumbnailUrls();
    try {
      const available = await opfsRepository.isAvailable();
      if (!available) {
        setProjects([]);
        return;
      }
      const list = await opfsRepository.listProjects();
      const urls: string[] = [];
      for (const item of list) {
        if (item.thumbnailUrl) {
          urls.push(item.thumbnailUrl);
        }
      }
      thumbUrlsRef.current = urls;
      setProjects(list);
    } catch {
      setDialogError(dict.errors.opfsLoadFailed);
      setProjects([]);
    } finally {
      setIsLoading(false);
    }
  }, [dict.errors.opfsLoadFailed, opfsRepository, revokeThumbnailUrls]);

  useImperativeHandle(ref, () => ({
    open() {
      setPendingDelete(null);
      setDialogError(null);
      dialogRef.current?.showModal();
      void refreshList();
    }
  }));

  const closeListDialog = () => {
    revokeThumbnailUrls();
    setProjects([]);
    setDialogError(null);
    if (dialogRef.current?.open) {
      dialogRef.current.close();
    }
  };

  const handleOpenProject = async (summary: ProjectSummary) => {
    setIsBusy(true);
    setDialogError(null);
    try {
      if (store.isDirty()) {
        const proceed = await onConfirmDiscard();
        if (!proceed) {
          return;
        }
      }
      const loaded = await opfsRepository.loadProject(summary.id, textureManager);
      store.loadProject(loaded);
      gridController.resetForProjectSize(loaded.maxSize);
      closeListDialog();
      showToast(dict.notifications.projectLoaded(loaded.meta.name), 'success');
    } catch {
      setDialogError(dict.errors.opfsLoadFailed);
    } finally {
      setIsBusy(false);
    }
  };

  const handleNewProjectClick = async () => {
    if (store.isDirty()) {
      const proceed = await onConfirmDiscard();
      if (!proceed) {
        return;
      }
    }
    closeListDialog();
    onRequestNewProject();
  };

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) {
      return;
    }

    setIsBusy(true);
    setDialogError(null);
    try {
      const text = await file.text();
      const fallbackName = stripFileExtension(file.name);
      const parsed = await jsonCodec.parseAndValidate(text, fallbackName, textureManager);
      if (!parsed.ok) {
        setDialogError(parsed.message);
        return;
      }

      if (store.isDirty()) {
        const proceed = await onConfirmDiscard();
        if (!proceed) {
          for (const asset of parsed.assets) {
            textureManager.discardIfUnused(asset.texture);
          }
          return;
        }
      }

      const canPersistOpfs = opfsAvailable && (await opfsRepository.isAvailable());
      const newId = generateProjectId();
      store.loadProject(
        {
          meta: {
            id: canPersistOpfs ? newId : null,
            name: parsed.projectName,
            updatedAt: null
          },
          maxSize: parsed.maxSize,
          layers: parsed.layers,
          assets: parsed.assets,
          layerCubes: parsed.layerCubes
        },
        { markDirty: !canPersistOpfs }
      );
      gridController.resetForProjectSize(parsed.maxSize);

      if (canPersistOpfs) {
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => resolve());
        });
        const thumbnailBlob = await onCaptureThumbnail();
        const savedSummary = await opfsRepository.saveProject(
          {
            id: newId,
            name: parsed.projectName,
            maxSize: parsed.maxSize,
            layers: store.getSnapshot().layers,
            assets: store.getSnapshot().assets,
            layerCubes: store.getSnapshot().layerCubes,
            thumbnailBlob
          },
          textureManager
        );
        if (savedSummary.thumbnailUrl) {
          URL.revokeObjectURL(savedSummary.thumbnailUrl);
        }
        store.markSaved(newId, parsed.projectName, savedSummary.updatedAt);
      }

      closeListDialog();

      if (parsed.missingTextureFileNames.length > 0) {
        showToast(
          dict.notifications.missingTexturesWarning(parsed.missingTextureFileNames),
          'warning'
        );
      }
      showToast(
        canPersistOpfs
          ? dict.notifications.projectImported(parsed.projectName)
          : dict.notifications.projectImportedNoOpfs(parsed.projectName),
        canPersistOpfs ? 'success' : 'warning'
      );
    } catch {
      setDialogError(dict.errors.opfsSaveFailed);
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    const target = pendingDelete;
    if (!target) {
      return;
    }
    setPendingDelete(null);
    confirmDeleteRef.current?.close();
    setIsBusy(true);
    setDialogError(null);
    try {
      await opfsRepository.deleteProject(target.id);
      if (store.getSnapshot().projectId === target.id) {
        store.markDetachedFromStorage();
      }
      await refreshList();
    } catch {
      setDialogError(dict.errors.opfsDeleteFailed);
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <>
      <dialog
        ref={dialogRef}
        className="modal"
        aria-labelledby="project-list-title"
        onClose={() => {
          revokeThumbnailUrls();
          if (dialogRef.current) {
            dialogRef.current.returnValue = '';
          }
        }}
      >
        <div className="modal-box max-w-2xl border border-base-300 flex flex-col max-h-[80vh]">
          <div className="flex items-center justify-between gap-3 mb-3">
            <h2 id="project-list-title" className="text-base font-semibold">
              {dict.projectListDialog.title}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={isBusy}
                onClick={() => void handleNewProjectClick()}
              >
                {dict.projectListDialog.newProject}
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm border-base-300"
                disabled={isBusy}
                onClick={() => importInputRef.current?.click()}
              >
                {dict.projectListDialog.importJson}
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept=".json,application/json"
                aria-label={dict.projectListDialog.importJson}
                className="hidden"
                onChange={(e) => void handleImportFileChange(e)}
              />
            </div>
          </div>

          {dialogError ? (
            <div role="alert" className="alert alert-error py-2 px-3 mb-3 text-xs">
              <span>{dialogError}</span>
            </div>
          ) : null}

          {!opfsAvailable ? (
            <div className="alert alert-warning py-2.5 px-3 mb-3 text-xs">
              <span>{dict.projectListDialog.opfsUnavailable}</span>
            </div>
          ) : null}

          <div className="flex-1 overflow-y-auto min-h-40 space-y-2 pe-1">
            {isLoading ? (
              <p className="text-sm text-base-content/70 py-6 text-center">
                {dict.projectListDialog.loading}
              </p>
            ) : opfsAvailable && projects.length === 0 ? (
              <p className="text-sm text-base-content/70 py-6 text-center">
                {dict.projectListDialog.empty}
              </p>
            ) : (
              projects.map((proj) => (
                <div
                  key={proj.id}
                  className="flex items-center gap-3 p-2.5 rounded-lg bg-base-200 border border-base-300"
                >
                  <div className="w-16 h-16 shrink-0 rounded bg-base-100 border border-base-300 overflow-hidden flex items-center justify-center">
                    {proj.thumbnailUrl ? (
                      <img
                        src={proj.thumbnailUrl}
                        alt={proj.name}
                        width={64}
                        height={64}
                        className="w-16 h-16 object-cover"
                      />
                    ) : (
                      <span className="text-[10px] text-base-content/50">No Preview</span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-sm truncate">{proj.name}</div>
                    <div className="text-xs text-base-content/70 mt-0.5 flex items-center gap-3">
                      <span>
                        {dict.projectListDialog.sizeLabel(
                          proj.maxSize.x,
                          proj.maxSize.y,
                          proj.maxSize.z
                        )}
                      </span>
                      <span>{formatUpdatedAt(proj.updatedAt)}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={isBusy}
                      onClick={() => void handleOpenProject(proj)}
                    >
                      {dict.projectListDialog.openAction}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm text-error"
                      disabled={isBusy}
                      onClick={() => {
                        setPendingDelete(proj);
                        confirmDeleteRef.current?.showModal();
                      }}
                    >
                      {dict.projectListDialog.deleteAction}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="modal-action mt-4">
            <button type="button" className="btn btn-sm" onClick={closeListDialog}>
              {dict.projectListDialog.closeAction}
            </button>
          </div>
        </div>
      </dialog>

      <dialog
        ref={confirmDeleteRef}
        className="modal"
        aria-labelledby="delete-project-title"
        onClose={() => {
          setPendingDelete(null);
          if (confirmDeleteRef.current) {
            confirmDeleteRef.current.returnValue = '';
          }
        }}
      >
        <div className="modal-box max-w-sm border border-base-300">
          <h3 id="delete-project-title" className="text-base font-semibold mb-2">
            {dict.projectListDialog.confirmDeleteTitle}
          </h3>
          <p className="text-sm text-base-content/80">
            {pendingDelete ? dict.projectListDialog.confirmDeleteBody(pendingDelete.name) : ''}
          </p>
          <div className="modal-action mt-4">
            <button
              type="button"
              autoFocus
              className="btn btn-sm"
              onClick={() => {
                setPendingDelete(null);
                confirmDeleteRef.current?.close();
              }}
            >
              {dict.projectListDialog.cancelAction}
            </button>
            <button
              type="button"
              className="btn btn-error btn-sm"
              onClick={() => void handleConfirmDelete()}
            >
              {dict.projectListDialog.confirmDeleteAction}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
