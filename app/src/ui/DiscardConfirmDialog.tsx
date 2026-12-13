import { useImperativeHandle, useRef, type Ref } from 'react';
import { useEditorServices } from './editor-context.tsx';

export interface DiscardConfirmDialogHandle {
  confirm(): Promise<boolean>;
}

export function DiscardConfirmDialog({ ref }: { readonly ref: Ref<DiscardConfirmDialogHandle> }) {
  const { dict } = useEditorServices();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const resolverRef = useRef<((confirmed: boolean) => void) | null>(null);

  const settle = (confirmed: boolean) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    if (dialogRef.current?.open) {
      dialogRef.current.close(confirmed ? 'discard' : 'cancel');
    }
    resolve?.(confirmed);
  };

  useImperativeHandle(ref, () => ({
    confirm() {
      if (resolverRef.current) {
        resolverRef.current(false);
        resolverRef.current = null;
      }
      return new Promise<boolean>((resolve) => {
        resolverRef.current = resolve;
        dialogRef.current?.showModal();
      });
    }
  }));

  return (
    <dialog
      ref={dialogRef}
      className="modal"
      aria-labelledby="discard-confirm-title"
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = '';
        }
        if (resolverRef.current) {
          const resolve = resolverRef.current;
          resolverRef.current = null;
          resolve(false);
        }
      }}
    >
      <div className="modal-box max-w-sm border border-base-300">
        <h2 id="discard-confirm-title" className="text-base font-semibold mb-2">
          {dict.discardDialog.title}
        </h2>
        <p className="text-sm text-base-content/80 mb-4">{dict.discardDialog.message}</p>
        <div className="modal-action mt-4">
          <button
            type="button"
            autoFocus
            className="btn btn-sm"
            onClick={() => settle(false)}
          >
            {dict.discardDialog.cancelAction}
          </button>
          <button
            type="button"
            className="btn btn-warning btn-sm"
            onClick={() => settle(true)}
          >
            {dict.discardDialog.discardAction}
          </button>
        </div>
      </div>
    </dialog>
  );
}
