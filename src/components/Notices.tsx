import { useEffect } from 'react';
import { X } from 'lucide-react';

/** Avisos temporales abajo a la derecha; se cierran solos y no empujan el contenido. */
export default function Notices({
  error,
  success,
  onDismiss,
}: {
  error?: string;
  success?: string;
  onDismiss: () => void;
}) {
  const message = error || success;
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(onDismiss, error ? 8000 : 4500);
    return () => window.clearTimeout(timer);
  }, [message, error, onDismiss]);

  if (!message) return null;
  return (
    <div
      role={error ? 'alert' : 'status'}
      className="fixed bottom-6 right-6 z-[90] flex max-w-sm items-start gap-3 rounded-2xl border border-border bg-card py-3.5 pl-4 pr-3 text-sm text-brand-primary shadow-xl"
    >
      <span
        aria-hidden="true"
        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${error ? 'bg-red-600' : 'bg-emerald-600'}`}
      />
      <span className="min-w-0 flex-1 leading-relaxed">{message}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Cerrar aviso"
        className="rounded-full p-1 text-gray-500 transition-colors hover:text-brand-primary"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
