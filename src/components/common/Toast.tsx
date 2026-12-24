import React, { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle2, AlertCircle, Info, X, Undo2 } from 'lucide-react';
import { triggerHaptic } from '../../lib/haptics';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title?: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}

interface Props {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<Props> = ({ toasts, onDismiss }) => {
  return (
    <div className="fixed top-[max(0.85rem,env(safe-area-inset-top))] left-3 right-3 sm:top-auto sm:bottom-[max(1.5rem,env(safe-area-inset-bottom))] sm:left-auto sm:right-4 z-[70] flex flex-col gap-2 max-w-sm sm:w-full mx-auto sm:mx-0 pointer-events-none">
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
        ))}
      </AnimatePresence>
    </div>
  );
};

const ToastItem: React.FC<{ toast: ToastMessage; onDismiss: (id: string) => void }> = ({
  toast,
  onDismiss,
}) => {
  const duration = toast.durationMs ?? (toast.onAction ? 5500 : 4200);
  const actionRanRef = useRef(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      onDismiss(toast.id);
    }, duration);
    return () => clearTimeout(timer);
  }, [toast.id, duration, onDismiss]);

  const icons = {
    success: <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />,
    error: <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />,
    info: <Info className="w-5 h-5 text-sky-400 shrink-0" />,
  };

  const borderStyles = {
    success: 'border-emerald-400/35 bg-[#09211A]/94 text-emerald-50',
    error: 'border-rose-400/35 bg-[#260B12]/94 text-rose-50',
    info: 'border-sky-400/30 bg-[#0F172A]/95 text-slate-100',
  };

  const barColors = {
    success: 'bg-emerald-400/80',
    error: 'bg-rose-400/80',
    info: 'bg-sky-400/80',
  };

  const handleActionClick = () => {
    if (actionRanRef.current || !toast.onAction) return;
    actionRanRef.current = true;
    triggerHaptic('medium');
    toast.onAction();
    onDismiss(toast.id);
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: -14, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -10, scale: 0.94 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className={`pointer-events-auto relative overflow-hidden flex items-center gap-3 p-3.5 rounded-2xl border shadow-2xl backdrop-blur-xl ${borderStyles[toast.type]}`}
      role="status"
      aria-live="polite"
    >
      {icons[toast.type]}
      <div className="flex-1 min-w-0 text-sm">
        {toast.title && <p className="font-bold text-white leading-tight truncate">{toast.title}</p>}
        <p className="opacity-95 text-xs sm:text-[13px] mt-0.5 leading-snug">{toast.message}</p>
      </div>

      {toast.actionLabel && toast.onAction && (
        <button
          type="button"
          onClick={handleActionClick}
          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-extrabold tracking-tight transition-colors active:scale-95 cursor-pointer border border-white/15"
        >
          <Undo2 className="w-3.5 h-3.5" />
          <span>{toast.actionLabel}</span>
        </button>
      )}

      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        className="opacity-60 hover:opacity-100 text-white p-1 rounded-lg transition-opacity cursor-pointer shrink-0"
        aria-label="Dismiss toast"
      >
        <X className="w-4 h-4" />
      </button>

      {/* Auto-dismiss progress hairline */}
      <span
        aria-hidden="true"
        className={`rk-toast-progress absolute bottom-0 left-0 right-0 h-[2px] origin-left ${barColors[toast.type]}`}
        style={{ animationDuration: `${duration}ms` }}
      />
    </motion.div>
  );
};
