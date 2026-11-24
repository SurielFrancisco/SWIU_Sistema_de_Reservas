import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, CreditCard, Loader2, Lock, X } from 'lucide-react';

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Se llama después de que el pago simulado fue aprobado. */
  onComplete: () => void;
  restaurantName: string;
  amount: number;
  concept: string;
}

type Brand = 'visa' | 'mastercard' | 'amex' | null;

function detectBrand(digits: string): Brand {
  if (/^4/.test(digits)) return 'visa';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'mastercard';
  if (/^3[47]/.test(digits)) return 'amex';
  return null;
}

function luhnValid(digits: string) {
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i]);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

export function VisaLogo({ className = 'h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 16" className={className} role="img" aria-label="Visa">
      <text x="0" y="14" fontFamily="Arial, Helvetica, sans-serif" fontWeight="900" fontStyle="italic" fontSize="17" fill="#1A1F71" letterSpacing="-0.5">VISA</text>
    </svg>
  );
}

export function MastercardLogo({ className = 'h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 20" className={className} role="img" aria-label="Mastercard">
      <circle cx="11" cy="10" r="9" fill="#EB001B" />
      <circle cx="21" cy="10" r="9" fill="#F79E1B" />
      <path d="M16 3.1a9 9 0 0 1 0 13.8 9 9 0 0 1 0-13.8Z" fill="#FF5F00" />
    </svg>
  );
}

export function AmexLogo({ className = 'h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 20" className={className} role="img" aria-label="American Express">
      <rect width="40" height="20" rx="3" fill="#2E77BC" />
      <text x="20" y="13.5" textAnchor="middle" fontFamily="Arial, Helvetica, sans-serif" fontWeight="800" fontSize="9" fill="#fff">AMEX</text>
    </svg>
  );
}

function BrandBadge({ brand }: { brand: Brand }) {
  if (brand === 'visa') return <VisaLogo />;
  if (brand === 'mastercard') return <MastercardLogo />;
  if (brand === 'amex') return <AmexLogo />;
  return <CreditCard className="h-5 w-5 text-gray-400" />;
}

const formatMoney = (value: number) =>
  new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(value);

