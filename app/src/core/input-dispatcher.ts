import type { EditorStore } from './editor-store.ts';
import type { GridController } from './grid-controller.ts';
import type { ToolEngine } from './tool-engine.ts';

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  if (target.isContentEditable) {
    return true;
  }
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export class InputDispatcher {
  private readonly store: EditorStore;
  private readonly gridController: GridController;
  private readonly toolEngine: ToolEngine;
  private readonly targetWindow: Window;

  constructor(
    store: EditorStore,
    gridController: GridController,
    toolEngine: ToolEngine,
    targetWindow: Window = window
  ) {
    this.store = store;
    this.gridController = gridController;
    this.toolEngine = toolEngine;
    this.targetWindow = targetWindow;
  }

  attach(): () => void {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing) {
        return;
      }

      const mod = event.ctrlKey || event.metaKey;
      const lowerKey = event.key.toLowerCase();

      // Undo / Redo shortcuts (suppress inside text/number inputs and mid-stroke)
      if (mod && !isEditableElement(event.target)) {
        if (this.toolEngine.isStroking()) {
          return;
        }
        if (lowerKey === 'z' && !event.shiftKey) {
          event.preventDefault();
          this.store.undo();
          return;
        }
        if ((lowerKey === 'z' && event.shiftKey) || (lowerKey === 'y' && !event.shiftKey)) {
          event.preventDefault();
          this.store.redo();
          return;
        }
      }

      if (mod || event.altKey || isEditableElement(event.target)) {
        return;
      }

      // Suppress grid movement while mid-stroke to preserve slice consistency
      if (this.toolEngine.isStroking()) {
        return;
      }

      if (lowerKey === 'j') {
        event.preventDefault();
        this.gridController.moveOffset(1);
      } else if (lowerKey === 'k') {
        event.preventDefault();
        this.gridController.moveOffset(-1);
      }
    };

    const onPointerUp = () => {
      this.toolEngine.onPointerUp();
    };

    const onBlur = () => {
      this.toolEngine.onPointerUp();
    };

    this.targetWindow.addEventListener('keydown', onKeyDown);
    this.targetWindow.addEventListener('pointerup', onPointerUp);
    this.targetWindow.addEventListener('pointercancel', onPointerUp);
    this.targetWindow.addEventListener('blur', onBlur);

    return () => {
      this.targetWindow.removeEventListener('keydown', onKeyDown);
      this.targetWindow.removeEventListener('pointerup', onPointerUp);
      this.targetWindow.removeEventListener('pointercancel', onPointerUp);
      this.targetWindow.removeEventListener('blur', onBlur);
    };
  }
}
