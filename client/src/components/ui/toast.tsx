'use client';

import { CheckCircle2, CircleAlert, Info, X } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { cn } from '@/lib/cn';

type ToastVariant = 'success' | 'error' | 'info';

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
  closing?: boolean;
}

interface ToastContextValue {
  toast: (input: { title: string; description?: string; variant?: ToastVariant }) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);
const EXIT_MS = 200;

const styles: Record<ToastVariant, { icon: typeof Info; className: string }> = {
  success: { icon: CheckCircle2, className: 'text-paid' },
  error: { icon: CircleAlert, className: 'text-danger' },
  info: { icon: Info, className: 'text-primary' },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers) {
        window.clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const dismiss = useCallback((id: string) => {
    setToasts((current) =>
      current.map((item) => (item.id === id ? { ...item, closing: true } : item)),
    );
    const timer = window.setTimeout(() => {
      timersRef.current.delete(timer);
      setToasts((current) => current.filter((item) => item.id !== id));
    }, EXIT_MS);
    timersRef.current.add(timer);
  }, []);

  const toast = useCallback<ToastContextValue['toast']>(
    ({ title, description, variant = 'info' }) => {
      const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      setToasts((current) => [...current.slice(-3), { id, title, description, variant }]);
      const timer = window.setTimeout(() => {
        timersRef.current.delete(timer);
        dismiss(id);
      }, 4200);
      timersRef.current.add(timer);
    },
    [dismiss],
  );

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed bottom-4 right-4 z-[70] flex w-[min(92vw,360px)] flex-col gap-2"
        role="region"
        aria-label="Notifications"
      >
        {toasts.map((item) => {
          const meta = styles[item.variant];
          const Icon = meta.icon;
          return (
            <div
              key={item.id}
              role="status"
              data-state={item.closing ? 'closed' : 'open'}
              className="ledger-toast pointer-events-auto flex items-start gap-2.5 rounded-xl border border-line bg-paper px-3.5 py-2.5 shadow-[var(--shadow-pop)]"
            >
              <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', meta.className)} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-ink">{item.title}</p>
                {item.description && (
                  <p className="mt-0.5 text-[11px] leading-4 text-muted">{item.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Dismiss notification"
                className="-mr-1 -mt-0.5 flex h-6 w-6 items-center justify-center rounded-md text-subtle transition-[background-color,color,transform] duration-[160ms] ease-[var(--ease-out)] hover:bg-surface hover:text-ink active:scale-[0.97]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside ToastProvider');
  return context;
}
