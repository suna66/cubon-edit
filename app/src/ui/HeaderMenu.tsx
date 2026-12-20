import { useEffect, useRef, useState } from 'react';
import { LuBrush, LuEraser, LuPaintBucket, LuPipette } from 'react-icons/lu';
import type { IconType } from 'react-icons';
import { getNormalAxis, type GridPlane, type ToolType } from '../model/types.ts';
import { useEditorServices, useEditorSnapshot, useGridState } from './editor-context.tsx';

const TOOLS: readonly ToolType[] = ['brush', 'bucket', 'eraser', 'pick'];
const TOOL_ICONS: Record<ToolType, IconType> = {
  brush: LuBrush,
  bucket: LuPaintBucket,
  eraser: LuEraser,
  pick: LuPipette
};
const PLANES: readonly GridPlane[] = ['XZ', 'XY', 'YZ'];

export function HeaderMenu({
  onOpenHome,
  onSaveProject,
  onExportJson,
  onExportGlb
}: {
  readonly onOpenHome: () => void;
  readonly onSaveProject: () => void;
  readonly onExportJson: () => void;
  readonly onExportGlb: () => void;
}) {
  const { dict, store, gridController, toolEngine, opfsAvailable } = useEditorServices();
  const snapshot = useEditorSnapshot();
  const grid = useGridState();

  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!exportMenuOpen) {
      return;
    }
    const onPointerDown = (e: PointerEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setExportMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [exportMenuOpen]);

  const normalAxis = getNormalAxis(grid.plane);
  const maxOffset = Math.max(0, snapshot.maxSize[normalAxis] - 1);

  return (
    <header className="col-span-3 flex items-center justify-between gap-2 px-3 bg-base-200 border-b border-base-300 relative z-30">
      <div className="flex items-center gap-1.5 shrink-0">
        <span className="text-[15px] font-bold tracking-wide text-base-content me-1">
          {dict.header.appTitle}
        </span>

        <button type="button" className="btn btn-primary btn-sm" onClick={onOpenHome}>
          {dict.header.home}
        </button>

        <button
          type="button"
          className="btn btn-sm btn-outline border-base-300"
          disabled={!opfsAvailable}
          title={!opfsAvailable ? dict.header.saveUnavailableTooltip : undefined}
          onClick={onSaveProject}
        >
          {dict.header.save}
          {snapshot.isDirty ? <span className="w-1.5 h-1.5 rounded-full bg-warning" aria-hidden="true" /> : null}
        </button>

        <div ref={exportMenuRef} className="relative">
          <button
            type="button"
            className="btn btn-sm btn-outline border-base-300"
            aria-haspopup="menu"
            aria-expanded={exportMenuOpen}
            onClick={() => setExportMenuOpen((prev) => !prev)}
          >
            {dict.header.exportMenu}
            <span aria-hidden="true">▾</span>
          </button>
          {exportMenuOpen ? (
            <ul
              role="menu"
              className="menu menu-sm absolute left-0 top-full mt-1 w-40 rounded-box bg-base-200 border border-base-300 shadow-lg p-1 z-40"
            >
              <li role="none">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setExportMenuOpen(false);
                    onExportJson();
                  }}
                >
                  {dict.header.exportJson}
                </button>
              </li>
              <li role="none">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setExportMenuOpen(false);
                    onExportGlb();
                  }}
                >
                  {dict.header.exportGlb}
                </button>
              </li>
            </ul>
          ) : null}
        </div>

        <div className="divider divider-horizontal mx-0.5 my-1" />

        <button
          type="button"
          className="btn btn-sm"
          disabled={!snapshot.canUndo}
          onClick={() => store.undo()}
        >
          {dict.header.undo}
        </button>
        <button
          type="button"
          className="btn btn-sm"
          disabled={!snapshot.canRedo}
          onClick={() => store.redo()}
        >
          {dict.header.redo}
        </button>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <span className="text-xs text-base-content/70">{dict.header.toolGroupLabel}</span>
        <div className="join" role="group" aria-label={dict.header.toolGroupLabel}>
          {TOOLS.map((tool) => {
            const active = snapshot.activeTool === tool;
            const Icon = TOOL_ICONS[tool];
            return (
              <button
                key={tool}
                type="button"
                className={`btn btn-sm btn-square join-item ${active ? 'btn-primary' : 'btn-ghost bg-base-300/60'}`}
                aria-pressed={active}
                aria-label={dict.header.tools[tool]}
                title={dict.header.tools[tool]}
                onClick={() => toolEngine.setActiveTool(tool)}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
              </button>
            );
          })}
        </div>

        <div className="divider divider-horizontal mx-0.5 my-1" />

        <span className="text-xs text-base-content/70">{dict.header.gridPlaneLabel}</span>
        <div className="join" role="group" aria-label={dict.header.gridPlaneLabel}>
          {PLANES.map((plane) => {
            const active = grid.plane === plane;
            return (
              <button
                key={plane}
                type="button"
                className={`btn btn-sm join-item ${active ? 'btn-primary' : 'btn-ghost bg-base-300/60'}`}
                aria-pressed={active}
                onClick={() => gridController.setPlane(plane)}
              >
                {dict.header.planes[plane]}
              </button>
            );
          })}
        </div>

        <div className="join items-center">
          <button
            type="button"
            className="btn btn-sm join-item"
            disabled={grid.offset <= 0}
            aria-label={dict.header.decreaseLayerLabel}
            onClick={() => gridController.moveOffset(-1)}
          >
            -
          </button>
          <span className="join-item border-0 px-2.5 h-8 inline-flex items-center bg-base-300/60 text-xs font-medium min-w-[82px] justify-center">
            {dict.header.offsetLabel}: {grid.offset} / {maxOffset}
          </span>
          <button
            type="button"
            className="btn btn-sm join-item"
            disabled={grid.offset >= maxOffset}
            aria-label={dict.header.increaseLayerLabel}
            onClick={() => gridController.moveOffset(1)}
          >
            +
          </button>
        </div>
      </div>
    </header>
  );
}
