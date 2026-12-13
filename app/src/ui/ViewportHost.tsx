import { useEffect, useRef, type MutableRefObject } from 'react';
import { ThreeViewport } from '../viewport/three-viewport.ts';
import { useEditorServices, useEditorSnapshot } from './editor-context.tsx';

/**
 * Mounts the standalone Three.js WebGPU viewport into a React-managed container ref
 * without React Three Fiber, bridging store/grid subscriptions directly (ADR-0003).
 */
export function ViewportHost({
  thumbnailCaptureRef
}: {
  readonly thumbnailCaptureRef?: MutableRefObject<(() => Promise<Blob | null>) | null>;
} = {}) {
  const { dict, store, gridController, toolEngine } = useEditorServices();
  const snapshot = useEditorSnapshot();
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) {
      return;
    }

    const viewport = new ThreeViewport(container, toolEngine, dict);
    void viewport.mount();
    if (thumbnailCaptureRef) {
      thumbnailCaptureRef.current = () => viewport.captureThumbnail();
    }

    const initSnap = store.getSnapshot();
    const initProject = store.getProjectData();
    viewport.setProjectSize(initSnap.maxSize);
    viewport.syncGrid(gridController.getGridState(), initSnap.maxSize);
    viewport.setActiveTool(initSnap.activeTool);
    for (const asset of initSnap.assets) {
      viewport.syncAssetMaterial(asset);
    }
    if (initSnap.cubes.size > 0) {
      viewport.rebuildAllCubes(initSnap.cubes, initProject.assets);
    }

    const unsubStore = store.subscribe((event) => {
      const snap = event.snapshot;
      const projectData = store.getProjectData();
      viewport.setActiveTool(snap.activeTool);

      switch (event.type) {
        case 'project-reset':
          viewport.resetSceneForNewProject();
          viewport.setProjectSize(snap.maxSize);
          viewport.rebuildAllCubes(snap.cubes, projectData.assets);
          for (const asset of snap.assets) {
            viewport.syncAssetMaterial(asset);
          }
          break;
        case 'cubes-diff':
          viewport.applyCubeDiff(event.diffs, projectData.assets);
          break;
        case 'asset-material': {
          const asset = projectData.assets.get(event.assetId);
          if (asset) {
            viewport.syncAssetMaterial(asset);
          }
          break;
        }
        case 'assets-updated':
          for (const removedId of event.removedAssetIds) {
            viewport.removeAssetMesh(removedId);
          }
          for (const asset of snap.assets) {
            viewport.syncAssetMaterial(asset);
          }
          if (event.rebuildCubes) {
            viewport.rebuildAllCubes(snap.cubes, projectData.assets);
          }
          break;
        case 'selection-changed':
        case 'tool-changed':
          break;
      }
    });

    const unsubGrid = gridController.subscribe((grid, maxSize) => {
      viewport.syncGrid(grid, maxSize);
    });

    return () => {
      if (thumbnailCaptureRef) {
        thumbnailCaptureRef.current = null;
      }
      unsubStore();
      unsubGrid();
      viewport.dispose();
    };
  }, [dict, gridController, store, thumbnailCaptureRef, toolEngine]);

  return (
    <main className="relative min-w-0 min-h-0 bg-[#1b1e24] overflow-hidden">
      <div ref={hostRef} className="w-full h-full" />
      <div className="pointer-events-none absolute top-2.5 left-3 px-2.5 py-1 rounded-md bg-base-100/80 border border-white/10 text-xs text-base-content/75">
        {dict.viewport.projectSizeLabel(
          snapshot.maxSize.x,
          snapshot.maxSize.y,
          snapshot.maxSize.z
        )}
      </div>
      <div className="pointer-events-none absolute bottom-2.5 left-3 max-w-[calc(100%-120px)] px-2.5 py-1 rounded-md bg-base-100/80 border border-white/10 text-[11px] text-base-content/75">
        {dict.viewport.controlsHint}
      </div>
    </main>
  );
}
