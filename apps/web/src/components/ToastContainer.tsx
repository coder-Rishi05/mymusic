import { X } from 'lucide-react';
import { useToastStore } from '../stores/useToastStore';

export function ToastContainer() {
  const { toasts, dismissToast } = useToastStore();

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed right-3 top-3 z-[9990] flex flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="pixel-box pointer-events-auto flex items-center gap-2.5 rounded-lg border px-3 py-2 text-xs shadow-xl"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor:
              t.kind === 'error'
                ? 'var(--danger)'
                : t.kind === 'success'
                  ? 'var(--accent)'
                  : 'var(--border)',
            color: 'var(--fg)',
          }}
        >
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{
              backgroundColor:
                t.kind === 'error'
                  ? 'var(--danger)'
                  : t.kind === 'success'
                    ? 'var(--accent)'
                    : 'var(--accent-2)',
            }}
          />
          <span className="max-w-xs">{t.message}</span>
          <button
            onClick={() => dismissToast(t.id)}
            className="p-0.5 opacity-70 hover:opacity-100"
            aria-label="Dismiss notification"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      ))}
    </div>
  );
}
