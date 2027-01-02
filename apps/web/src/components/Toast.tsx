"use client";

import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";

type Kind = "ok" | "err";
const ToastContext = createContext<(kind: Kind, text: string) => void>(() => {});

/** Short messages that confirm what a click did. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; kind: Kind; text: string }[]>([]);
  const nextId = useRef(0);

  const show = useCallback((kind: Kind, text: string) => {
    const id = ++nextId.current;
    setToasts((list) => [...list.slice(-2), { id, kind, text }]);
    window.setTimeout(
      () => setToasts((list) => list.filter((item) => item.id !== id)),
      kind === "ok" ? 3000 : 6000
    );
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4 md:bottom-8 print:hidden"
      >
        {toasts.map((toast) => (
          <p
            key={toast.id}
            className={`animate-rise max-w-md rounded-xl px-4 py-2 text-label text-white shadow-lg ${toast.kind === "ok" ? "bg-ink" : "bg-warn"}`}
          >
            {toast.text}
          </p>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