const inputClass =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none transition focus:border-[#635bff] focus:ring-2 focus:ring-[#635bff]/20';

export default function PaymentModal({
  isOpen,
  onClose,
  onComplete,
  restaurantName,
  amount,
  concept,
}: PaymentModalProps) {
  const [name, setName] = useState('');
  const [number, setNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvc, setCvc] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<'form' | 'processing' | 'success'>('form');
  const processingRef = useRef(false);
  const timers = useRef<number[]>([]);

  const digits = number.replace(/\s/g, '');
  const brand = detectBrand(digits);

  useEffect(() => {
    if (!isOpen) return;
    setName('');
    setNumber('');
    setExpiry('');
    setCvc('');
    setErrors({});
    setStatus('form');
    processingRef.current = false;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !processingRef.current) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  const handleNumber = (value: string) => {
    const raw = value.replace(/\D/g, '').slice(0, brand === 'amex' ? 15 : 16);
    const groups = detectBrand(raw) === 'amex' ? [4, 6, 5] : [4, 4, 4, 4];
    const parts: string[] = [];
    let i = 0;
    for (const g of groups) {
      if (raw.length > i) parts.push(raw.slice(i, i + g));
      i += g;
    }
    setNumber(parts.join(' '));
  };

  const handleExpiry = (value: string) => {
    const raw = value.replace(/\D/g, '').slice(0, 4);
    setExpiry(raw.length > 2 ? `${raw.slice(0, 2)}/${raw.slice(2)}` : raw);
  };

  const validate = () => {
    const next: Record<string, string> = {};
    if (name.trim().split(/\s+/).length < 2) next.name = 'Escribe el nombre como aparece en la tarjeta.';
    const expectedLength = brand === 'amex' ? 15 : 16;
    if (digits.length !== expectedLength || !luhnValid(digits)) next.number = 'El número de tarjeta no es válido.';
    const match = /^(\d{2})\/(\d{2})$/.exec(expiry);
    if (!match) {
      next.expiry = 'Usa el formato MM/AA.';
    } else {
      const month = Number(match[1]);
      const year = 2000 + Number(match[2]);
      const now = new Date();
      if (month < 1 || month > 12) next.expiry = 'Mes inválido.';
      else if (year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth() + 1)) next.expiry = 'La tarjeta está vencida.';
    }
    if (cvc.length !== (brand === 'amex' ? 4 : 3)) next.cvc = 'Código inválido.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status !== 'form' || !validate()) return;
    setStatus('processing');
    processingRef.current = true;
    timers.current.push(
      window.setTimeout(() => {
        setStatus('success');
        timers.current.push(
          window.setTimeout(() => {
            processingRef.current = false;
            onComplete();
          }, 1200),
        );
      }, 1800),
    );
  };

  const busy = status !== 'form';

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
            aria-labelledby="payment-title"
            initial={{ opacity: 0, scale: 0.97, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 16 }}
            className="relative grid max-h-[94dvh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white text-gray-900 shadow-2xl md:grid-cols-5"
          >
            {/* Resumen */}
            <aside className="flex flex-col justify-between bg-[#f6f9fc] p-6 md:col-span-2 md:p-8">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">Pagar a</p>
                <p className="mt-1 font-serif text-xl text-gray-900">{restaurantName}</p>
                <p className="mt-6 text-3xl font-semibold tracking-tight text-gray-900">{formatMoney(amount)}</p>
                <p className="mt-1 text-xs text-gray-500">MXN · IVA incluido</p>
                <div className="mt-6 space-y-2 border-t border-gray-200 pt-4 text-sm">
                  <div className="flex justify-between gap-3 text-gray-600">
                    <span>{concept}</span>
                    <span className="shrink-0 font-medium text-gray-900">{formatMoney(amount)}</span>
                  </div>
                  <div className="flex justify-between border-t border-gray-200 pt-3 font-semibold">
                    <span>Total a pagar</span>
                    <span>{formatMoney(amount)}</span>
                  </div>
                </div>
              </div>
            </aside>

            {/* Formulario */}
            <div className="relative p-6 md:col-span-3 md:p-8">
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

              {status === 'success' ? (
                <div className="flex h-full min-h-[320px] flex-col items-center justify-center text-center">
                  <CheckCircle2 className="h-14 w-14 text-emerald-500" />
                  <h2 id="payment-title" className="mt-4 text-xl font-semibold">Pago aprobado</h2>
                  <p className="mt-1 text-sm text-gray-500">Confirmando tu reservación…</p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} noValidate>
                  <h2 id="payment-title" className="text-lg font-semibold">Pagar con tarjeta</h2>
                  <div className="mt-2 flex items-center gap-2">
                    <span className="flex h-7 items-center rounded border border-gray-200 bg-white px-2"><VisaLogo className="h-4" /></span>
                    <span className="flex h-7 items-center rounded border border-gray-200 bg-white px-2"><MastercardLogo className="h-5" /></span>
                    <span className="flex h-7 items-center rounded border border-gray-200 bg-white px-1.5"><AmexLogo className="h-4" /></span>
                  </div>

                  <div className="mt-5 space-y-4">
                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-gray-600">Número de tarjeta</span>
                      <div className="relative">
                        <input
                          inputMode="numeric"
                          autoComplete="cc-number"
                          placeholder="1234 1234 1234 1234"
                          value={number}
                          onChange={(e) => handleNumber(e.target.value)}
                          disabled={busy}
                          className={`${inputClass} pr-14`}
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2"><BrandBadge brand={brand} /></span>
                      </div>
                      {errors.number && <span className="mt-1 block text-xs text-red-600">{errors.number}</span>}
                    </label>

                    <div className="grid grid-cols-2 gap-3">
                      <label className="block">
                        <span className="mb-1 block text-xs font-medium text-gray-600">Vencimiento</span>
                        <input
                          inputMode="numeric"
                          autoComplete="cc-exp"
                          placeholder="MM/AA"
                          value={expiry}
                          onChange={(e) => handleExpiry(e.target.value)}
                          disabled={busy}
                          className={inputClass}
                        />
                        {errors.expiry && <span className="mt-1 block text-xs text-red-600">{errors.expiry}</span>}
                      </label>
                      <label className="block">
                        <span className="mb-1 block text-xs font-medium text-gray-600">CVC</span>
                        <input
                          inputMode="numeric"
                          autoComplete="cc-csc"
                          type="password"
                          placeholder={brand === 'amex' ? '1234' : '123'}
                          value={cvc}
                          onChange={(e) => setCvc(e.target.value.replace(/\D/g, '').slice(0, brand === 'amex' ? 4 : 3))}
                          disabled={busy}
                          className={inputClass}
                        />
                        {errors.cvc && <span className="mt-1 block text-xs text-red-600">{errors.cvc}</span>}
                      </label>
                    </div>

                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-gray-600">Nombre del titular</span>
                      <input
                        autoComplete="cc-name"
                        placeholder="Como aparece en la tarjeta"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        disabled={busy}
                        className={inputClass}
                      />
                      {errors.name && <span className="mt-1 block text-xs text-red-600">{errors.name}</span>}
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#635bff] text-sm font-semibold text-white transition hover:bg-[#5249e6] disabled:opacity-80"
                  >
                    {status === 'processing' ? (
                      <><Loader2 className="h-4 w-4 animate-spin" /> Procesando pago…</>
                    ) : (
                      <><Lock className="h-4 w-4" /> Pagar {formatMoney(amount)}</>
                    )}
                  </button>

                  <p className="mt-4 text-center text-[11px] leading-relaxed text-gray-500">
                    <Lock className="mr-1 inline h-3 w-3" />
                    Pago seguro con cifrado SSL de 256 bits. Los datos de tu tarjeta no se almacenan.
                  </p>
                </form>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
