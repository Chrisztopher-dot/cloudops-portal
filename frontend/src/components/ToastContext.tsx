import React, { createContext, useCallback, useContext, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";

export type ToastType = "success" | "error" | "info" | "warning";

interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  description?: string;
}

interface ToastContextValue {
  addToast: (type: ToastType, title: string, description?: string) => void;
}

const ToastContext = createContext<ToastContextValue>({
  addToast: () => undefined,
});

export const useToast = () => useContext(ToastContext);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (type: ToastType, title: string, description?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, description }]);
      setTimeout(() => removeToast(id), 4500);
    },
    [removeToast]
  );

  const styleMap: Record<ToastType, { border: string; icon: React.ReactNode }> = {
    success: {
      border: "border-emerald-500/40 bg-[#0c1a18]/95 text-emerald-100",
      icon: <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />,
    },
    error: {
      border: "border-rose-500/45 bg-[#1e0f15]/95 text-rose-100",
      icon: <XCircle className="h-4 w-4 shrink-0 text-rose-400" />,
    },
    warning: {
      border: "border-amber-500/45 bg-[#1d170b]/95 text-amber-100",
      icon: <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />,
    },
    info: {
      border: "border-sky-500/40 bg-[#0d1626]/95 text-sky-100",
      icon: <Info className="h-4 w-4 shrink-0 text-sky-400" />,
    },
  };

  return (
    <ToastContext.Provider value={{ addToast }}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
        {toasts.map((t) => {
          const st = styleMap[t.type];
          return (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border p-3.5 shadow-2xl backdrop-blur-xl transition-all ${st.border}`}
            >
              <div className="mt-0.5">{st.icon}</div>
              <div className="flex-1 text-xs">
                <div className="font-semibold">{t.title}</div>
                {t.description && <div className="mt-0.5 text-[11px] opacity-80">{t.description}</div>}
              </div>
              <button
                onClick={() => removeToast(t.id)}
                className="rounded p-0.5 opacity-60 hover:opacity-100"
                aria-label="Close notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};
