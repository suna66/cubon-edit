import { useImperativeHandle, useRef, useState, type Ref } from 'react';
import type { JsonExportOptions } from '../io/project-json-codec.ts';
import { useEditorServices } from './editor-context.tsx';

export interface JsonExportDialogHandle {
  open(): Promise<JsonExportOptions | null>;
}

export function JsonExportDialog({ ref }: { readonly ref: Ref<JsonExportDialogHandle> }) {
  const { dict } = useEditorServices();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const resolverRef = useRef<((options: JsonExportOptions | null) => void) | null>(null);
  const [embedTextures, setEmbedTextures] = useState(true);

  const settle = (value: JsonExportOptions | null) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    if (dialogRef.current?.open) {
      dialogRef.current.close(value ? 'export' : 'cancel');
    }
    resolve?.(value);
  };

  useImperativeHandle(ref, () => ({
    open() {
      if (resolverRef.current) {
        resolverRef.current(null);
        resolverRef.current = null;
      }
      setEmbedTextures(true);
      return new Promise<JsonExportOptions | null>((resolve) => {
        resolverRef.current = resolve;
        dialogRef.current?.showModal();
      });
    }
  }));

  return (
    <dialog
      ref={dialogRef}
      className="modal"
      aria-labelledby="json-export-title"
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = '';
        }
        if (resolverRef.current) {
          const resolve = resolverRef.current;
          resolverRef.current = null;
          resolve(null);
        }
      }}
    >
      <div className="modal-box max-w-sm border border-base-300">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            settle({ embedTextures });
          }}
        >
          <h2 id="json-export-title" className="text-base font-semibold mb-1.5">
            {dict.jsonExportDialog.title}
          </h2>
          <p className="text-sm text-base-content/75 mb-4">{dict.jsonExportDialog.description}</p>

          <label className="flex items-start gap-2.5 cursor-pointer select-none p-2.5 rounded-md bg-base-200 border border-base-300">
            <input
              type="checkbox"
              className="checkbox checkbox-primary checkbox-sm mt-0.5"
              checked={embedTextures}
              onChange={(e) => setEmbedTextures(e.target.checked)}
            />
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-medium">{dict.jsonExportDialog.embedTexturesLabel}</span>
              <span className="text-xs text-base-content/70">
                {dict.jsonExportDialog.embedTexturesHint}
              </span>
            </span>
          </label>

          <div className="modal-action mt-4">
            <button type="button" className="btn btn-sm" onClick={() => settle(null)}>
              {dict.jsonExportDialog.cancelAction}
            </button>
            <button type="submit" autoFocus className="btn btn-primary btn-sm">
              {dict.jsonExportDialog.exportAction}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
