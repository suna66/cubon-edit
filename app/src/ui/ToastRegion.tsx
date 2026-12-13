import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode
} from 'react';
import { EN_DICTIONARY } from '../i18n/en.ts';

export type ToastSeverity = 'error' | 'warning' | 'success';

interface ToastMessage {
  readonly id: number;
  readonly text: string;
  readonly severity: ToastSeverity;
}

type ShowToastFn = (message: string, severity?: ToastSeverity) => void;

const ToastContext = createContext<ShowToastFn | null>(null);

export function useShowToast(): ShowToastFn {
  const fn = useContext(ToastContext);
  if (!fn) {
    throw new Error('useShowToast must be used inside ToastProvider');
  }
  return fn;
}

export function useShowErrorToast(): (message: string) => void {
  const showToast = useShowToast();
  return useCallback((message: string) => showToast(message, 'error'), [showToast]);
}

function severityAlertClass(severity: ToastSeverity): string {
  switch (severity) {
    case 'error':
      return 'alert-error';
    case 'warning':
      return 'alert-warning';
    case 'success':
      return 'alert-success';
  }
}

function ToastItem({
  toast,
  onDismiss,
  closeLabel
}: {
  readonly toast: ToastMessage;
  readonly onDismiss: (id: number) => void;
  readonly closeLabel: string;
}) {
  const timerRef = useRef<number | null>(null);
  const itemRef = useRef<HTMLDivElement | null>(null);

  const scheduleDismiss = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      if (itemRef.current?.contains(document.activeElement)) {
        return;
      }
      onDismiss(toast.id);
    }, 6000);
  }, [onDismiss, toast.id]);

  useEffect(() => {
    scheduleDismiss();
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, [scheduleDismiss]);

  return (
    <div
      ref={itemRef}
      role="alert"
      className={`alert ${severityAlertClass(toast.severity)} shadow-lg min-w-64 max-w-96 py-2.5 px-3 text-sm flex items-start justify-between gap-3`}
      onFocus={() => {
        if (timerRef.current !== null) {
          window.clearTimeout(timerRef.current);
          timerRef.current = null;
        }
      }}
      onBlur={scheduleDismiss}
    >
      <span>{toast.text}</span>
      <button
        type="button"
        className="btn btn-ghost btn-xs shrink-0"
        aria-label={closeLabel}
        onClick={() => onDismiss(toast.id)}
      >
        ×
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { readonly children: ReactNode }) {
  const [toasts, setToasts] = useState<readonly ToastMessage[]>([]);
  const nextIdRef = useRef(1);
  const dict = EN_DICTIONARY;

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback((message: string, severity: ToastSeverity = 'error') => {
    // Suppress background toasts while a modal dialog is open
    if (document.querySelector('dialog:modal')) {
      return;
    }
    const id = nextIdRef.current++;
    setToasts((prev) => [...prev, { id, text: message, severity }]);
  }, []);

  const latestText = toasts.length > 0 ? toasts[toasts.length - 1]!.text : '';

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      <div
        role="region"
        aria-label={dict.notifications.regionLabel}
        className="toast toast-top toast-end z-50 top-14"
      >
        <p className="sr-only">{dict.notifications.regionLabel}</p>
        <div className="sr-only" aria-live="assertive">
          {latestText}
        </div>
        {toasts.map((t) => (
          <ToastItem
            key={t.id}
            toast={t}
            onDismiss={dismiss}
            closeLabel={dict.notifications.closeLabel}
          />
        ))}
      </div>
    </ToastContext.Provider>
  );
}
