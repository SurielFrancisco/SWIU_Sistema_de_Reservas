import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, Clock, Users, Check, CheckCircle2 } from "lucide-react";
import { useLocation } from "react-router-dom";
import { getRestaurantLayout } from "@/features/restaurants/repository";
import { useAppDispatch, useAppSelector } from "@/app/hooks";
import { getNextReservationSlot, getNextSlotInTimeZone, getZonedMoment, timeToMinutes, weekdayOf } from "@/lib/date";
import { addReservation, selectTable, setDateTime, setDuration, setGuests, setReservationMethod, setReservationZone } from "../store/reservationsSlice";
import { isTableReserved } from "../selectors";
import LoginRequiredModal from "./LoginRequiredModal";
import PaymentModal from "./PaymentModal";
import ConfirmReservationModal from "./ConfirmReservationModal";
import type { ReservationMethod, RestaurantHours, RestaurantLayout, RestaurantSchedule, TableInfo, Weekday } from '@/features/restaurants/types';
import { ApiError } from '@/lib/api/client';
import { createReservation, getAvailability } from '@/lib/api/reservations';
import { getReservationMethods } from '@/lib/api/restaurants';

const TIME_OPTIONS = Array.from({ length: 48 }, (_, i) => {
  const hour24 = Math.floor(i / 2);
  const minute = i % 2 === 0 ? "00" : "30";
  const value = `${String(hour24).padStart(2, "0")}:${minute}`;
  const period = hour24 >= 12 ? "p.m." : "a.m.";
  const hour12 = hour24 === 0 ? 12 : hour24 > 12 ? hour24 - 12 : hour24;
  const label = `${hour12}:${minute} ${period}`;
  return { value, label };
});
const methodOptions: { value: ReservationMethod; label: string }[] = [
  { value: 'automatic-free', label: 'Asignación automática de mesa' },
  { value: 'zone-free', label: 'Elección de zona' },
  { value: 'table-free', label: 'Elección de mesa' },
  { value: 'automatic-fixed-fee', label: 'Asignación automática · $200 MXN' },
  { value: 'per-person-fee', label: 'Tarifa por persona · $75 MXN c/u' },
  { value: 'table-fixed-fee', label: 'Elección de mesa · $250 MXN' },
  { value: 'table-per-person-fee', label: 'Elección de mesa · $90 MXN c/u' },
];
const weekdayByNumber: Weekday[] = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const defaultSchedule: RestaurantSchedule = {
  monday: { enabled: true, open: '00:00', close: '23:30' }, tuesday: { enabled: true, open: '00:00', close: '23:30' },
  wednesday: { enabled: true, open: '00:00', close: '23:30' }, thursday: { enabled: true, open: '00:00', close: '23:30' },
  friday: { enabled: true, open: '00:00', close: '23:30' }, saturday: { enabled: true, open: '00:00', close: '23:30' },
  sunday: { enabled: true, open: '00:00', close: '23:30' },
};

/**
 * Horas de inicio que la API acepta: dentro del horario del día, terminando a más tardar
 * al cierre (inicio + duración ≤ cierre) y no anteriores a `minimum`.
 * `minimum === null` significa que hoy ya no queda ningún horario.
 * Antes se ofrecía hasta la hora exacta de cierre y se ignoraba la duración.
 */
function validStartTimes(hours: RestaurantHours | undefined, duration: number, minimum: string | null | undefined) {
  if (!hours?.enabled || minimum === null) return [];
  const open = timeToMinutes(hours.open);
  const close = timeToMinutes(hours.close);
  return TIME_OPTIONS.filter((option) => {
    const start = timeToMinutes(option.value);
    return start >= open && start + duration <= close && (!minimum || option.value >= minimum);
  });
}

