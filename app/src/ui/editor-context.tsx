import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode
} from 'react';
import { EditorApi } from '../core/editor-api.ts';
import { EditorStore } from '../core/editor-store.ts';
import { GridController } from '../core/grid-controller.ts';
import { InputDispatcher } from '../core/input-dispatcher.ts';
import { ToolEngine } from '../core/tool-engine.ts';
import { EN_DICTIONARY, type UIDictionary } from '../i18n/en.ts';
import { GlbExporter } from '../io/glb-exporter.ts';
import { OpfsProjectRepository } from '../io/opfs-repository.ts';
import { ProjectJsonCodec } from '../io/project-json-codec.ts';
import { TextureAssetManager } from '../model/texture-manager.ts';
import type { ActiveGridState, EditorSnapshot } from '../model/types.ts';

export interface EditorServices {
  readonly dict: UIDictionary;
  readonly textureManager: TextureAssetManager;
  readonly store: EditorStore;
  readonly gridController: GridController;
  readonly toolEngine: ToolEngine;
  readonly opfsRepository?: OpfsProjectRepository;
  readonly jsonCodec?: ProjectJsonCodec;
  readonly glbExporter?: GlbExporter;
  readonly opfsAvailableOverride?: boolean;
}

export interface ResolvedEditorServices {
  readonly dict: UIDictionary;
  readonly textureManager: TextureAssetManager;
  readonly store: EditorStore;
  readonly gridController: GridController;
  readonly toolEngine: ToolEngine;
  readonly opfsRepository: OpfsProjectRepository;
  readonly jsonCodec: ProjectJsonCodec;
  readonly glbExporter: GlbExporter;
  readonly editorApi: EditorApi;
  readonly opfsAvailable: boolean;
}

const EditorContext = createContext<ResolvedEditorServices | null>(null);

export function EditorProvider({
  children,
  dict = EN_DICTIONARY,
  injectedServices
}: {
  readonly children: ReactNode;
  readonly dict?: UIDictionary;
  readonly injectedServices?: EditorServices;
}) {
  const disposeTimerRef = useRef<number | null>(null);
  const opfsAvailableRef = useRef<boolean>(injectedServices?.opfsAvailableOverride ?? false);

  const baseServices = useMemo(() => {
    const resolvedDict = injectedServices ? injectedServices.dict : dict;
    const textureManager = injectedServices
      ? injectedServices.textureManager
      : new TextureAssetManager(undefined, dict);
    const store = injectedServices
      ? injectedServices.store
      : new EditorStore(textureManager, dict);
    const gridController = injectedServices
      ? injectedServices.gridController
      : new GridController(store.getSnapshot().maxSize);
    const toolEngine = injectedServices
      ? injectedServices.toolEngine
      : new ToolEngine(store, gridController);
    const opfsRepository =
      injectedServices?.opfsRepository ?? new OpfsProjectRepository({}, resolvedDict);
    const jsonCodec = injectedServices?.jsonCodec ?? new ProjectJsonCodec(resolvedDict);
    const glbExporter = injectedServices?.glbExporter ?? new GlbExporter(resolvedDict);
    const editorApi = new EditorApi({
      store,
      textureManager,
      gridController,
      opfsRepository,
      jsonCodec,
      glbExporter,
      getOpfsAvailable: () => opfsAvailableRef.current
    });
    return {
      dict: resolvedDict,
      textureManager,
      store,
      gridController,
      toolEngine,
      opfsRepository,
      jsonCodec,
      glbExporter,
      editorApi
    };
  }, [dict, injectedServices]);

  const [opfsAvailable, setOpfsAvailable] = useState<boolean>(
    injectedServices?.opfsAvailableOverride ?? false
  );
  opfsAvailableRef.current = opfsAvailable;

  useEffect(() => {
    if (injectedServices?.opfsAvailableOverride !== undefined) {
      setOpfsAvailable(injectedServices.opfsAvailableOverride);
      return;
    }
    let active = true;
    void baseServices.opfsRepository.isAvailable().then((available) => {
      if (active) {
        setOpfsAvailable(available);
      }
    });
    return () => {
      active = false;
    };
  }, [baseServices.opfsRepository, injectedServices?.opfsAvailableOverride]);

  const services = useMemo<ResolvedEditorServices>(
    () => ({
      ...baseServices,
      opfsAvailable
    }),
    [baseServices, opfsAvailable]
  );

  useEffect(() => {
    // Cancel deferred disposal when React StrictMode immediately re-mounts the same services
    if (disposeTimerRef.current !== null) {
      window.clearTimeout(disposeTimerRef.current);
      disposeTimerRef.current = null;
    }

    const dispatcher = new InputDispatcher(
      services.store,
      services.gridController,
      services.toolEngine
    );
    const detachInput = dispatcher.attach();

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (services.store.isDirty()) {
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);

    // Expose operation API on window.cubeEdit (R005:FR-001, ADR-0007)
    const api = services.editorApi;
    window.cubeEdit = api;

    return () => {
      detachInput();
      window.removeEventListener('beforeunload', onBeforeUnload);
      if (window.cubeEdit === api) {
        delete window.cubeEdit;
      }
      if (!injectedServices) {
        disposeTimerRef.current = window.setTimeout(() => {
          services.textureManager.disposeAll();
          disposeTimerRef.current = null;
        }, 0);
      }
    };
  }, [injectedServices, services]);

  return <EditorContext.Provider value={services}>{children}</EditorContext.Provider>;
}

export function useEditorServices(): ResolvedEditorServices {
  const ctx = useContext(EditorContext);
  if (!ctx) {
    throw new Error('useEditorServices must be used inside EditorProvider');
  }
  return ctx;
}

export function useEditorSnapshot(): EditorSnapshot {
  const { store } = useEditorServices();
  return useSyncExternalStore(
    (onStoreChange) => store.subscribe(() => onStoreChange()),
    () => store.getSnapshot()
  );
}

export function useGridState(): ActiveGridState {
  const { gridController } = useEditorServices();
  return useSyncExternalStore(
    (onStoreChange) => gridController.subscribe(() => onStoreChange()),
    () => gridController.getGridState()
  );
}
