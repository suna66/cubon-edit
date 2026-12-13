// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { EditorStore } from '../src/core/editor-store.ts';
import { GridController } from '../src/core/grid-controller.ts';
import { InputDispatcher } from '../src/core/input-dispatcher.ts';
import { ToolEngine } from '../src/core/tool-engine.ts';
import { TextureAssetManager, type TextureUrlAdapter } from '../src/model/texture-manager.ts';
import { toCoordKey } from '../src/model/types.ts';

function setup() {
  const adapter: TextureUrlAdapter = {
    createObjectUrl: () => 'blob:mock',
    revokeObjectUrl: () => {},
    verifyImageDecode: async () => true
  };
  const textureManager = new TextureAssetManager(adapter);
  const store = new EditorStore(textureManager);
  const gridController = new GridController(store.getSnapshot().maxSize);
  const toolEngine = new ToolEngine(store, gridController);
  const dispatcher = new InputDispatcher(store, gridController, toolEngine, window);
  const detach = dispatcher.attach();
  return { store, gridController, toolEngine, detach };
}

describe('InputDispatcher (FR-006, FR-015, REV-F004)', () => {
  it('moves grid with j/k when outside inputs and suppresses inside inputs', () => {
    const { gridController, detach } = setup();

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', bubbles: true }));
    expect(gridController.getGridState().offset).toBe(1);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', bubbles: true }));
    expect(gridController.getGridState().offset).toBe(0);

    const input = document.createElement('input');
    document.body.appendChild(input);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', bubbles: true }));
    expect(gridController.getGridState().offset).toBe(0);

    input.remove();
    detach();
  });

  it('blocks j/k and Undo/Redo while a Brush or Eraser stroke is active (REV-F004)', () => {
    const { store, gridController, toolEngine, detach } = setup();

    // Commit one cube first
    toolEngine.setActiveTool('brush');
    toolEngine.onPointerDown({ x: 0, y: 0, z: 0 }, null);
    toolEngine.onPointerUp();
    expect(store.getSnapshot().cubes.has(toCoordKey({ x: 0, y: 0, z: 0 }))).toBe(true);

    // Start a second stroke without pointerup yet
    toolEngine.onPointerDown({ x: 1, y: 0, z: 0 }, null);
    expect(toolEngine.isStroking()).toBe(true);

    // j/k and Ctrl+Z must be ignored mid-stroke
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', bubbles: true }));
    expect(gridController.getGridState().offset).toBe(0);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
    expect(store.getSnapshot().cubes.has(toCoordKey({ x: 0, y: 0, z: 0 }))).toBe(true);
    expect(store.getSnapshot().cubes.has(toCoordKey({ x: 1, y: 0, z: 0 }))).toBe(true);

    // End stroke via window pointerup, then Ctrl+Z reverts stroke 2 cleanly
    window.dispatchEvent(new Event('pointerup'));
    expect(toolEngine.isStroking()).toBe(false);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
    expect(store.getSnapshot().cubes.has(toCoordKey({ x: 1, y: 0, z: 0 }))).toBe(false);
    expect(store.getSnapshot().cubes.has(toCoordKey({ x: 0, y: 0, z: 0 }))).toBe(true);

    detach();
  });
});
