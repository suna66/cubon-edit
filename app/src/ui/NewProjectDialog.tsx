import { useImperativeHandle, useRef, useState, type Ref } from 'react';
import {
  DEFAULT_PROJECT_NAME,
  GRID_MAX_SIZE,
  GRID_MIN_SIZE,
  type GridSize
} from '../model/types.ts';
import { useEditorServices } from './editor-context.tsx';

export interface NewProjectDialogHandle {
  open(currentSize: GridSize, options?: { readonly skipDirtyWarning?: boolean }): void;
}

export function NewProjectDialog({ ref }: { readonly ref: Ref<NewProjectDialogHandle> }) {
  const { dict, store, gridController } = useEditorServices();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const inputRefs = useRef<Record<'x' | 'y' | 'z', HTMLInputElement | null>>({
    x: null,
    y: null,
    z: null
  });

  const [projectName, setProjectName] = useState(DEFAULT_PROJECT_NAME);
  const [nameError, setNameError] = useState<string | null>(null);
  const [values, setValues] = useState<Record<'x' | 'y' | 'z', string>>({
    x: '16',
    y: '16',
    z: '16'
  });
  const [errors, setErrors] = useState<Partial<Record<'x' | 'y' | 'z', string>>>({});
  const [hasUnsavedEdits, setHasUnsavedEdits] = useState(false);

  useImperativeHandle(ref, () => ({
    open(currentSize: GridSize, options?: { readonly skipDirtyWarning?: boolean }) {
      setProjectName(DEFAULT_PROJECT_NAME);
      setNameError(null);
      setValues({
        x: String(currentSize.x),
        y: String(currentSize.y),
        z: String(currentSize.z)
      });
      setErrors({});
      setHasUnsavedEdits(options?.skipDirtyWarning ? false : store.isDirty());
      dialogRef.current?.showModal();
      nameInputRef.current?.select();
    }
  }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = projectName.trim();
    if (!trimmedName) {
      setNameError(dict.newProjectDialog.emptyNameError);
      nameInputRef.current?.focus();
      return;
    }

    const parsed: GridSize = {
      x: Number(values.x),
      y: Number(values.y),
      z: Number(values.z)
    };
    const result = store.createNewProject(parsed, trimmedName);
    if (!result.ok) {
      setErrors(result.errors);
      for (const axis of ['x', 'y', 'z'] as const) {
        if (result.errors[axis]) {
          inputRefs.current[axis]?.focus();
          break;
        }
      }
      return;
    }

    gridController.resetForProjectSize(parsed);
    dialogRef.current?.close('created');
  };

  const axes = [
    { key: 'x' as const, label: dict.newProjectDialog.xLabel },
    { key: 'y' as const, label: dict.newProjectDialog.yLabel },
    { key: 'z' as const, label: dict.newProjectDialog.zLabel }
  ];

  return (
    <dialog
      ref={dialogRef}
      className="modal"
      aria-labelledby="new-project-title"
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = '';
        }
      }}
    >
      <div className="modal-box max-w-md border border-base-300">
        <form noValidate onSubmit={handleSubmit}>
          <h1 id="new-project-title" className="text-base font-semibold mb-1.5">
            {dict.newProjectDialog.title}
          </h1>
          <p className="text-sm text-base-content/75 mb-4">{dict.newProjectDialog.sizeHint}</p>

          {hasUnsavedEdits ? (
            <div className="alert alert-warning py-2 px-3 mb-4 text-xs">
              <span>{dict.newProjectDialog.unsavedWarning}</span>
            </div>
          ) : null}

          <div className="flex flex-col gap-1 mb-3">
            <label htmlFor="new-project-name" className="text-xs font-medium text-base-content/80">
              {dict.newProjectDialog.nameLabel}
            </label>
            <input
              ref={nameInputRef}
              id="new-project-name"
              name="projectName"
              type="text"
              autoFocus
              maxLength={64}
              placeholder={dict.newProjectDialog.namePlaceholder}
              aria-describedby="new-project-name-err"
              aria-invalid={nameError ? 'true' : undefined}
              className="input input-bordered input-sm w-full bg-base-100"
              value={projectName}
              onChange={(e) => {
                setProjectName(e.target.value);
                if (nameError) {
                  setNameError(null);
                }
              }}
            />
            <span id="new-project-name-err" aria-live="polite" className="text-[11px] text-error min-h-4">
              {nameError ?? ''}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2.5 mb-4">
            {axes.map(({ key, label }) => {
              const errMsg = errors[key];
              const inputId = `new-project-${key}`;
              const errId = `new-project-${key}-err`;
              return (
                <div key={key} className="flex flex-col gap-1">
                  <label htmlFor={inputId} className="text-xs font-medium text-base-content/80">
                    {label}
                  </label>
                  <input
                    ref={(el) => {
                      inputRefs.current[key] = el;
                    }}
                    id={inputId}
                    name={key}
                    type="number"
                    min={GRID_MIN_SIZE}
                    max={GRID_MAX_SIZE}
                    step={1}
                    required
                    aria-describedby={errId}
                    aria-invalid={errMsg ? 'true' : undefined}
                    className="input input-bordered input-sm w-full bg-base-100"
                    value={values[key]}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      setValues((prev) => ({ ...prev, [key]: nextVal }));
                      if (errors[key]) {
                        setErrors((prev) => ({ ...prev, [key]: undefined }));
                      }
                    }}
                  />
                  <span id={errId} aria-live="polite" className="text-[11px] text-error min-h-4">
                    {errMsg ?? ''}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="modal-action mt-4">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => dialogRef.current?.close('cancel')}
            >
              {dict.newProjectDialog.cancelAction}
            </button>
            <button type="submit" className="btn btn-primary btn-sm">
              {dict.newProjectDialog.createAction}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
