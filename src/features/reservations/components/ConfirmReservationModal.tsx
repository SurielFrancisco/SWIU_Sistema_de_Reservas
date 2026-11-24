import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CalendarDays, CheckCircle2, Clock, Loader2, MapPin, Users, X } from 'lucide-react';

interface ConfirmReservationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  restaurantName: string;
  date: string;
  time: string;
  guests: number;
  tableLabel?: string;
  methodLabel: string;
}

export default function ConfirmReservationModal({
  isOpen,
  onClose,
  onConfirm,
  restaurantName,
  date,
  time,
  guests,
  tableLabel,
  methodLabel,
}: ConfirmReservationModalProps) {
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setBusy(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const handleConfirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  };

  const rows = [
    { icon: CalendarDays, label: 'Fecha', value: date },
    { icon: Clock, label: 'Hora', value: time },
    { icon: Users, label: 'Personas', value: String(guests) },
    ...(tableLabel ? [{ icon: MapPin, label: 'Mesa', value: tableLabel }] : []),
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={busy ? undefined : onClose}
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            initial={{ opacity: 0, scale: 0.97, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 16 }}
            className="relative max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 text-gray-900 shadow-2xl md:p-8"
          >
            {!busy && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar"
                className="absolute right-4 top-4 rounded-full p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50">
              <CheckCircle2 className="h-6 w-6 text-emerald-600" />
            </div>
            <h2 id="confirm-title" className="mt-4 font-serif text-2xl">¿Confirmar tu reservación?</h2>
            <p className="mt-1 text-sm text-gray-500">
              Revisa los datos antes de continuar. Esta modalidad no tiene costo.
            </p>

            <div className="mt-5 rounded-xl border border-gray-200 bg-[#f6f9fc] p-4">
              <p className="font-semibold">{restaurantName}</p>
              <p className="text-xs text-gray-500">{methodLabel}</p>
              <dl className="mt-3 space-y-2 text-sm">
                {rows.map(({ icon: Icon, label, value }) => (
                  <div key={label} className="flex items-center justify-between gap-3">
                    <dt className="flex items-center gap-2 text-gray-500"><Icon className="h-4 w-4" />{label}</dt>
                    <dd className="font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                className="h-11 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={busy}
                className="flex h-11 items-center justify-center gap-2 rounded-lg bg-brand-primary text-sm font-semibold text-white hover:bg-black disabled:opacity-80"
              >
                {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Reservando…</> : 'Sí, reservar'}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
