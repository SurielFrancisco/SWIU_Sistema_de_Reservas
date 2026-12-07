import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { setTableStatus } from '@/features/admin/store/adminSlice';
import {
  cancelReservationAsStaff,
  checkInReservation,
  completeReservation,
  createWalkInReservation,
  getRestaurantReservations,
  markReservationNoShow,
  type StaffReservation,
} from '@/lib/api/reservations';
import { getPublicRestaurant, getRestaurant, mapManagedRestaurant, updateTableStatus } from '@/lib/api/restaurants';
import type { ManagedRestaurant, TableInfo, TableStatus } from '@/features/restaurants/types';
import { ApiError, describeApiError } from '@/lib/api/client';
import { getDateInTimeZone } from '@/lib/date';
import Notices from '@/components/Notices';
import {
  Dialog,
  FloorPlan,
  FloorTabs,
  LoadingState,
  OperationsHeader,
  StaleDataNotice,
  PageTitle,
  StatsRow,
  TableStatusPicker,
  UnavailableState,
  fieldClass,
  primaryButton,
  secondaryButton,
  statusLabel,
} from '@/features/operations/components';

type ReservationFilter = 'active' | 'upcoming' | 'in-room' | 'history' | 'all';

/** Máximo que acepta la API por consulta (`?limit=`). */
const RESERVATIONS_LIMIT = 200;

/** Duraciones que acepta la API (`DURACIONES` en el backend). Antes el campo permitía 45, 75, 240… */
const WALK_IN_DURATIONS = [
  { value: 30, label: '30 min' },
  { value: 60, label: '1 h' },
  { value: 90, label: '1 h 30 min' },
  { value: 120, label: '2 h' },
  { value: 180, label: '3 h' },
];
const WALK_IN_MAX_GUESTS = 200;

type WalkInTable = TableInfo & { floorName: string };

/** Todas las mesas del restaurante (antes solo las del primer piso). */
const walkInTables = (restaurant: ManagedRestaurant): WalkInTable[] =>
  restaurant.layout.floors.flatMap((floor) => floor.tables.map((table) => ({ ...table, floorName: floor.name })));

/** La API rechaza mesas fuera de servicio y con capacidad menor al grupo (una mesa por reserva aquí). */
const walkInBlocker = (table: WalkInTable, guests: number): string | null =>
  table.status === 'out-of-service' ? 'fuera de servicio' : table.capacity < guests ? 'capacidad insuficiente' : null;

/** Mesa sugerida: la disponible más pequeña que alcance para el grupo. */
const suggestWalkInTable = (tables: WalkInTable[], guests: number) =>
  tables
    .filter((table) => table.status === 'available' && !walkInBlocker(table, guests))
    .sort((first, second) => first.capacity - second.capacity)[0]?.id ?? '';

/** Estado de una reserva: punto de color + texto. */
const reservationStates: Record<string, { label: string; dot: string }> = {
  UPCOMING: { label: 'Pendiente', dot: 'bg-blue-600' },
  CHECKED_IN: { label: 'En salón', dot: 'bg-emerald-600' },
  COMPLETED: { label: 'Completada', dot: 'bg-stone-400' },
  CANCELLED: { label: 'Cancelada', dot: 'bg-red-600' },
  NO_SHOW: { label: 'No asistió', dot: 'bg-amber-500' },
};

