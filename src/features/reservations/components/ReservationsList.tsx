import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { cancelReservation, hydrateReservations } from '../store/reservationsSlice';
import { cancelReservation as cancelReservationApi, getMyReservations, mapReservation } from '@/lib/api/reservations';
import { ApiError, describeApiError } from '@/lib/api/client';
import { CalendarDays, Clock, Users, MapPin, XCircle, User, CheckCircle2, AlertTriangle, Utensils } from 'lucide-react';
import type { ReservationDetails } from '../types';
import { motion, AnimatePresence } from 'framer-motion';

/** Restaurante de la reserva: nombre con enlace a su página de reservas. */
function RestaurantName({ reservation, muted = false }: { reservation: ReservationDetails; muted?: boolean }) {
  if (!reservation.restaurantName) return null;
  return (
    <Link
      to={`/restaurant/${reservation.restaurantId}`}
      className={`mb-4 inline-flex max-w-full items-center gap-2 font-serif text-lg font-medium transition-colors hover:underline ${
        muted ? 'text-gray-500' : 'text-brand-primary'
      }`}
      title={`Ver ${reservation.restaurantName}`}
    >
      <Utensils className="h-4 w-4 shrink-0 opacity-60" aria-hidden="true" />
      <span className="truncate">{reservation.restaurantName}</span>
    </Link>
  );
}