export default function BookingForm({
  restaurantId,
  restaurantName,
  layout: suppliedLayout,
  schedule: suppliedSchedule,
  timeZone,
  onAvailabilityChecked,
  onReservationCreated,
}: {
  restaurantId?: string;
  restaurantName?: string;
  layout?: RestaurantLayout;
  schedule?: RestaurantSchedule;
  /** Zona horaria del restaurante; sin ella se usa la del navegador. */
  timeZone?: string | null;
  onAvailabilityChecked?: (tableIds: string[] | null) => void;
  onReservationCreated?: () => void;
}) {
  const dispatch = useAppDispatch();
  const draft = useAppSelector((state) => state.reservations.draft);
  const auth = useAppSelector((state) => state.auth);
  const managedRestaurant = useAppSelector((state) => state.admin.restaurants.find((restaurant) => restaurant.id === restaurantId));
  const reservations = useAppSelector((state) => state.reservations.reservations);
  const location = useLocation();
  const schedule = suppliedSchedule ?? managedRestaurant?.schedule ?? defaultSchedule;
  const configuredMethods = managedRestaurant?.reservationMethods ?? ['automatic-free', 'table-free'];
  const [serverMethods, setServerMethods] = useState<ReservationMethod[] | null>(null);
  const [fixedMethodPrice, setFixedMethodPrice] = useState<number | null>(null);
  const [personMethodPrice, setPersonMethodPrice] = useState<number | null>(null);
  const [tableFixedPrice, setTableFixedPrice] = useState<number | null>(null);
  const [tablePersonPrice, setTablePersonPrice] = useState<number | null>(null);
  const [serverAvailableTableIds, setServerAvailableTableIds] = useState<string[] | null>(null);
  const [isCheckingAvailability, setIsCheckingAvailability] = useState(false);
  const [availabilityMessage, setAvailabilityMessage] = useState<string | null>(null);
  const availableMethods = methodOptions.filter((method) =>
    (serverMethods ?? configuredMethods).includes(method.value),
  ).map((method) => {
    if (method.value === 'automatic-fixed-fee') {
      return { ...method, label: `Asignación automática · $${fixedMethodPrice ?? 200} MXN` };
    }
    if (method.value === 'per-person-fee') {
      return { ...method, label: `Tarifa por persona · $${personMethodPrice ?? 75} MXN c/u` };
    }
    if (method.value === 'table-fixed-fee') {
      return { ...method, label: `Elección de mesa · $${tableFixedPrice ?? 250} MXN` };
    }
    if (method.value === 'table-per-person-fee') {
      return { ...method, label: `Elección de mesa · $${tablePersonPrice ?? 90} MXN c/u` };
    }
    return method;
  });
  const reservationMethod = availableMethods.some((method) => method.value === draft.reservationMethod)
    ? draft.reservationMethod
    : availableMethods[0]?.value ?? 'table-free';
  const automaticMethods: ReservationMethod[] = ['automatic-free', 'automatic-fixed-fee', 'per-person-fee'];
  const isAutomaticAssignment = automaticMethods.includes(reservationMethod);
  const isPaidMethod = ['automatic-fixed-fee', 'per-person-fee', 'table-fixed-fee', 'table-per-person-fee'].includes(reservationMethod);
  const paymentAmount =
    reservationMethod === 'automatic-fixed-fee' ? fixedMethodPrice ?? 200
      : reservationMethod === 'table-fixed-fee' ? tableFixedPrice ?? 250
        : reservationMethod === 'per-person-fee' ? (personMethodPrice ?? 75) * draft.guests
          : reservationMethod === 'table-per-person-fee' ? (tablePersonPrice ?? 90) * draft.guests
            : 0;
  const paymentConcept = reservationMethod.endsWith('per-person-fee')
    ? `Reservación · ${draft.guests} ${draft.guests === 1 ? 'persona' : 'personas'}`
    : 'Reservación · tarifa fija';
  const isZoneAssignment = reservationMethod === 'zone-free';

  // Find the selected table across all floors of the current restaurant
  const layout = suppliedLayout ?? getRestaurantLayout(restaurantId);
  let selectedTableInfo: TableInfo | null = null;
  if (layout && draft.selectedTableId) {
    for (const floor of layout.floors) {
      const table = floor.tables.find(t => t.id === draft.selectedTableId);
      if (table) {
        selectedTableInfo = table;
        break;
      }
    }
  }
  const activeFloor = layout?.floors.find((floor) => floor.id === draft.floorId) ?? layout?.floors[0];
  const availableZones = [...new Set(activeFloor?.tables.map((table) => table.area).filter(Boolean))] as string[];
  const selectableTables = useMemo(
    () =>
      activeFloor?.tables
        .filter((table) =>
          (table.status === 'available' || (table.status === 'reserved' && serverAvailableTableIds !== null)) &&
          (serverAvailableTableIds === null || serverAvailableTableIds.includes(table.id)) &&
          table.capacity >= draft.guests &&
          !isTableReserved(reservations, {
            restaurantId: draft.restaurantId ?? '',
            floorId: activeFloor.id,
            tableId: table.id,
            date: draft.date,
            time: draft.time,
            durationMinutes: draft.durationMinutes,
          }),
        )
        .sort((first, second) => first.capacity - second.capacity || first.id.localeCompare(second.id)) ?? [],
    [activeFloor, draft.date, draft.durationMinutes, draft.guests, draft.restaurantId, draft.time, reservations, serverAvailableTableIds],
  );

  useEffect(() => {
    if (!auth.token || !restaurantId) return;
    getReservationMethods(restaurantId, auth.token)
      .then(({ modalidades }) => {
        const codeMap: Record<string, ReservationMethod> = {
          AUTO_FREE: 'automatic-free',
          ZONE_FREE: 'zone-free',
          TABLE_FREE: 'table-free',
          AUTO_FIXED: 'automatic-fixed-fee',
          PER_PERSON: 'per-person-fee',
          TABLE_FIXED: 'table-fixed-fee',
          TABLE_PER_PERSON: 'table-per-person-fee',
        };
        setServerMethods(modalidades.filter((item) => item.activa).map((item) => codeMap[item.codigo]).filter(Boolean));
        const fixed = modalidades.find((item) => item.codigo === 'AUTO_FIXED');
        const person = modalidades.find((item) => item.codigo === 'PER_PERSON');
        if (typeof fixed?.importe === 'number') setFixedMethodPrice(fixed.importe);
        if (typeof person?.importe === 'number') setPersonMethodPrice(person.importe);
        const tableFixed = modalidades.find((item) => item.codigo === 'TABLE_FIXED');
        const tablePerson = modalidades.find((item) => item.codigo === 'TABLE_PER_PERSON');
        if (typeof tableFixed?.importe === 'number') setTableFixedPrice(tableFixed.importe);
        if (typeof tablePerson?.importe === 'number') setTablePersonPrice(tablePerson.importe);
      })
      .catch(() => setServerMethods(null));
  }, [auth.token, restaurantId]);

  useEffect(() => {
    if (!auth.token || !restaurantId || !draft.date || !draft.time) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setIsCheckingAvailability(true);
      setAvailabilityMessage(null);
      getAvailability(auth.token, restaurantId, {
        date: draft.date,
        time: draft.time,
        duration: draft.durationMinutes,
        guests: draft.guests,
      }, controller.signal)
        .then(({ disponible, mesas, motivo }) => {
          const ids = mesas.map((mesa) => mesa.id);
          setServerAvailableTableIds(ids);
          onAvailabilityChecked?.(ids);
          setAvailabilityMessage(disponible ? null : motivo ?? 'No hay mesas disponibles para estos criterios.');
        })
        .catch((error) => {
          if (error instanceof DOMException && error.name === 'AbortError') return;
          setServerAvailableTableIds(null);
          onAvailabilityChecked?.(null);
          setAvailabilityMessage(error instanceof ApiError ? error.message : 'No se pudo comprobar la disponibilidad.');
        })
        .finally(() => {
          if (!controller.signal.aborted) setIsCheckingAvailability(false);
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [auth.token, draft.date, draft.time, draft.durationMinutes, draft.guests, onAvailabilityChecked, restaurantId]);

  // «Hoy» y «ahora» en la zona del restaurante, que es donde la API valida la reserva.
  const now = getZonedMoment(timeZone);
  const today = now.date;
  const nextSlot = getNextSlotInTimeZone(timeZone);
  const minimumTime =
    draft.date === today
      ? nextSlot.date === today
        ? nextSlot.time
        : null
      : undefined;
  const selectedDay = weekdayByNumber[weekdayOf(draft.date)];
  const daySchedule = schedule[selectedDay];
  const isClosedDay = !daySchedule?.enabled;
  const reservationTimes = useMemo(
    () => validStartTimes(daySchedule, draft.durationMinutes, minimumTime),
    [daySchedule, draft.durationMinutes, minimumTime],
  );
  const noTimesMessage = isClosedDay
    ? null
    : reservationTimes.length > 0
      ? null
      : draft.date === today
        ? 'Ya no quedan horarios para hoy. Elige otra fecha.'
        : `No hay horarios que permitan una reserva de ${draft.durationMinutes} min este día. Prueba con una duración menor u otra fecha.`;

  // El borrador inicial se crea con la fecha y hora del navegador. Con el dispositivo en otra
  // zona (p. ej. ya es mañana en Madrid) arrancaba en otro día aunque en el restaurante aún
  // quedaran horarios hoy. Al conocer la zona del restaurante se mueve a su próximo horario,
  // salvo que la persona ya haya elegido fecha u hora.
  const adjustedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!timeZone || !restaurantId || draft.restaurantId !== restaurantId || adjustedFor.current === restaurantId) return;
    adjustedFor.current = restaurantId;
    const browserDefault = getNextReservationSlot();
    if (draft.date === browserDefault.date && draft.time === browserDefault.time) {
      dispatch(setDateTime(getNextSlotInTimeZone(timeZone)));
    }
  }, [dispatch, draft.date, draft.restaurantId, draft.time, restaurantId, timeZone]);

  // Mantiene el borrador en una fecha y hora válidas. Antes, si la hora guardada no estaba
  // entre las opciones (p. ej. al llegar el horario real), el selector mostraba otra y la
  // disponibilidad se consultaba con la hora oculta.
  useEffect(() => {
    if (draft.date < today) {
      dispatch(setDateTime({ date: today, time: draft.time }));
      return;
    }
    if (reservationTimes.length === 0 || reservationTimes.some((option) => option.value === draft.time)) return;
    const closest =
      reservationTimes.find((option) => option.value >= draft.time) ?? reservationTimes[reservationTimes.length - 1];
    dispatch(setDateTime({ date: draft.date, time: closest.value }));
  }, [dispatch, draft.date, draft.time, reservationTimes, today]);

  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  const [showPayment, setShowPayment] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [confirmedTable, setConfirmedTable] = useState<string | null>(null);
  const [reservationError, setReservationError] = useState<string | null>(null);

  useEffect(() => {
    if (!availableMethods.some((method) => method.value === draft.reservationMethod) && availableMethods[0]) {
      dispatch(setReservationMethod(availableMethods[0].value));
    }
  }, [availableMethods, dispatch, draft.reservationMethod]);

  useEffect(() => {
    if (!activeFloor || !draft.restaurantId) return;

    const candidates = selectableTables.filter((table) => !isZoneAssignment || table.area === draft.selectedZone);
    if (isAutomaticAssignment || (isZoneAssignment && draft.selectedZone)) {
      const nextTable = candidates[0];
      if (nextTable?.id !== draft.selectedTableId) dispatch(selectTable(nextTable?.id ?? null));
    } else if (
      !isAutomaticAssignment &&
      !isZoneAssignment &&
      draft.selectedTableId &&
      !selectableTables.some((table) => table.id === draft.selectedTableId)
    ) {
      dispatch(selectTable(null));
    }
  }, [
    activeFloor,
    dispatch,
    draft.date,
    draft.durationMinutes,
    draft.guests,
    draft.restaurantId,
    draft.selectedTableId,
    draft.selectedZone,
    isAutomaticAssignment,
    isZoneAssignment,
    reservations,
    selectableTables,
    selectedTableInfo,
  ]);

  const handleDateChange = (date: string) => {
    if (!date) return;
    setReservationError(null);
    // La hora se ajusta sola a la válida más cercana de ese día (efecto de arriba).
    dispatch(setDateTime({ date, time: draft.time }));
  };

  const handleTimeChange = (time: string) => {
    setReservationError(null);
    dispatch(setDateTime({ date: draft.date, time }));
  };

  const handleMethodChange = (method: ReservationMethod) => {
    setReservationError(null);
    dispatch(setReservationMethod(method));
  };

  // Se compara con «ahora» en la zona del restaurante (antes, en la del navegador).
  const isReservationInPast = () => {
    const current = getZonedMoment(timeZone);
    return draft.date < current.date || (draft.date === current.date && draft.time <= current.time);
  };

  const completeReservation = async () => {
    if (isReservationInPast()) {
      setReservationError('La fecha y hora seleccionadas ya pasaron. Elige un horario posterior.');
      return;
    }

    const selectedTableIsAvailable = selectedTableInfo
      ? selectableTables.some((table) => table.id === selectedTableInfo?.id)
      : false;

    if (!selectedTableIsAvailable) {
      setReservationError('La mesa seleccionada ya no está disponible para estos criterios.');
      return;
    }

    if (draft.selectedTableId && selectedTableInfo && draft.restaurantId && draft.floorId) {
      if (!auth.token) {
        setReservationError('Inicia sesión para confirmar tu reserva.');
        return;
      }

      try {
        const { reserva } = await createReservation(auth.token, {
          restauranteId: draft.restaurantId,
          modalidad: reservationMethod,
          fecha: draft.date,
          hora: draft.time,
          duracion: draft.durationMinutes,
          personas: draft.guests,
          areaId: reservationMethod === 'zone-free' ? selectedTableInfo.areaId : undefined,
          mesaId: ['table-free', 'table-fixed-fee', 'table-per-person-fee'].includes(reservationMethod) ? draft.selectedTableId : undefined,
        });
        const saved = reserva.mesas[0];
        dispatch(addReservation({
          id: reserva.id,
          restaurantId: reserva.restauranteId,
          restaurantName: reserva.restaurante?.nombre ?? restaurantName ?? managedRestaurant?.name,
          floorId: draft.floorId,
          tableId: saved?.mesaId ?? draft.selectedTableId,
          tableLabel: saved?.mesa?.etiqueta ?? selectedTableInfo.label,
          date: draft.date,
          time: draft.time,
          durationMinutes: reserva.duracionMin,
          guests: reserva.personas,
          customerName: auth.userName,
          status: 'upcoming',
          reservationMethod,
        }));
        setConfirmedTable(saved?.mesa?.etiqueta ?? selectedTableInfo.label);
        dispatch(selectTable(null));
        onReservationCreated?.();
      } catch (error) {
        setReservationError(error instanceof ApiError ? error.message : 'No se pudo crear la reserva.');
      }
    }
  };

  const handleReserve = () => {
    setReservationError(null);
    if (!auth.isAuthenticated) {
      setShowLoginPrompt(true);
      return;
    }

    if (isReservationInPast()) {
      setReservationError('La fecha y hora seleccionadas ya pasaron. Elige un horario posterior.');
      return;
    }
    if (!selectedTableInfo || !selectableTables.some((table) => table.id === selectedTableInfo?.id)) {
      setReservationError(
        isAutomaticAssignment || isZoneAssignment
          ? 'No hay mesa disponible para estos criterios.'
          : 'Selecciona una mesa disponible en el plano.',
      );
      return;
    }
    if (isPaidMethod) setShowPayment(true);
    else setShowConfirm(true);
  };

  return (
    <>
      <form className="bg-card p-5 md:p-8 rounded-2xl border border-border shadow-sm flex flex-col h-full">
        {/* Grid: Fecha / Hora */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
          <div className="space-y-2">
            <label htmlFor="booking-date" className="text-sm font-medium flex items-center gap-1.5 text-gray-500">
              <Calendar className="w-4 h-4" /> Fecha
            </label>
            <input
              id="booking-date"
              type="date"
              required
              min={today}
              value={draft.date}
              onChange={(event) => handleDateChange(event.target.value)}
              className="w-full p-2.5 rounded-lg border border-border bg-brand-secondary focus:outline-none focus:ring-1 focus:ring-brand-primary/20 text-sm font-medium text-brand-primary"
            />
          </div>
          <div className="space-y-2">
            <label htmlFor="booking-time" className="text-sm font-medium flex items-center gap-1.5 text-gray-500">
              <Clock className="w-4 h-4" /> Hora
            </label>
            <select
              id="booking-time"
              required
              value={draft.time}
              onChange={(event) => handleTimeChange(event.target.value)}
              className="w-full p-2.5 rounded-lg border border-border bg-brand-secondary focus:outline-none focus:ring-1 focus:ring-brand-primary/20 text-sm font-medium text-brand-primary outline-none cursor-pointer appearance-none"
              style={{
                backgroundImage: `url("data:image/svg+xml;charset=UTF-8,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3e%3cpolyline points='6 9 12 15 18 9'%3e%3c/polyline%3e%3c/svg%3e")`,
                backgroundRepeat: 'no-repeat',
                backgroundPosition: 'right 1rem center',
                backgroundSize: '1em 1em',
                paddingRight: '2.75rem'
              }}
            >
              {reservationTimes.length === 0 && <option value={draft.time}>Sin horarios</option>}
              {reservationTimes.map((time) => (
                <option key={time.value} value={time.value}>
                  {time.label}
                </option>
              ))}
            </select>
            {isClosedDay && <p className="text-xs font-medium text-amber-700">El restaurante no recibe reservaciones este día.</p>}
            {noTimesMessage && <p className="text-xs font-medium text-amber-700">{noTimesMessage}</p>}
            {!isClosedDay && daySchedule && <p className="text-xs text-gray-500">Horario: {daySchedule.open} a {daySchedule.close}</p>}
          </div>
        </div>

        {/* Grid: Personas / Duración */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
          <div className="space-y-2">
            <label htmlFor="booking-guests" className="text-sm font-medium flex items-center gap-1.5 text-gray-500">
              <Users className="w-4 h-4" /> Personas
            </label>
            <select
              id="booking-guests"
              value={draft.guests}
              onChange={(event) => dispatch(setGuests(Number(event.target.value)))}
              className="w-full p-2.5 rounded-lg border border-border bg-brand-secondary focus:outline-none focus:ring-1 focus:ring-brand-primary/20 text-sm font-medium text-brand-primary outline-none"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={n}>
                  {n} personas
                </option>
              ))}
            </select>
          </div>

          <div className="mb-8 space-y-2">
            <label htmlFor="booking-method" className="flex items-center gap-1.5 text-sm font-medium text-gray-500"><Check className="h-4 w-4" /> Tipo de reserva</label>
            <select id="booking-method" value={reservationMethod} onChange={(event) => handleMethodChange(event.target.value as ReservationMethod)} className="w-full rounded-lg border border-border bg-brand-secondary p-2.5 text-sm font-medium text-brand-primary outline-none focus:ring-1 focus:ring-brand-primary/20">
              {availableMethods.map((method) => {
                const paid = ['automatic-fixed-fee', 'per-person-fee', 'table-fixed-fee', 'table-per-person-fee'].includes(method.value);
                return (
                  <option key={method.value} value={method.value}>
                    {method.label} · {paid ? 'con costo' : 'sin costo'}
                  </option>
                );
              })}
            </select>
          </div>
          <div className="space-y-2">
            <label htmlFor="booking-duration" className="text-sm font-medium flex items-center gap-1.5 text-gray-500">
              <Clock className="w-4 h-4" /> Duración
            </label>
            <select
              id="booking-duration"
              value={draft.durationMinutes}
              onChange={(event) => dispatch(setDuration(Number(event.target.value)))}
              className="w-full p-2.5 rounded-lg border border-border bg-brand-secondary focus:outline-none focus:ring-1 focus:ring-brand-primary/20 text-sm font-medium text-brand-primary outline-none"
            >
              <option value={30}>30 minutos</option>
              <option value={60}>1 hora</option>
              <option value={90}>1.5 horas</option>
              <option value={120}>2 horas</option>
              <option value={180}>3 horas</option>
            </select>
          </div>
        </div>

        {isZoneAssignment && (
          <div className="mb-6 space-y-2">
            <label htmlFor="booking-zone" className="text-sm font-medium text-gray-500">Zona preferida</label>
            <select
              id="booking-zone"
              value={draft.selectedZone ?? ''}
              onChange={(event) => dispatch(setReservationZone(event.target.value || null))}
              className="w-full rounded-lg border border-border bg-brand-secondary p-2.5 text-sm font-medium text-brand-primary outline-none focus:ring-1 focus:ring-brand-primary/20"
            >
              <option value="">Selecciona una zona</option>
              {availableZones.map((zone) => <option key={zone} value={zone}>{zone}</option>)}
            </select>
          </div>
        )}

        {/* Selected Table Indicator */}
        {!selectedTableInfo && (
          <div className="mb-6 p-4 bg-brand-secondary text-gray-500 border border-border rounded-xl text-sm font-medium text-center">
            <span role="status">
              {isAutomaticAssignment
                ? 'No hay una mesa disponible para estos criterios.'
                : isZoneAssignment
                  ? 'Selecciona una zona para asignar una mesa automáticamente.'
                  : 'Por favor, selecciona una mesa en el plano.'}
            </span>
          </div>
        )}

        {selectedTableInfo && (
          <div className="mb-6 flex items-center gap-2 text-sm font-medium text-emerald-800">
            <Check className="h-4 w-4 shrink-0" />
            Mesa {selectedTableInfo.label} seleccionada.
          </div>
        )}

        {confirmedTable && (
          <div className="mb-6 flex items-start gap-2 text-sm text-emerald-900">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-medium">Reserva confirmada</p>
              <p className="mt-0.5 text-emerald-800">
                La mesa {confirmedTable} ya aparece en tus reservas.
              </p>
            </div>
          </div>
        )}

        {reservationError && (
          <div role="alert" className="mb-6 text-sm font-medium text-red-700">
            {reservationError}
          </div>
        )}

        {isCheckingAvailability && (
          <p role="status" className="mb-4 text-center text-xs text-gray-500">Comprobando disponibilidad…</p>
        )}
        {availabilityMessage && !isCheckingAvailability && (
          <div role="status" className="mb-4 text-sm text-amber-800">
            {availabilityMessage}
          </div>
        )}

        {/* Submit */}
        <div className="mt-auto pt-4 flex flex-col gap-3">
          <button
            type="button"
            disabled={!selectedTableInfo || isClosedDay || reservationTimes.length === 0 || isCheckingAvailability || Boolean(availabilityMessage)}
            onClick={handleReserve}
            className="w-full bg-brand-primary text-white py-3.5 rounded-xl font-medium text-sm hover:bg-black transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
          >
            Confirmar Reserva
          </button>
          <button
            type="button"
            onClick={() => dispatch(selectTable(null))}
            className="w-full py-3.5 rounded-xl font-medium text-sm text-gray-500 hover:bg-brand-secondary transition-colors"
          >
            Cancelar
          </button>
        </div>
      </form>

      <PaymentModal
        isOpen={showPayment}
        onClose={() => setShowPayment(false)}
        onComplete={() => {
          setShowPayment(false);
          completeReservation();
        }}
        restaurantName={restaurantName ?? managedRestaurant?.name ?? 'Restaurante'}
        amount={paymentAmount}
        concept={paymentConcept}
      />

      <ConfirmReservationModal
        isOpen={showConfirm}
        onClose={() => setShowConfirm(false)}
        onConfirm={async () => {
          await completeReservation();
          setShowConfirm(false);
        }}
        restaurantName={restaurantName ?? managedRestaurant?.name ?? 'Restaurante'}
        date={draft.date}
        time={draft.time}
        guests={draft.guests}
        tableLabel={selectedTableInfo?.label}
        methodLabel={availableMethods.find((m) => m.value === reservationMethod)?.label ?? ''}
      />

      <LoginRequiredModal
        isOpen={showLoginPrompt}
        onClose={() => setShowLoginPrompt(false)}
        returnTo={location.pathname}
      />
    </>
  );
}
