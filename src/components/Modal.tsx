import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';

/* Reference-counted scroll lock so stacked modals unlock correctly. */
let lockCount = 0;
function lockScroll() {
  lockCount += 1;
  document.body.classList.add('is-locked');
}
function unlockScroll() {
  lockCount = Math.max(0, lockCount - 1);
  if (lockCount === 0) document.body.classList.remove('is-locked');
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  /** Visual variant / width preset. */
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'search';
  /** Accessible label; pass a string or omit when the panel has its own heading. */
  ariaLabel?: string;
  /** Close when the backdrop is clicked (default true). */
  dismissOnBackdrop?: boolean;
  /** Extra class on the panel. */
  className?: string;
  /** Optional ref to focus on open (e.g. the search input). */
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** z-index layer (search sits above detail if both are open). */
  layer?: number;
  /** Hide the default close button. */
  hideClose?: boolean;
  /** Custom close button label. */
  closeLabel?: string;
}

export function Modal({
  open,
  onClose,
  children,
  size = 'md',
  ariaLabel,
  dismissOnBackdrop = true,
  className = '',
  initialFocusRef,
  layer = 200,
  hideClose = false,
  closeLabel = 'إغلاق',
}: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const pressedBackdrop = useRef(false);
  const reduce = useReducedMotion();

  // Esc + scroll lock + focus management
  useEffect(() => {
    if (!open) return;
    lockScroll();
    const previouslyFocused = document.activeElement as HTMLElement | null;

    const focusTimer = window.setTimeout(() => {
      const target = initialFocusRef?.current ?? panelRef.current?.querySelector<HTMLElement>(FOCUSABLE) ?? panelRef.current;
      target?.focus?.({ preventScroll: true });
    }, 60);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key === 'Tab') {
        const panel = panelRef.current;
        if (!panel) return;
        const nodes = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
          (el) => el.offsetParent !== null || el === document.activeElement,
        );
        if (nodes.length === 0) {
          e.preventDefault();
          panel.focus({ preventScroll: true });
          return;
        }
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        const active = document.activeElement;
        if (e.shiftKey) {
          if (active === first || active === panel || !panel.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown);
      unlockScroll();
      if (previouslyFocused && document.contains(previouslyFocused)) {
        window.setTimeout(() => previouslyFocused.focus({ preventScroll: true }), 0);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return createPortal(
    <AnimatePresence>
      {open ? (
        <div className="modal-layer" style={{ zIndex: layer }} role="presentation">
          <motion.div
            className="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onPointerDown={(e) => {
              pressedBackdrop.current = e.target === e.currentTarget;
            }}
            onClick={(e) => {
              if (dismissOnBackdrop && pressedBackdrop.current && e.target === e.currentTarget) onClose();
            }}
          />
          <div className="modal-viewport">
            <motion.div
              ref={panelRef}
              className={`modal-panel modal-${size} ${className}`}
              role="dialog"
              aria-modal="true"
              aria-label={ariaLabel}
              tabIndex={-1}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 26, scale: 0.965 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.975 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            >
              {!hideClose ? (
                <button type="button" className="modal-close btn btn-icon sm" onClick={onClose} aria-label={closeLabel} title={closeLabel}>
                  <X size={17} />
                </button>
              ) : null}
              {children}
            </motion.div>
          </div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