export default function ReservationsList() {
  const dispatch = useAppDispatch();
  const reservations = useAppSelector((state) => state.reservations.reservations);
  const token = useAppSelector((state) => state.auth.token);
  const userName = useAppSelector((state) => state.auth.userName);

  const [reservationToCancel, setReservationToCancel] = useState<string | null>(null);
  const cancelDialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const cancelTarget = reservations.find((item) => item.id === reservationToCancel);
  const upcomingReservations = reservations.filter(
    (r) => r.status === 'upcoming' || r.status === 'checked_in' || r.status === 'pending_payment',
  );
  const pastOrCancelled = reservations.filter(
    (r) => r.status === 'completed' || r.status === 'cancelled' || r.status === 'no_show',
  );

  // El error de cancelación vive dentro del diálogo y se borra al cerrarlo. Antes era un
  // aviso fijo en la parte superior sin forma de cerrarlo: seguía visible tras cerrar el
  // diálogo y solo desaparecía con una cancelación exitosa.
  const [cancelError, setCancelError] = useState<string | null>(null);
  // La API dijo que esta reserva ya no se puede cancelar (fuera de plazo o de pago): reintentar no sirve.
  const [cancelBlocked, setCancelBlocked] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const cancellingRef = useRef(false);

  const handleCancel = (id: string) => {
    setCancelError(null);
    setCancelBlocked(false);
    setReservationToCancel(id);
  };

  const closeCancelDialog = () => {
    if (cancellingRef.current) return;
    setReservationToCancel(null);
    setCancelError(null);
    setCancelBlocked(false);
  };

  const confirmCancel = async () => {
    if (!reservationToCancel || cancellingRef.current) return;
    if (!token) {
      setCancelError('Inicia sesión con la cuenta que creó la reserva para poder cancelarla.');
      setCancelBlocked(true);
      return;
    }
    cancellingRef.current = true;
    setCancelling(true);
    setCancelError(null);
    try {
      await cancelReservationApi(token, reservationToCancel);
      dispatch(cancelReservation(reservationToCancel));
      setReservationToCancel(null);
    } catch (error) {
      setCancelError(describeApiError(error, 'No se pudo cancelar la reserva. Inténtalo de nuevo.'));
      // 409: la reserva ya no se puede cancelar (fuera de plazo, de pago o ya cambió de estado,
      // p. ej. cancelada en otra pestaña o registrada por recepción). Reintentar no sirve y la
      // lista estaba desactualizada: se vuelve a pedir a la API para mostrar el estado real.
      const conflict = error instanceof ApiError && error.status === 409;
      setCancelBlocked(conflict);
      if (conflict && token) {
        getMyReservations(token)
          .then(({ reservas }) => dispatch(hydrateReservations(reservas.map((item) => mapReservation(item, userName)))))
          .catch(() => undefined);
      }
    } finally {
      cancellingRef.current = false;
      setCancelling(false);
    }
  };

  // Escape usa siempre la versión actual de `closeCancelDialog` (respeta «cancelando…»).
  const closeRef = useRef(closeCancelDialog);
  useEffect(() => {
    closeRef.current = closeCancelDialog;
  });

  useEffect(() => {
    if (!reservationToCancel) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    cancelDialogRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeRef.current();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [reservationToCancel]);

  return (
    <>
      <div className="flex-1 bg-gray-50/50 p-6 md:p-8 rounded-3xl overflow-y-auto relative">
        <div className="max-w-5xl mx-auto space-y-8">
          
          {reservations.length === 0 ? (
            <EmptyState />
          ) : (
            <>
              {/* Próximas Reservas */}
              <section>
                <h3 className="text-xl font-medium text-gray-900 mb-6 flex items-center gap-2">
                  <CalendarDays className="w-5 h-5 text-brand-primary" />
                  Próximas Reservas
                  <span className="bg-brand-primary/10 text-brand-primary text-xs font-bold px-2.5 py-0.5 rounded-full ml-2">
                    {upcomingReservations.length}
                  </span>
                </h3>
                <div className="grid gap-6" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
                  <AnimatePresence>
                    {upcomingReservations.map((res) => (
                      <motion.div
                        key={res.id}
                        layout
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group"
                      >
                        <div className="absolute top-0 left-0 w-1 h-full bg-emerald-500" />

                        <RestaurantName reservation={res} />

                        <div className="flex justify-between items-start mb-4">
                          <div>
                            {res.status === 'checked_in' ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wide uppercase text-blue-700 bg-blue-50 px-2.5 py-1 rounded-full mb-3">
                                <CheckCircle2 className="w-3 h-3" /> En restaurante
                              </span>
                            ) : res.status === 'pending_payment' ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wide uppercase text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full mb-3">
                                <Clock className="w-3 h-3" /> Pendiente de pago
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wide uppercase text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full mb-3">
                                <CheckCircle2 className="w-3 h-3" /> Confirmada
                              </span>
                            )}
                            <h4 className="font-medium text-gray-900 text-lg">{res.date}</h4>
                            <div className="text-brand-primary font-bold text-xl mt-0.5">{res.time}</div>
                          </div>
                          <div className="h-12 min-w-[3rem] px-3 shrink-0 bg-brand-secondary rounded-xl flex items-center justify-center font-serif text-lg font-medium text-brand-primary border border-gray-100 whitespace-nowrap">
                            {res.tableLabel}
                          </div>
                        </div>

                        <div className="space-y-2.5 py-4 border-t border-b border-gray-50 my-4">
                          <div className="flex items-center gap-3 text-sm text-gray-600">
                            <User className="w-4 h-4 text-gray-400" />
                            <span className="font-medium text-gray-900">{res.customerName}</span>
                          </div>
                          <div className="flex items-center gap-3 text-sm text-gray-600">
                            <Users className="w-4 h-4 text-gray-400" />
                            <span>{res.guests} personas</span>
                          </div>
                          {res.paymentStatus === 'paid' && (
                            <div className="flex items-center gap-3 text-sm text-emerald-700">
                              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                              <span>Anticipo pagado · ${res.depositAmount} MXN</span>
                            </div>
                          )}
                          <div className="flex items-center gap-3 text-sm text-gray-600">
                            <MapPin className="w-4 h-4 text-gray-400" />
                            <span>Mesa {res.tableLabel}</span>
                          </div>
                        </div>

                        <div className="flex gap-3">
                          {(res.status === 'upcoming' || res.status === 'pending_payment') && (
                            <button 
                              onClick={() => handleCancel(res.id)}
                              className="flex-1 py-3 px-4 rounded-xl font-medium text-sm text-white bg-red-600 hover:bg-red-700 transition-colors shadow-sm"
                            >
                              Cancelar Reserva
                            </button>
                          )}
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                  
                  {upcomingReservations.length === 0 && (
                    <div className="col-span-full p-8 text-center bg-white rounded-2xl border border-dashed border-gray-200">
                      <p className="text-gray-500 text-sm">No tienes reservas próximas.</p>
                    </div>
                  )}
                </div>
              </section>

              {/* Historial / Canceladas */}
              {pastOrCancelled.length > 0 && (
                <section className="pt-8 mt-8 border-t border-gray-200">
                  <h3 className="text-xl font-medium text-gray-500 mb-6 flex items-center gap-2">
                    <Clock className="w-5 h-5 text-gray-400" />
                    Historial de Reservas
                  </h3>
                  <div className="grid gap-6 opacity-85" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
                    {pastOrCancelled.map((res) => (
                      <div key={res.id} className="bg-gray-50 p-6 rounded-2xl border border-gray-200">
                        <RestaurantName reservation={res} muted />
                        <div className="flex justify-between items-start mb-4">
                          <div>
                            {res.status === 'completed' ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wide uppercase text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full mb-3">
                                <CheckCircle2 className="w-3 h-3" /> Completada
                              </span>
                            ) : res.status === 'no_show' ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wide uppercase text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full mb-3">
                                <AlertTriangle className="w-3 h-3" /> No asistió
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wide uppercase text-red-600 bg-red-50 px-2.5 py-1 rounded-full mb-3">
                                <XCircle className="w-3 h-3" /> Cancelada
                              </span>
                            )}
                            <h4 className="font-medium text-gray-500">{res.date}</h4>
                            <div className="text-gray-400 font-medium mt-0.5">{res.time}</div>
                          </div>
                          <div className="text-gray-400 font-medium">Mesa {res.tableLabel}</div>
                        </div>
                        <div className="text-sm text-gray-500 flex items-center gap-2">
                           <User className="w-3.5 h-3.5" /> {res.customerName}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>

      <AnimatePresence>
        {reservationToCancel && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeCancelDialog}
              className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              ref={cancelDialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="cancel-reservation-title"
              tabIndex={-1}
              className="relative max-h-[92dvh] w-full max-w-md overflow-y-auto bg-white rounded-2xl shadow-2xl p-6 md:p-8 text-center"
            >
              <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <AlertTriangle className="w-8 h-8 text-red-600" />
              </div>
              <h2 id="cancel-reservation-title" className="text-xl font-bold text-gray-900 mb-2">
                ¿Cancelar Reserva?
              </h2>
              <p className={`text-gray-500 text-sm ${cancelError ? 'mb-4' : 'mb-8'}`}>
                {cancelTarget
                  ? `${cancelTarget.restaurantName ? `Tu reserva en ${cancelTarget.restaurantName}` : 'Tu reserva'} del ${cancelTarget.date} a las ${cancelTarget.time}. `
                  : ''}
                Esta acción liberará la mesa de forma definitiva.
              </p>

              {cancelError && (
                <p
                  role="alert"
                  className="mb-6 text-sm text-red-700"
                >
                  {cancelError}
                </p>
              )}

              <div className="flex gap-3">
                <button
                  onClick={closeCancelDialog}
                  disabled={cancelling}
                  className="flex-1 py-3 px-4 rounded-xl font-medium text-sm text-gray-700 bg-gray-100 hover:bg-gray-200 transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {cancelBlocked ? 'Cerrar' : 'Mantener'}
                </button>
                <button
                  onClick={confirmCancel}
                  disabled={cancelling || cancelBlocked}
                  className="flex-1 py-3 px-4 rounded-xl font-medium text-sm text-white bg-red-600 hover:bg-red-700 transition-colors shadow-sm disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {cancelling ? 'Cancelando…' : cancelError && !cancelBlocked ? 'Reintentar' : 'Sí, Cancelar'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}

function EmptyState() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex h-[60vh] flex-col items-center justify-center rounded-3xl border border-gray-100 bg-white p-12 text-center shadow-sm"
    >
      <div className="mb-6 flex h-24 w-24 items-center justify-center rounded-full bg-brand-secondary/50">
        <CalendarDays className="h-10 w-10 text-brand-primary/50" />
      </div>
      <h3 className="mb-2 font-serif text-2xl font-medium text-gray-900">Aún no tienes reservas</h3>
      <p className="max-w-sm text-gray-500">Explora nuestro plano interactivo y encuentra la mesa perfecta para tu próxima visita.</p>
    </motion.div>
  );
}
