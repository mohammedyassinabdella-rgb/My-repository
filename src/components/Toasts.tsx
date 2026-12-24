import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Sparkles, X } from 'lucide-react';
import { useLibrary } from '../context/LibraryContext';

export function Toasts() {
  const { toasts, dismissToast } = useLibrary();

  return createPortal(
    <div className="toasts" role="region" aria-label="إشعارات" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            layout
            className={`toast toast-${toast.tone}`}
            initial={{ opacity: 0, y: 22, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            <span className="toast-ico" aria-hidden="true">
              {toast.tone === 'success' ? (
                <CheckCircle2 size={19} />
              ) : toast.tone === 'warn' ? (
                <AlertTriangle size={18} />
              ) : (
                <Sparkles size={18} />
              )}
            </span>
            <p className="toast-msg">{toast.message}</p>
            {toast.action ? (
              <button
                type="button"
                className="toast-action"
                onClick={() => {
                  toast.action?.onClick();
                  dismissToast(toast.id);
                }}
              >
                {toast.action.label}
              </button>
            ) : null}
            <button type="button" className="toast-close" onClick={() => dismissToast(toast.id)} aria-label="إغلاق الإشعار">
              <X size={15} />
            </button>
            <i className="toast-timer" style={{ animationDuration: `${toast.duration}ms` }} aria-hidden="true" />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
