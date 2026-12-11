import { type ComponentChildren } from 'preact';
import { useEffect, useId, useRef } from 'preact/hooks';

export interface ModalDialogProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  error?: string | null;
  footer?: ComponentChildren;
  size?: 'sm' | 'md' | 'lg';
  testId?: string;
  children: ComponentChildren;
}

/**
 * Shared accessible modal dialog primitive built on native <dialog> + showModal(),
 * closedby="any" + Safari backdrop-click fallback, overscroll-behavior: contain,
 * pinned header/footer, scrollable body, and inline role="alert" error banner.
 */
export function ModalDialog({
  open,
  title,
  subtitle,
  onClose,
  error,
  footer,
  size = 'md',
  testId,
  children,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          dialog.setAttribute('open', '');
        }
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      onClose();
    };

    // Fallback for browsers without native `closedby="any"` support (e.g., Safari)
    const supportsClosedBy =
      typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype;

    const handleBackdropClick = (event: MouseEvent) => {
      if (supportsClosedBy) return;
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) {
        dialog.close();
      }
    };

    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('click', handleBackdropClick);
    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('click', handleBackdropClick);
    };
  }, [onClose]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      class={`cf-dialog cf-dialog--${size}`}
      aria-labelledby={titleId}
      data-testid={testId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div class="cf-dialog__frame">
        <header class="cf-dialog__header">
          <div class="cf-dialog__titles">
            <h2 id={titleId} class="cf-dialog__title">
              {title}
            </h2>
            {subtitle && <p class="cf-dialog__subtitle">{subtitle}</p>}
          </div>
          <button
            type="button"
            class="cf-icon-btn"
            aria-label="Close dialog"
            onClick={() => dialogRef.current?.close()}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M18 6L6 18M6 6l12 12" stroke-linecap="round" />
            </svg>
          </button>
        </header>

        {error && (
          <div class="cf-dialog__alert" role="alert">
            {error}
          </div>
        )}

        <div class="cf-dialog__body">{children}</div>

        {footer && <footer class="cf-dialog__footer">{footer}</footer>}
      </div>
    </dialog>
  );
}
