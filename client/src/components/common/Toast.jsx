import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, CircleAlert, X } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const timer = useRef(null);
  const nextId = useRef(0);
  const notify = useCallback((message, tone = 'success') => {
    if (timer.current) window.clearTimeout(timer.current);
    const id = ++nextId.current;
    setToast({ message, tone, id });
    timer.current = window.setTimeout(() => {
      setToast((current) => current?.id === id ? null : current);
    }, 4200);
  }, []);
  const dismiss = useCallback(() => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    setToast(null);
  }, []);
  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);
  const value = useMemo(() => ({ notify }), [notify]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 flex max-w-sm items-start gap-3 rounded-lg border bg-white px-4 py-3 shadow-lg ${
            toast.tone === 'error' ? 'border-red-200 text-red-700' : 'border-green-200 text-green-700'
          }`}
        >
          {toast.tone === 'error' ? <CircleAlert size={18} /> : <CheckCircle2 size={18} />}
          <p className="flex-1 text-sm">{toast.message}</p>
          <button type="button" aria-label="Dismiss notification" onClick={dismiss}>
            <X size={16} />
          </button>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used within ToastProvider');
  return context;
}