export default function ReceptionView() {
  const { restaurantId } = useParams();
  const dispatch = useAppDispatch();
  const auth = useAppSelector((state) => state.auth);
  const fallbackRestaurant = useAppSelector((state) =>
    state.admin.restaurants.find((item) => item.id === restaurantId),
  );

  const [restaurantData, setRestaurantData] = useState<ManagedRestaurant | null>(null);
  const [reservations, setReservations] = useState<StaffReservation[]>([]);
  const [floorId, setFloorId] = useState('');
  const [selected, setSelected] = useState<TableInfo | null>(null);
  const [error, setError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [view, setView] = useState<'reservations' | 'plan'>('reservations');
  const [reservationFilter, setReservationFilter] = useState<ReservationFilter>('active');
  // Zona horaria del restaurante: define qué día es "hoy" y cómo se muestran las horas.
  const [timeZone, setTimeZone] = useState<string | null>(null);
  // Día consultado (YYYY-MM-DD, local del restaurante). `null` = hoy.
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [listTruncated, setListTruncated] = useState(false);
  const latestRequest = useRef(0);
  // Motivo si el restaurante no se pudo cargar. Sin él y sin restaurante, se está cargando:
  // antes ambos casos mostraban «Restaurante no disponible para recepción».
  const [loadFailure, setLoadFailure] = useState('');

  // Modales
  const [showWalkInModal, setShowWalkInModal] = useState(false);
  const [walkInName, setWalkInName] = useState('');
  const [walkInGuests, setWalkInGuests] = useState(2);
  const [walkInTableId, setWalkInTableId] = useState('');
  const [walkInDuration, setWalkInDuration] = useState(90);
  const [walkInError, setWalkInError] = useState('');
  const [creatingWalkIn, setCreatingWalkIn] = useState(false);
  const creatingWalkInRef = useRef(false);

  const [reservationToCancel, setReservationToCancel] = useState<StaffReservation | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const restaurant = restaurantData || fallbackRestaurant;

  const loadData = useCallback(async () => {
    if (!restaurantId) return;
    const requestId = ++latestRequest.current;
    setError('');
    try {
      if (auth.token) {
        const { restaurante } = await getRestaurant(restaurantId, auth.token);
        if (requestId !== latestRequest.current) return;
        setRestaurantData(mapManagedRestaurant(restaurante, auth.email));
        setTimeZone(restaurante.zonaHoraria);
        setLoadFailure('');

        // Sin `date`, la API devolvía las 100 reservas MÁS ANTIGUAS del restaurante:
        // con historial suficiente, las de hoy no aparecían. Se consulta un día concreto.
        const today = getDateInTimeZone(restaurante.zonaHoraria);
        const day = selectedDate ?? today;
        const [ofDay, inRoom] = await Promise.all([
          getRestaurantReservations(auth.token, restaurantId, { date: day, limit: RESERVATIONS_LIMIT }),
          // Hoy también se muestran los grupos que siguen en el salón aunque hayan
          // llegado otro día (p. ej. entraron antes de medianoche).
          day === today
            ? getRestaurantReservations(auth.token, restaurantId, { estado: 'CHECKED_IN', limit: RESERVATIONS_LIMIT })
            : Promise.resolve({ reservas: [] as StaffReservation[] }),
        ]);
        if (requestId !== latestRequest.current) return;
        const byId = new Map([...ofDay.reservas, ...inRoom.reservas].map((r) => [r.id, r]));
        setReservations([...byId.values()].sort((a, b) => a.inicio.localeCompare(b.inicio)));
        setListTruncated(ofDay.reservas.length >= RESERVATIONS_LIMIT);
      } else {
        const { restaurante } = await getPublicRestaurant(restaurantId);
        setRestaurantData(mapManagedRestaurant(restaurante, ''));
        setLoadFailure('');
      }
    } catch (requestError) {
      if (requestId !== latestRequest.current) return;
      // Se muestra como aviso fijo (StaleDataNotice) o como pantalla de error si no hay datos.
      setLoadFailure(describeApiError(requestError, 'No se pudo cargar la información del restaurante.'));
    }
  }, [auth.email, auth.token, restaurantId, selectedDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const floor =
    restaurant?.layout.floors.find((item) => item.id === floorId) ||
    restaurant?.layout.floors[0];

  const counts = useMemo(
    () => ({
      available: floor?.tables.filter((table) => table.status === 'available').length || 0,
      occupied: floor?.tables.filter((table) => table.status === 'occupied').length || 0,
      reserved: floor?.tables.filter((table) => table.status === 'reserved').length || 0,
    }),
    [floor],
  );

  const changeStatus = async (status: TableStatus) => {
    if (!selected || !auth.token) return;
    const backendStatus = {
      available: 'AVAILABLE',
      reserved: 'RESERVED',
      occupied: 'OCCUPIED',
      'out-of-service': 'OUT_OF_SERVICE',
    } as const;
    try {
      setError('');
      setActionSuccess('');
      await updateTableStatus(auth.token, selected.id, backendStatus[status]);
      if (restaurant && floor) {
        dispatch(
          setTableStatus({
            restaurantId: restaurant.id,
            floorId: floor.id,
            tableId: selected.id,
            status,
          }),
        );
      }
      setSelected({ ...selected, status });
      setActionSuccess(`Estado de la mesa ${selected.label} actualizado a ${statusLabel[status]}.`);
      await loadData();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'No se pudo actualizar la mesa.');
    }
  };

  const handleCheckIn = async (reservaId: string) => {
    if (!auth.token) return;
    try {
      setError('');
      setActionSuccess('');
      const { llegadaTardia } = await checkInReservation(auth.token, reservaId);
      setActionSuccess(llegadaTardia ? 'Check-in registrado (llegada tardía).' : 'Check-in registrado con éxito.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error al registrar check-in.');
    }
  };

  const handleComplete = async (reservaId: string) => {
    if (!auth.token) return;
    try {
      setError('');
      setActionSuccess('');
      await completeReservation(auth.token, reservaId);
      setActionSuccess('Reserva completada y mesa liberada.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error al completar la reserva.');
    }
  };

  const handleNoShow = async (reservaId: string) => {
    if (!auth.token) return;
    try {
      setError('');
      setActionSuccess('');
      await markReservationNoShow(auth.token, reservaId);
      setActionSuccess('No-show registrado.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error al marcar no-show (se requieren 15 min de tolerancia).');
    }
  };

  const handleCancelStaff = async () => {
    if (!auth.token || !reservationToCancel) return;
    if (cancelReason.trim().length < 3) {
      setError('Debes ingresar un motivo de al menos 3 caracteres.');
      return;
    }
    try {
      setError('');
      setActionSuccess('');
      await cancelReservationAsStaff(auth.token, reservationToCancel.id, cancelReason.trim());
      setReservationToCancel(null);
      setCancelReason('');
      setActionSuccess('Reserva cancelada por recepción.');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Error al cancelar la reserva.');
    }
  };

  const handleCreateWalkIn = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!auth.token || !restaurantId || !restaurant || creatingWalkInRef.current) return;
    setWalkInError('');
    if (walkInName.trim().length < 2) {
      setWalkInError('Escribe el nombre del comensal o grupo (mínimo 2 caracteres).');
      return;
    }
    if (!Number.isInteger(walkInGuests) || walkInGuests < 1 || walkInGuests > WALK_IN_MAX_GUESTS) {
      setWalkInError(`Indica entre 1 y ${WALK_IN_MAX_GUESTS} personas.`);
      return;
    }
    const table = walkInTables(restaurant).find((item) => item.id === walkInTableId);
    if (!table) {
      setWalkInError('Selecciona una mesa para la reserva presencial.');
      return;
    }
    const blocker = walkInBlocker(table, walkInGuests);
    if (blocker) {
      setWalkInError(
        blocker === 'fuera de servicio'
          ? `La mesa ${table.label} está fuera de servicio.`
          : `La mesa ${table.label} es para ${table.capacity} personas; el grupo es de ${walkInGuests}.`,
      );
      return;
    }

    creatingWalkInRef.current = true;
    setCreatingWalkIn(true);
    try {
      setError('');
      setActionSuccess('');
      await createWalkInReservation(auth.token, restaurantId, {
        nombre: walkInName.trim(),
        personas: walkInGuests,
        mesaIds: [walkInTableId],
        duracion: walkInDuration,
      });
      setShowWalkInModal(false);
      setWalkInName('');
      setWalkInGuests(2);
      setWalkInTableId('');
      setWalkInDuration(90);
      setActionSuccess('Reserva presencial creada con éxito.');
      await loadData();
    } catch (err) {
      // El error se muestra dentro del diálogo (antes quedaba detrás, en la página).
      setWalkInError(describeApiError(err, 'No se pudo crear la reserva presencial.'));
    } finally {
      creatingWalkInRef.current = false;
      setCreatingWalkIn(false);
    }
  };

  if (!restaurant) {
    if (!loadFailure) return <LoadingState message="Cargando recepción…" />;
    return (
      <UnavailableState
        message="No se pudo abrir la recepción"
        detail={loadFailure}
        onRetry={() => {
          setLoadFailure('');
          void loadData();
        }}
        {...(auth.role === 'admin' ? { to: '/admin', label: 'Volver a administración' } : {})}
      />
    );
  }

  const allTables = walkInTables(restaurant);
  const tablesByFloor = restaurant.layout.floors.map((item) => ({
    id: item.id,
    name: item.name,
    tables: allTables.filter((table) => item.tables.some((candidate) => candidate.id === table.id)),
  }));
  const noTableFits = !allTables.some((table) => !walkInBlocker(table, walkInGuests));
  const today = getDateInTimeZone(timeZone);
  const viewedDate = selectedDate ?? today;
  const isToday = viewedDate === today;
  const zoneOption = timeZone ? { timeZone } : {};

  const activeCount = reservations.filter((r) => r.estado === 'UPCOMING' || r.estado === 'CHECKED_IN').length;
  const filters: Array<{ value: ReservationFilter; label: string; count: number }> = [
    { value: 'active', label: 'Activas', count: activeCount },
    { value: 'upcoming', label: 'Pendientes', count: reservations.filter((r) => r.estado === 'UPCOMING').length },
    { value: 'in-room', label: 'En salón', count: reservations.filter((r) => r.estado === 'CHECKED_IN').length },
    { value: 'history', label: 'Historial', count: reservations.filter((r) => !['UPCOMING', 'CHECKED_IN'].includes(r.estado)).length },
    { value: 'all', label: 'Todas', count: reservations.length },
  ];
  const visibleReservations = reservations.filter((r) => {
    switch (reservationFilter) {
      case 'active': return r.estado === 'UPCOMING' || r.estado === 'CHECKED_IN';
      case 'upcoming': return r.estado === 'UPCOMING';
      case 'in-room': return r.estado === 'CHECKED_IN';
      case 'history': return !['UPCOMING', 'CHECKED_IN'].includes(r.estado);
      default: return true;
    }
  });

  const smallPrimary =
    'h-9 rounded-full bg-brand-primary px-4 text-sm font-medium text-white transition-colors hover:bg-black';
  const smallSecondary =
    'h-9 rounded-full border border-border bg-white px-4 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300';
  const smallGhost =
    'h-9 rounded-full px-3 text-sm font-medium text-gray-500 transition-colors hover:text-red-700';

  return (
    <div className="min-h-screen bg-brand-secondary text-brand-primary">
      <OperationsHeader role="Recepción" restaurantName={restaurant.name}>
        <button
          type="button"
          onClick={() => {
            setShowWalkInModal(true);
            setWalkInError('');
            setWalkInTableId(suggestWalkInTable(allTables, walkInGuests));
          }}
          className={primaryButton}
        >
          <Plus className="h-4 w-4" /> <span className="hidden sm:inline">Reserva presencial</span>
          <span className="sm:hidden">Presencial</span>
        </button>
      </OperationsHeader>

      <main className="mx-auto max-w-[1600px] p-5 md:p-8 md:pt-10">
        <div className="mb-8 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <PageTitle
            className="min-w-0"
            eyebrow="Consola operativa"
            title="Estado del salón"
            description="Registra llegadas y gestiona cada reserva."
          />
          <StatsRow
            compact
            items={[
              { label: 'Disponibles', value: counts.available, dot: 'available' },
              { label: 'Reservadas', value: counts.reserved, dot: 'reserved' },
              { label: 'Ocupadas', value: counts.occupied, dot: 'occupied' },
            ]}
          />
        </div>

        {loadFailure && (
          <StaleDataNotice
            detail={loadFailure}
            onRetry={() => {
              setLoadFailure('');
              void loadData();
            }}
          />
        )}

        <Notices
          error={error}
          success={actionSuccess}
          onDismiss={() => {
            setError('');
            setActionSuccess('');
          }}
        />

        <nav aria-label="Secciones de recepción" className="mb-8 flex gap-8 border-b border-border">
          {([
            { value: 'reservations', label: 'Reservas', count: activeCount },
            { value: 'plan', label: 'Plano de mesas' },
          ] as const).map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setView(tab.value)}
              aria-current={view === tab.value ? 'page' : undefined}
              className={`-mb-px border-b-2 pb-3 text-sm font-medium transition-colors ${
                view === tab.value
                  ? 'border-brand-primary text-brand-primary'
                  : 'border-transparent text-gray-500 hover:text-brand-primary'
              }`}
            >
              {tab.label}
              {'count' in tab && <span className="ml-2 text-xs text-gray-500">{tab.count} activas</span>}
            </button>
          ))}
        </nav>

        {view === 'reservations' ? (
        <section aria-label="Reservas">
          <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar reservas">
            {filters.map((item) => {
              const active = reservationFilter === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setReservationFilter(item.value)}
                  className={`h-10 rounded-full border px-5 text-sm font-medium transition-colors ${
                    active
                      ? 'border-brand-primary bg-brand-primary text-white'
                      : 'border-border bg-white text-gray-600 hover:border-gray-300 hover:text-brand-primary'
                  }`}
                >
                  {item.label}
                  <span className="ml-2 text-xs opacity-70">{item.count}</span>
                </button>
              );
            })}
          </div>
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="reception-date" className="sr-only">
                Fecha de las reservas
              </label>
              <input
                id="reception-date"
                type="date"
                value={viewedDate}
                onChange={(event) => setSelectedDate(event.target.value || null)}
                className="h-11 rounded-full border border-border bg-white px-4 text-sm outline-none transition-colors focus:border-brand-primary"
              />
              {!isToday && (
                <button type="button" onClick={() => setSelectedDate(null)} className={secondaryButton}>
                  Hoy
                </button>
              )}
              <button type="button" onClick={loadData} className={secondaryButton}>
                Actualizar
              </button>
            </div>
          </div>

          {listTruncated && (
            <p className="mb-4 text-sm text-amber-700">
              Se muestran las primeras {RESERVATIONS_LIMIT} reservas de este día.
            </p>
          )}

          {visibleReservations.length === 0 ? (
            <p className="py-12 text-center text-sm text-gray-500">
              {reservations.length === 0
                ? loadFailure
                  ? 'No se pudieron cargar las reservas.'
                  : isToday
                  ? 'No hay reservas para hoy.'
                  : 'No hay reservas para este día.'
                : 'No hay reservas en esta categoría.'}
            </p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-border bg-card">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-sm text-gray-500">
                    <th scope="col" className="px-6 py-4 font-medium">Hora</th>
                    <th scope="col" className="px-6 py-4 font-medium">Comensal</th>
                    <th scope="col" className="px-6 py-4 font-medium">Personas</th>
                    <th scope="col" className="px-6 py-4 font-medium">Mesa</th>
                    <th scope="col" className="px-6 py-4 font-medium">Estado</th>
                    <th scope="col" className="px-6 py-4 text-right font-medium">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {visibleReservations.map((r) => {
                    const fechaObj = new Date(r.inicio);
                    const horaStr = fechaObj.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', ...zoneOption });
                    const fechaStr = fechaObj.toLocaleDateString('es-MX', zoneOption);
                    const mesasStr = r.mesas.map((m) => m.mesa?.etiqueta).filter(Boolean).join(', ') || 'Auto';
                    const nombreCliente = r.cliente?.nombre ?? r.nombreInvitado ?? 'Sin nombre';
                    const state = reservationStates[r.estado];

                    return (
                      <tr key={r.id}>
                        <td className="px-6 py-4">
                          <div className="font-medium">{horaStr}</div>
                          <div className="text-xs text-gray-500">{fechaStr}</div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="font-medium">{nombreCliente}</div>
                          {r.cliente?.email && <div className="text-xs text-gray-500">{r.cliente.email}</div>}
                        </td>
                        <td className="px-6 py-4 text-gray-600">{r.personas}</td>
                        <td className="px-6 py-4 font-medium">{mesasStr}</td>
                        <td className="px-6 py-4">
                          {state && (
                            <span className="flex items-center gap-2 whitespace-nowrap">
                              <span aria-hidden="true" className={`h-2 w-2 rounded-full ${state.dot}`} />
                              {state.label}
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center justify-end gap-2">
                            {r.estado === 'UPCOMING' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleCheckIn(r.id)}
                                  className={smallPrimary}
                                  title="Registrar llegada del cliente"
                                >
                                  Check-in
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleNoShow(r.id)}
                                  className={smallSecondary}
                                  title="Marcar inasistencia (tolerancia 15 min)"
                                >
                                  No asistió
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReservationToCancel(r);
                                    setCancelReason('');
                                  }}
                                  className={smallGhost}
                                  title="Cancelar por el restaurante"
                                >
                                  Cancelar
                                </button>
                              </>
                            )}
                            {r.estado === 'CHECKED_IN' && (
                              <button
                                type="button"
                                onClick={() => handleComplete(r.id)}
                                className={smallPrimary}
                                title="Finalizar servicio y liberar mesa"
                              >
                                Completar y liberar
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
        ) : !floor ? (
          <p className="py-12 text-center text-sm text-gray-500">
            Este restaurante aún no tiene pisos ni mesas configurados.
          </p>
        ) : (
        <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_320px]">
          <section aria-label="Plano de mesas" className="min-w-0">
            <FloorTabs
              floors={restaurant.layout.floors}
              activeId={floor.id}
              onSelect={(id) => {
                setFloorId(id);
                setSelected(null);
              }}
            />
            <FloorPlan floor={floor} selectedId={selected?.id} onSelect={setSelected} />
          </section>

          <aside aria-label="Estado de mesa" className="xl:pt-1">
            <h2 className="font-serif text-xl font-medium">Estado de mesa</h2>
            {selected ? (
              <div className="mt-6">
                <p className="text-sm text-gray-500">Mesa seleccionada</p>
                <p className="mt-1 font-serif text-5xl font-medium leading-none">{selected.label}</p>
                <p className="mt-3 text-sm text-gray-500">{selected.capacity} personas</p>

                <p className="mb-3 mt-8 text-sm font-medium text-gray-600">Cambiar estado</p>
                <TableStatusPicker current={selected.status} onChange={changeStatus} />
                <p className="mt-5 text-sm leading-relaxed text-gray-500">
                  El cambio se aplica de inmediato.
                </p>
              </div>
            ) : (
              <p className="mt-6 text-sm leading-relaxed text-gray-500">
                Elige una mesa en el plano para cambiar su estado operativo.
              </p>
            )}
          </aside>
        </div>

        )}
      </main>

      {showWalkInModal && (
        <Dialog
          title="Reserva presencial"
          description="Registra a un comensal que llega sin reserva."
          onClose={() => !creatingWalkIn && setShowWalkInModal(false)}
        >
          <form onSubmit={handleCreateWalkIn} className="space-y-5">
            {walkInError && (
              <p role="alert" className="text-sm text-red-700">
                {walkInError}
              </p>
            )}
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-gray-600">Nombre del comensal o grupo</span>
              <input
                required
                value={walkInName}
                onChange={(e) => setWalkInName(e.target.value)}
                placeholder="Ej. Familia Gómez"
                className={fieldClass}
              />
            </label>
            <div className="grid grid-cols-2 gap-4">
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-gray-600">Personas</span>
                <input
                  type="number"
                  min={1}
                  max={WALK_IN_MAX_GUESTS}
                  value={walkInGuests}
                  onChange={(e) => {
                    const guests = Number(e.target.value);
                    setWalkInGuests(guests);
                    // Si la mesa elegida ya no alcanza, se sugiere otra que sí.
                    const current = allTables.find((table) => table.id === walkInTableId);
                    if (!current || walkInBlocker(current, guests)) setWalkInTableId(suggestWalkInTable(allTables, guests));
                  }}
                  className={fieldClass}
                />
              </label>
              <label className="block">
                <span className="mb-2 block text-sm font-medium text-gray-600">Duración</span>
                <select
                  value={walkInDuration}
                  onChange={(e) => setWalkInDuration(Number(e.target.value))}
                  className={fieldClass}
                >
                  {WALK_IN_DURATIONS.map((duration) => (
                    <option key={duration.value} value={duration.value}>
                      {duration.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-gray-600">Mesa asignada</span>
              <select
                required
                value={walkInTableId}
                onChange={(e) => setWalkInTableId(e.target.value)}
                className={fieldClass}
              >
                <option value="" disabled>Selecciona una mesa</option>
                {tablesByFloor.map((group) => (
                  <optgroup key={group.id} label={group.name}>
                    {group.tables.map((t) => {
                      const blocker = walkInBlocker(t, walkInGuests);
                      return (
                        <option key={t.id} value={t.id} disabled={Boolean(blocker)}>
                          Mesa {t.label} · {t.capacity} personas · {blocker ?? statusLabel[t.status]}
                        </option>
                      );
                    })}
                  </optgroup>
                ))}
              </select>
              {noTableFits && (
                <span className="mt-2 block text-sm text-amber-700">
                  Ninguna mesa tiene lugar para {walkInGuests} personas. Por ahora la reserva presencial usa una sola mesa.
                </span>
              )}
            </label>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowWalkInModal(false)}
                disabled={creatingWalkIn}
                className={secondaryButton}
              >
                Cancelar
              </button>
              <button type="submit" disabled={creatingWalkIn} className={`${primaryButton} disabled:cursor-not-allowed disabled:opacity-40`}>
                {creatingWalkIn ? 'Creando…' : 'Crear reserva'}
              </button>
            </div>
          </form>
        </Dialog>
      )}

      {reservationToCancel && (
        <Dialog
          title="Cancelar reserva"
          description="Como personal del restaurante, el motivo de cancelación es obligatorio."
          onClose={() => setReservationToCancel(null)}
        >
          <label className="block">
            <span className="mb-2 block text-sm font-medium text-gray-600">Motivo de cancelación</span>
            <textarea
              required
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Ej. Mesa dañada, el cliente canceló por llamada…"
              className="w-full resize-none rounded-xl border border-border bg-white p-4 text-sm outline-none transition-colors focus:border-brand-primary"
            />
          </label>
          <div className="mt-6 flex justify-end gap-3">
            <button type="button" onClick={() => setReservationToCancel(null)} className={secondaryButton}>
              Volver
            </button>
            <button
              type="button"
              onClick={handleCancelStaff}
              disabled={cancelReason.trim().length < 3}
              className="inline-flex h-11 items-center justify-center rounded-full bg-red-700 px-6 text-sm font-medium text-white transition-colors hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Confirmar cancelación
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
