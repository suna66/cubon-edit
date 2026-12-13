import { useImperativeHandle, useRef, useState, type Ref } from 'react';
import { DEFAULT_PROJECT_NAME } from '../model/types.ts';
import { useEditorServices } from './editor-context.tsx';

export interface SaveProjectDialogHandle {
  open(initialName: string): Promise<string | null>;
}

export function SaveProjectDialog({ ref }: { readonly ref: Ref<SaveProjectDialogHandle> }) {
  const { dict } = useEditorServices();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const resolverRef = useRef<((name: string | null) => void) | null>(null);

  const [name, setName] = useState(DEFAULT_PROJECT_NAME);
  const [error, setError] = useState<string | null>(null);

  const settle = (value: string | null) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    if (dialogRef.current?.open) {
      dialogRef.current.close(value ? 'saved' : 'cancel');
    }
    resolve?.(value);
  };

  useImperativeHandle(ref, () => ({
    open(initialName: string) {
      if (resolverRef.current) {
        resolverRef.current(null);
        resolverRef.current = null;
      }
      setName(initialName.trim() || DEFAULT_PROJECT_NAME);
      setError(null);
      return new Promise<string | null>((resolve) => {
        resolverRef.current = resolve;
        dialogRef.current?.showModal();
        inputRef.current?.select();
      });
    }
  }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError(dict.saveProjectDialog.emptyNameError);
      inputRef.current?.focus();
      return;
    }
    settle(trimmed);
  };

  return (
    <dialog
      ref={dialogRef}
      className="modal"
      aria-labelledby="save-project-title"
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
        <form noValidate onSubmit={handleSubmit}>
          <h2 id="save-project-title" className="text-base font-semibold mb-3">
            {dict.saveProjectDialog.title}
          </h2>
          <label htmlFor="save-project-name" className="block text-xs font-medium text-base-content/80 mb-1">
            {dict.saveProjectDialog.nameLabel}
          </label>
          <input
            ref={inputRef}
            id="save-project-name"
            type="text"
            autoFocus
            maxLength={64}
            placeholder={dict.saveProjectDialog.namePlaceholder}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby="save-project-name-err"
            className="input input-bordered input-sm w-full bg-base-100"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) {
                setError(null);
              }
            }}
          />
          <span id="save-project-name-err" aria-live="polite" className="block text-[11px] text-error min-h-4 mt-1">
            {error ?? ''}
          </span>

          <div className="modal-action mt-3">
            <button type="button" className="btn btn-sm" onClick={() => settle(null)}>
              {dict.saveProjectDialog.cancelAction}
            </button>
            <button type="submit" className="btn btn-primary btn-sm">
              {dict.saveProjectDialog.saveAction}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
