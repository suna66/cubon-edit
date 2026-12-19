import { useEffect, useRef, useState } from 'react';
import { sanitizeDownloadBaseName, triggerBlobDownload } from '../io/download.ts';
import { generateProjectId } from '../io/opfs-repository.ts';
import { AssetPanel } from './AssetPanel.tsx';
import { DiscardConfirmDialog, type DiscardConfirmDialogHandle } from './DiscardConfirmDialog.tsx';
import { EditorProvider, useEditorServices, useEditorSnapshot } from './editor-context.tsx';
import { HeaderMenu } from './HeaderMenu.tsx';
import { JsonExportDialog, type JsonExportDialogHandle } from './JsonExportDialog.tsx';
import { NewProjectDialog, type NewProjectDialogHandle } from './NewProjectDialog.tsx';
import { ProjectListDialog, type ProjectListDialogHandle } from './ProjectListDialog.tsx';
import { PropertyPanel } from './PropertyPanel.tsx';
import { SaveProjectDialog, type SaveProjectDialogHandle } from './SaveProjectDialog.tsx';
import { ToastProvider, useShowToast } from './ToastRegion.tsx';
import { ViewportHost } from './ViewportHost.tsx';

export function getWorkspaceGridColsClass(isPropertyPanelCollapsed: boolean): string {
  return isPropertyPanelCollapsed
    ? 'grid-cols-[248px_minmax(480px,1fr)_40px]'
    : 'grid-cols-[248px_minmax(480px,1fr)_288px]';
}

function EditorWorkspace() {
  const { dict, store, textureManager, opfsRepository, jsonCodec, glbExporter, opfsAvailable } =
    useEditorServices();
  const snapshot = useEditorSnapshot();
  const showToast = useShowToast();

  const [isPropertyPanelCollapsed, setIsPropertyPanelCollapsed] = useState(false);

  const newProjectRef = useRef<NewProjectDialogHandle | null>(null);
  const projectListRef = useRef<ProjectListDialogHandle | null>(null);
  const saveDialogRef = useRef<SaveProjectDialogHandle | null>(null);
  const jsonExportRef = useRef<JsonExportDialogHandle | null>(null);
  const discardDialogRef = useRef<DiscardConfirmDialogHandle | null>(null);
  const thumbnailCaptureRef = useRef<(() => Promise<Blob | null>) | null>(null);

  useEffect(() => {
    document.title = `cubon - ${snapshot.projectName}`;
  }, [snapshot.projectName]);

  const captureThumbnailSafe = async (): Promise<Blob | null> => {
    if (!thumbnailCaptureRef.current) {
      return null;
    }
    return thumbnailCaptureRef.current();
  };

  const handleSaveProject = async () => {
    if (!opfsAvailable || !(await opfsRepository.isAvailable())) {
      showToast(dict.errors.opfsUnavailable, 'error');
      return;
    }

    const current = store.getSnapshot();
    let targetId = current.projectId;
    let targetName = current.projectName;

    if (!targetId) {
      const enteredName = await saveDialogRef.current?.open(current.projectName);
      if (!enteredName) {
        return;
      }
      targetId = generateProjectId();
      targetName = enteredName;
    }

    try {
      const thumbnailBlob = await captureThumbnailSafe();
      const summary = await opfsRepository.saveProject(
        {
          id: targetId,
          name: targetName,
          maxSize: current.maxSize,
          layers: current.layers,
          assets: current.assets,
          layerCubes: current.layerCubes,
          thumbnailBlob
        },
        textureManager
      );
      if (summary.thumbnailUrl) {
        URL.revokeObjectURL(summary.thumbnailUrl);
      }
      store.markSaved(targetId, targetName, summary.updatedAt);
      showToast(dict.notifications.projectSaved(targetName), 'success');
    } catch {
      showToast(dict.errors.opfsSaveFailed, 'error');
    }
  };

  const handleExportJson = async () => {
    const options = await jsonExportRef.current?.open();
    if (!options) {
      return;
    }
    try {
      const current = store.getSnapshot();
      const jsonText = await jsonCodec.serialize(
        {
          projectName: current.projectName,
          maxSize: current.maxSize,
          layers: current.layers,
          assets: current.assets,
          layerCubes: current.layerCubes
        },
        textureManager,
        options
      );
      const fileName = `${sanitizeDownloadBaseName(current.projectName)}.json`;
      triggerBlobDownload(new Blob([jsonText], { type: 'application/json' }), fileName);
      showToast(dict.notifications.jsonExported(fileName), 'success');
    } catch {
      showToast(dict.errors.jsonInvalidStructure, 'error');
    }
  };

  const handleExportGlb = async () => {
    const current = store.getSnapshot();
    const result = await glbExporter.exportToGlb(
      {
        maxSize: current.maxSize,
        layers: current.layers,
        assets: current.assets,
        layerCubes: current.layerCubes
      },
      textureManager
    );
    if (!result.ok) {
      showToast(result.message, 'error');
      return;
    }
    const fileName = `${sanitizeDownloadBaseName(current.projectName)}.glb`;
    triggerBlobDownload(result.blob, fileName);
    showToast(dict.notifications.glbExported(fileName), 'success');
  };

  const gridColsClass = getWorkspaceGridColsClass(isPropertyPanelCollapsed);

  return (
    <div
      className={`grid grid-rows-[52px_minmax(0,1fr)] ${gridColsClass} h-screen min-w-[1024px] overflow-hidden bg-base-100 text-base-content`}
    >
      <HeaderMenu
        onOpenHome={() => projectListRef.current?.open()}
        onSaveProject={() => void handleSaveProject()}
        onExportJson={() => void handleExportJson()}
        onExportGlb={() => void handleExportGlb()}
      />
      <AssetPanel />
      <ViewportHost thumbnailCaptureRef={thumbnailCaptureRef} />
      <PropertyPanel
        collapsed={isPropertyPanelCollapsed}
        onToggleCollapse={() => setIsPropertyPanelCollapsed((prev) => !prev)}
      />

      <ProjectListDialog
        ref={projectListRef}
        onRequestNewProject={() =>
          newProjectRef.current?.open(store.getSnapshot().maxSize, { skipDirtyWarning: true })
        }
        onConfirmDiscard={async () => (await discardDialogRef.current?.confirm()) ?? false}
        onCaptureThumbnail={captureThumbnailSafe}
      />
      <NewProjectDialog ref={newProjectRef} />
      <SaveProjectDialog ref={saveDialogRef} />
      <JsonExportDialog ref={jsonExportRef} />
      <DiscardConfirmDialog ref={discardDialogRef} />
    </div>
  );
}

export function AppShell() {
  return (
    <ToastProvider>
      <EditorProvider>
        <EditorWorkspace />
      </EditorProvider>
    </ToastProvider>
  );
}
