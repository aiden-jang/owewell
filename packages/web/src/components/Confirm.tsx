import {
  createContext,
  useCallback,
  useContext,
  useId,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from 'react';
import { useDialogFocus } from '../lib/useDialogFocus';
import { Icon } from './Icon';

interface ConfirmOptions {
  title: string;
  body?: ReactNode;
  comparison?: { heading: string; subtitle: string; content: ReactNode };
  confirmLabel?: string;
  cancelLabel?: string;
  onDismiss?: () => void;
  alternative?: { label: string; onSelect: () => void };
  signal?: AbortSignal;
  /** 'danger' paints the confirm button in the accent color for destructive actions. */
  tone?: 'danger' | 'default';
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

interface Pending extends ConfirmOptions {
  resolve: (ok: boolean) => void;
  detach: () => void;
}

/** A promise-based replacement for window.confirm, themed to match the app. */
export function ConfirmProvider({ children }: { children: ReactNode }): ReactNode {
  const [pending, setPending] = useState<Pending | null>(null);
  const active = useRef<Pending | null>(null);

  const settle = useCallback((ok: boolean, dismissed = false): void => {
    const current = active.current;
    active.current = null;
    current?.detach();
    setPending(null);
    if (dismissed) current?.onDismiss?.();
    current?.resolve(ok);
  }, []);

  const confirm = useCallback<ConfirmFn>(
    (options) => {
      if (options.signal?.aborted) return Promise.resolve(false);
      if (active.current) {
        options.onDismiss?.();
        return Promise.resolve(false);
      }
      return new Promise<boolean>((resolve) => {
        const abort = () => settle(false);
        active.current = {
          ...options,
          resolve,
          detach: () => options.signal?.removeEventListener('abort', abort),
        };
        options.signal?.addEventListener('abort', abort, { once: true });
        setPending(active.current);
      });
    },
    [settle],
  );

  const dialogRef = useRef<HTMLDivElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const bodyId = useId();
  const comparison = pending?.comparison;

  const dismiss = useCallback(() => settle(false, true), [settle]);
  useDialogFocus(dialogRef, pending !== null, dismiss, () =>
    pending?.onDismiss ? null : pending?.tone === 'danger' ? cancelRef.current : confirmRef.current,
  );

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {pending && (
        <div
          className={`animate-fade fixed inset-0 flex items-end justify-center bg-black/55 backdrop-blur-sm sm:items-center ${comparison ? 'sheet-backdrop z-60' : 'z-50 sm:p-4'}`}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) dismiss();
          }}
        >
          {/* The dialog is the panel, not the backdrop: a trap that includes the backdrop would
              have nothing to trap against, and aria-modal belongs on the thing being modal. */}
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={pending.title}
            aria-describedby={pending.body ? bodyId : undefined}
            tabIndex={-1}
            /* Fade in without moving the answer while somebody is trying to press it. */
            className={
              comparison
                ? 'sheet-dialog notes-sheet animate-fade surface flex w-full min-w-0 flex-col overflow-hidden'
                : 'animate-fade surface max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-sheet p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-xl shadow-black/40 sm:max-w-sm sm:rounded-sheet sm:pb-6'
            }
          >
            {comparison ? (
              <>
                <div className="sheet-header flex items-center justify-between">
                  <div className="min-w-0">
                    <h2>{comparison.heading}</h2>
                    <p className="truncate">{comparison.subtitle}</p>
                  </div>
                  <button
                    type="button"
                    onClick={dismiss}
                    aria-label="Decide later"
                    title="Decide later"
                    className="tap grid place-items-center rounded-full"
                  >
                    <Icon name="x" size={18} />
                  </button>
                </div>
                <div
                  className="sheet-content offline-review overflow-y-auto"
                  tabIndex={0}
                  role="region"
                  aria-label="Compare versions"
                >
                  <p id={bodyId} className="text-muted">
                    {pending.body}
                  </p>
                  {comparison.content}
                </div>
              </>
            ) : (
              <>
                <h2 className="break-words font-display text-xl font-semibold tracking-tight">
                  {pending.title}
                </h2>
                {pending.body && (
                  <p id={bodyId} className="mt-2 text-sm text-muted">
                    {pending.body}
                  </p>
                )}
              </>
            )}
            {pending.alternative && (
              <button
                type="button"
                className="tap mt-3 text-sm font-medium text-accent underline underline-offset-4"
                onClick={() => {
                  const alternative = pending.alternative;
                  settle(false);
                  requestAnimationFrame(() => alternative?.onSelect());
                }}
              >
                {pending.alternative.label}
              </button>
            )}
            <div className={comparison ? 'offline-actions' : 'mt-6 flex flex-wrap justify-end gap-2'}>
              {pending.onDismiss && !comparison && (
                <button
                  type="button"
                  onClick={dismiss}
                  className="tap px-3 py-2 text-sm font-medium text-muted hover:underline"
                >
                  Decide later
                </button>
              )}
              <button
                ref={cancelRef}
                type="button"
                onClick={() => settle(false)}
                className="min-h-11 rounded-control border border-control-line px-4 py-2 text-sm font-medium transition hover:bg-canvas active:scale-[0.98]"
              >
                {pending.cancelLabel ?? 'Cancel'}
              </button>
              <ConfirmButton buttonRef={confirmRef} tone={pending.tone} onClick={() => settle(true)}>
                {pending.confirmLabel ?? 'Confirm'}
              </ConfirmButton>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}

function ConfirmButton({
  tone,
  onClick,
  children,
  buttonRef,
}: {
  tone: 'danger' | 'default' | undefined;
  onClick: () => void;
  children: ReactNode;
  /** Handed up so the dialog can open with the answer under the cursor. Not named `ref`: on a
   *  React 18 function component that is a reserved prop and arrives as undefined. */
  buttonRef: Ref<HTMLButtonElement>;
}): ReactNode {
  const base = 'min-h-11 rounded-control px-4 py-2 text-sm font-semibold transition active:scale-[0.98]';
  const color =
    tone === 'danger' ? 'bg-neg-solid text-white hover:brightness-110' : 'btn-gradient hover:opacity-90';
  return (
    <button ref={buttonRef} type="button" onClick={onClick} className={`${base} ${color}`}>
      {children}
    </button>
  );
}

export function useConfirm(): ConfirmFn {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm must be used within a ConfirmProvider');
  return ctx;
}
