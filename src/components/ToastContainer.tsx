import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useApp();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className={`pointer-events-auto flex items-start gap-3 p-4 rounded-xl border shadow-lg transition-all ${
            toast.type === 'success'
              ? 'bg-[#173F35] text-[#F7F5ED] border-[#285B48]'
              : toast.type === 'error'
              ? 'bg-[#3B1818] text-[#F7F5ED] border-red-700/50'
              : 'bg-white dark:bg-[#17211D] text-[#252C29] dark:text-[#F2EFE5] border-[#252C29]/15 dark:border-white/15'
          }`}
        >
          <span className="mt-0.5 shrink-0">
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-[#A8B99A]" />
            ) : toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-red-300" />
            ) : (
              <Info className="w-4 h-4 text-[#285B48] dark:text-[#C5A66A]" />
            )}
          </span>
          <p className="text-sm leading-snug flex-1">{toast.message}</p>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss notification"
            className="p-0.5 opacity-70 hover:opacity-100 transition-opacity cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
};
