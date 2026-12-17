import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import type { ToastData } from '../../hooks/useNotifications';

interface ToastProps {
  toast: ToastData | null;
  onDismiss: () => void;
}

const EASE_DAMPED: [number, number, number, number] = [0.22, 1, 0.36, 1];

function getStatusDotClass(type?: ToastData['type']): string {
  switch (type) {
    case 'success':
      return 'bg-emerald-500';
    case 'warning':
      return 'bg-amber-500';
    case 'error':
      return 'bg-rose-500';
    case 'reminder':
      return 'bg-sky-500';
    default:
      return 'bg-[var(--primary)]';
  }
}

export const Toast: React.FC<ToastProps> = ({ toast, onDismiss }) => {
  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          key="global-toast"
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 16, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10, scale: 0.97 }}
          transition={{ duration: 0.22, ease: EASE_DAMPED }}
          className="fixed bottom-6 right-6 z-[110] max-w-sm w-[calc(100vw-2rem)] sm:w-auto"
        >
          <div className="px-4 py-3 rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-lg flex items-start gap-3">
            <span
              className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${getStatusDotClass(toast.type)}`}
            />
            <div className="flex-1 min-w-0">
              <h4 className="text-[13px] font-semibold text-[var(--text-primary)] leading-snug">
                {toast.title}
              </h4>
              {toast.body && (
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                  {toast.body}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss notification"
              className="p-1 -mr-1 -mt-0.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-muted)] transition-colors cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
