import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  Check,
  ImagePlus,
  ChevronDown,
  Ellipsis,
  CirclePlus,
  DoorOpen,
  Plus,
  EyeOff,
  Send,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { createId } from '@/lib/ids';
import {
  addArea,
  addFloor,
  addTable,
  createRestaurant as createRestaurantLocal,
  moveTable,
  removeArea,
  removeFloor,
  removeTable,
  setRestaurantStatus,
  updateArea,
  updateRestaurantDay,
} from './store/adminSlice';
import type {
  FloorLayout,
  ManagedRestaurant,
  ReservationMethod,
  RestaurantArea,
  RestaurantHours,
  RestaurantSchedule,
  TableInfo,
  TableShape,
  Weekday,
} from '@/features/restaurants/types';
import {
  createRestaurant as createRestaurantApi,
  getRestaurant,
  deleteRestaurantImage,
  getRestaurants,
  mapManagedRestaurant,
  toApiShape,
  uploadRestaurantImage,
  updateRestaurant as updateRestaurantApi,
} from '@/lib/api/restaurants';
import {
  createEmployee as createEmployeeApi,
  getEmployees,
  updateEmployee as updateEmployeeApi,
  type ApiEmployee,
} from '@/lib/api/employees';
import {
  createArea as createAreaApi,
  createFloor as createFloorApi,
  deleteArea as deleteAreaApi,
  deleteFloor as deleteFloorApi,
  replaceHours as replaceHoursApi,
  updateArea as updateAreaApi,
  type ApiHours,
} from '@/lib/api/structure';
import { createTable as createTableApi, deleteTable as deleteTableApi, updateTable as updateTableApi } from '@/lib/api/tables';
import {
  getRestaurantReservationMethods,
  updateRestaurantReservationMethods as updateMethodsApi,
} from '@/lib/api/reservationMethods';
import { ApiError, describeApiError } from '@/lib/api/client';
import BrandLogo from '@/components/BrandLogo';
import Notices from '@/components/Notices';
import UserMenu from '@/features/auth/components/UserMenu';
import { findFreeAreaRect, findFreeTablePosition, nextTableLabel } from './layoutPlacement';

const shapes: { value: TableShape; label: string; capacity: number }[] = [
  { value: 'square-2', label: 'Cuadrada', capacity: 2 },
  { value: 'round-4', label: 'Redonda', capacity: 4 },
  { value: 'rect-6', label: 'Rectangular', capacity: 6 },
  { value: 'large-group', label: 'Grupal', capacity: 8 },
];

const tableStyles: Record<TableShape, string> = {
  'square-2': 'h-12 w-12 rounded-lg',
  'square-4': 'h-14 w-14 rounded-lg',
  'round-4': 'h-14 w-14 rounded-full',
  'rect-6': 'h-12 w-20 rounded-lg',
  'rect-8': 'h-12 w-24 rounded-lg',
  'large-group': 'h-16 w-24 rounded-xl',
};

const weekdays: { value: Weekday; label: string; dayIndex: number }[] = [
  { value: 'sunday', label: 'Domingo', dayIndex: 0 },
  { value: 'monday', label: 'Lunes', dayIndex: 1 },
  { value: 'tuesday', label: 'Martes', dayIndex: 2 },
  { value: 'wednesday', label: 'Miércoles', dayIndex: 3 },
  { value: 'thursday', label: 'Jueves', dayIndex: 4 },
  { value: 'friday', label: 'Viernes', dayIndex: 5 },
  { value: 'saturday', label: 'Sábado', dayIndex: 6 },
];

const reservationMethodsList: {
  value: ReservationMethod;
  backendCode: string;
  label: string;
  description: string;
  supported: boolean;
}[] = [
  {
    value: 'automatic-free',
    backendCode: 'AUTO_FREE',
    label: 'Asignación automática de mesa',
    description: 'El sistema asigna la mejor mesa disponible sin costo.',
    supported: true,
  },
  {
    value: 'zone-free',
    backendCode: 'ZONE_FREE',
    label: 'Elección de zona',
    description: 'El comensal elige entre salón, terraza u otra zona.',
    supported: true,
  },
  {
    value: 'table-free',
    backendCode: 'TABLE_FREE',
    label: 'Elección de mesa en plano',
    description: 'El comensal elige directamente su mesa desde el plano.',
    supported: true,
  },
  {
    value: 'automatic-fixed-fee',
    backendCode: 'AUTO_FIXED',
    label: 'Asignación automática con tarifa fija',
    description: 'Reserva con asignación automática y pago fijo configurable por reservación.',
    supported: true,
  },
  {
    value: 'per-person-fee',
    backendCode: 'PER_PERSON',
    label: 'Reserva con tarifa por persona',
    description: 'Cobro configurable por cada comensal; el sistema asigna la mesa.',
    supported: true,
  },
  {
    value: 'table-fixed-fee',
    backendCode: 'TABLE_FIXED',
    label: 'Elección de mesa con tarifa fija',
    description: 'El comensal elige su mesa en el plano y paga una tarifa fija por reservación.',
    supported: true,
  },
  {
    value: 'table-per-person-fee',
    backendCode: 'TABLE_PER_PERSON',
    label: 'Elección de mesa con tarifa por persona',
    description: 'El comensal elige su mesa en el plano y se cobra una tarifa por cada comensal.',
    supported: true,
  },
];

function createDefaultSchedule(): RestaurantSchedule {
  return {
    monday: { enabled: true, open: '12:00', close: '22:00' },
    tuesday: { enabled: true, open: '12:00', close: '22:00' },
    wednesday: { enabled: true, open: '12:00', close: '22:00' },
    thursday: { enabled: true, open: '12:00', close: '22:00' },
    friday: { enabled: true, open: '12:00', close: '23:00' },
    saturday: { enabled: true, open: '12:00', close: '23:00' },
    sunday: { enabled: false, open: '12:00', close: '22:00' },
  };
}

export default function AdminView() {
  const dispatch = useAppDispatch();
  const auth = useAppSelector((state) => state.auth);
  const [selectorOpen, setSelectorOpen] = useState(false);
  const localRestaurants = useAppSelector((state) =>
    state.admin.restaurants.filter((item) => item.ownerEmail === auth.email),
  );

  const [apiRestaurants, setApiRestaurants] = useState<ManagedRestaurant[]>([]);
  // Estado de la carga inicial de la lista: antes un fallo se ignoraba en silencio.
  const [loadState, setLoadState] = useState<'loading' | 'error' | 'ready'>('loading');
  const [loadError, setLoadError] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [pendingUnpublish, setPendingUnpublish] = useState<ManagedRestaurant | null>(null);
  const [unpublishing, setUnpublishing] = useState(false);
  const [globalError, setGlobalError] = useState('');
  const [feedback, setFeedback] = useState('');

  const updateApiFloor = useCallback(
    (restaurantId: string, floorId: string, update: (floor: FloorLayout) => FloorLayout) => {
      setApiRestaurants((previous) =>
        previous.map((restaurant) =>
          restaurant.id === restaurantId
            ? {
                ...restaurant,
                layout: {
                  ...restaurant.layout,
                  floors: restaurant.layout.floors.map((floor) => (floor.id === floorId ? update(floor) : floor)),
                },
              }
            : restaurant,
        ),
      );
    },
    [],
  );

  const updateApiSchedule = useCallback((restaurantId: string, day: Weekday, changes: Partial<RestaurantHours>) => {
    setApiRestaurants((previous) =>
      previous.map((restaurant) =>
        restaurant.id === restaurantId
          ? {
              ...restaurant,
              schedule: {
                ...createDefaultSchedule(),
                ...restaurant.schedule,
                [day]: { ...restaurant.schedule?.[day], ...changes },
              },
            }
          : restaurant,
      ),
    );
  }, []);

  // Con sesión, la API es la fuente. La copia de `localStorage` (tomada al iniciar sesión)
  // ya no sustituye en silencio a la lista cuando la API falla o todavía no responde.
  const restaurants = auth.token ? apiRestaurants : localRestaurants;
  const selected = restaurants.find((item) => item.id === selectedId) ?? restaurants[0] ?? null;

  /**
   * Carga completa: lista y detalle de cada restaurante. Solo al entrar y al reintentar.
   * Antes dependía de `selectedId`, así que cada cambio de restaurante repetía todas las
   * peticiones (una por restaurante) y además tras cada edición.
   */
  const loadRestaurants = useCallback(async () => {
    if (!auth.token) return;
    try {
      const { restaurantes } = await getRestaurants(auth.token);
      const failed: string[] = [];
      const mapped = await Promise.all(
        restaurantes.map(async (r) => {
          try {
            const { restaurante } = await getRestaurant(r.id, auth.token);
            return mapManagedRestaurant(restaurante, auth.email);
          } catch {
            failed.push(r.nombre);
            return mapManagedRestaurant(r, auth.email);
          }
        }),
      );
      setApiRestaurants(mapped);
      setSelectedId((current) =>
        current && mapped.some((item) => item.id === current) ? current : (mapped[0]?.id ?? null),
      );
      setLoadError('');
      setLoadState('ready');
      if (failed.length > 0) {
        setGlobalError(
          `No se pudo cargar el plano y el horario de ${failed.join(', ')}. Recarga la página antes de editarlos.`,
        );
      }
    } catch (err) {
      setLoadError(describeApiError(err, 'No se pudieron cargar tus restaurantes.'));
      setLoadState('error');
    }
  }, [auth.email, auth.token]);

  useEffect(() => {
    loadRestaurants();
  }, [loadRestaurants]);

  const retryLoad = () => {
    setLoadState('loading');
    void loadRestaurants();
  };

  /** Tras editar un restaurante se vuelve a pedir solo ese (o se agrega si es nuevo). */
  const reloadRestaurant = useCallback(
    async (restaurantId: string) => {
      if (!auth.token) return;
      try {
        const { restaurante } = await getRestaurant(restaurantId, auth.token);
        const fresh = mapManagedRestaurant(restaurante, auth.email);
        setApiRestaurants((previous) =>
          previous.some((item) => item.id === fresh.id)
            ? previous.map((item) => (item.id === fresh.id ? fresh : item))
            : [...previous, fresh],
        );
      } catch {
        setGlobalError('El cambio se guardó, pero no se pudo actualizar la vista. Recarga la página.');
      }
    },
    [auth.email, auth.token],
  );

  const handleCreateRestaurant = async (data: RestaurantFormFields) => {
    setGlobalError('');
    setFeedback('');
    try {
      if (auth.token) {
        const { restaurante } = await createRestaurantApi(auth.token, {
          nombre: data.name.trim(),
          tipoCocina: data.type.trim(),
          ubicacion: data.location.trim(),
          rfc: data.rfc.trim().toUpperCase(),
          limiteMesas: data.tableCount,
          zonaHoraria: 'America/Mexico_City',
        });

        // Crear automáticamente el primer piso y su área en backend
        let starterLayoutFailed = false;
        try {
          const { piso } = await createFloorApi(auth.token, restaurante.id, {
            nombre: 'Salón principal',
            orden: 0,
          });
          await createAreaApi(auth.token, restaurante.id, {
            pisoId: piso.id,
            nombre: 'Principal',
          });
        } catch {
          // El restaurante ya existe: se avisa en lugar de ignorarlo en silencio.
          starterLayoutFailed = true;
        }

        const nuevo = mapManagedRestaurant(restaurante, auth.email);
        setApiRestaurants((prev) => [...prev, nuevo]);
        setSelectedId(nuevo.id);
        setCreating(false);
        await reloadRestaurant(nuevo.id);
        if (starterLayoutFailed) {
          setGlobalError(
            `Restaurante "${nuevo.name}" creado, pero no se pudo preparar su plano inicial. Revisa el plano y agrega el piso o el área que falten.`,
          );
        } else {
          setFeedback(`Restaurante "${nuevo.name}" creado con éxito.`);
        }
      } else {
        const id = createId();
        const nuevo: ManagedRestaurant = {
          id,
          name: data.name,
          type: data.type,
          location: data.location,
          tableCount: data.tableCount,
          ownerEmail: auth.email,
          status: 'draft',
          rating: 0,
          image: '',
          layout: {
            id,
            floors: [{ id: createId(), name: 'Salón principal', tables: [], areas: [] }],
          },
          schedule: createDefaultSchedule(),
          reservationMethods: ['automatic-free', 'table-free'],
        };
        dispatch(createRestaurantLocal(nuevo));
        setSelectedId(id);
        setCreating(false);
      }
    } catch (err) {
      setGlobalError(err instanceof ApiError ? err.message : 'No se pudo crear el restaurante.');
    }
  };

  // La API no permite borrar restaurantes: se despublican (activo = false). Antes, «Eliminar»
  // solo lo quitaba de la pantalla y reaparecía al recargar.
  const unpublish = async () => {
    if (!pendingUnpublish) return;
    const target = pendingUnpublish;
    setGlobalError('');
    setFeedback('');
    setUnpublishing(true);
    try {
      if (auth.token) {
        await updateRestaurantApi(auth.token, target.id, { activo: false });
        await reloadRestaurant(target.id);
      } else {
        dispatch(setRestaurantStatus({ restaurantId: target.id, status: 'draft' }));
      }
      setFeedback(`"${target.name}" ya no aparece en el catálogo. Puedes volver a publicarlo cuando quieras.`);
    } catch (err) {
      setGlobalError(err instanceof ApiError ? err.message : 'No se pudo despublicar el restaurante.');
    } finally {
      setUnpublishing(false);
      setPendingUnpublish(null);
    }
  };

  return (
    <div className="min-h-screen bg-brand-secondary text-brand-primary">
      <header className="border-b border-border bg-white px-5 py-4 md:px-8">
        <div className="mx-auto flex max-w-[1536px] flex-wrap items-center gap-x-4 gap-y-3">
          <div className="contents">
            <BrandLogo to="/admin" />
            <span className="hidden h-5 w-px bg-border sm:block" aria-hidden="true" />
            <div className="relative order-last w-full sm:order-none sm:w-auto">
              <button
                type="button"
                onClick={() => setSelectorOpen((open) => !open)}
                aria-haspopup="listbox"
                aria-expanded={selectorOpen}
                className="flex h-10 w-full items-center justify-between gap-2 rounded-full border border-border bg-white pl-4 pr-3 text-sm font-medium sm:w-auto sm:max-w-65 text-brand-primary transition-colors hover:border-gray-300"
              >
                <span className="truncate">
                  {creating
                    ? 'Nuevo restaurante'
                    : (selected?.name ?? (auth.token && loadState === 'loading' ? 'Cargando…' : 'Sin restaurantes'))}
                </span>
                <ChevronDown className="h-4 w-4 shrink-0 text-gray-500" aria-hidden="true" />
              </button>
              {selectorOpen && (
                <>
                  <button
                    type="button"
                    aria-label="Cerrar selector"
                    className="fixed inset-0 z-40 cursor-default"
                    onClick={() => setSelectorOpen(false)}
                  />
                  <div
                    role="listbox"
                    className="absolute left-0 top-12 z-50 w-72 rounded-2xl border border-border bg-white p-2 shadow-xl"
                  >
                    {restaurants.map((restaurant) => {
                      const active = restaurant.id === selected?.id && !creating;
                      return (
                        <button
                          key={restaurant.id}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onClick={() => {
                            setSelectedId(restaurant.id);
                            setCreating(false);
                            setGlobalError('');
                            setSelectorOpen(false);
                          }}
                          className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors hover:bg-brand-secondary"
                        >
                          <span className="min-w-0">
                            <span className={`block truncate ${active ? 'font-semibold' : 'font-medium'} text-brand-primary`}>
                              {restaurant.name}
                            </span>
                            <span className="mt-0.5 flex items-center gap-1.5 text-xs text-gray-500">
                              <span
                                aria-hidden="true"
                                className={`h-1.5 w-1.5 rounded-full ${
                                  restaurant.status === 'published' ? 'bg-emerald-600' : 'bg-gray-400'
                                }`}
                              />
                              {restaurant.status === 'published' ? 'Publicado' : 'Borrador'}
                            </span>
                          </span>
                          {active && <Check className="h-4 w-4 shrink-0 text-brand-primary" aria-hidden="true" />}
                        </button>
                      );
                    })}
                    {restaurants.length === 0 && (
                      <p className="px-3 py-3 text-sm text-gray-500">Aún no tienes restaurantes creados.</p>
                    )}
                    <div className="mt-1 border-t border-border pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setCreating(true);
                          setGlobalError('');
                          setSelectorOpen(false);
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-brand-primary transition-colors hover:bg-brand-secondary"
                      >
                        <Plus className="h-4 w-4" /> Nuevo restaurante
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
          <div className="ml-auto">
            <UserMenu />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] space-y-6 p-5 md:p-8 md:pt-10">
        <Notices
          error={globalError}
          success={feedback}
          onDismiss={() => {
            setGlobalError('');
            setFeedback('');
          }}
        />

        {/* Sección principal */}
        <section>
          {creating ? (
            <RestaurantForm onSubmit={handleCreateRestaurant} onCancel={() => setCreating(false)} />
          ) : selected ? (
            <Editor
              restaurant={selected}
              token={auth.token}
              onUnpublish={setPendingUnpublish}
              onReload={() => reloadRestaurant(selected.id)}
              onFloorChange={(floorId, update) => updateApiFloor(selected.id, floorId, update)}
              onScheduleChange={(day, changes) => updateApiSchedule(selected.id, day, changes)}
            />
          ) : auth.token && loadState === 'loading' ? (
            <p className="py-24 text-center text-sm text-gray-500">Cargando tus restaurantes…</p>
          ) : auth.token && loadState === 'error' ? (
            <div className="flex min-h-[430px] flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center">
              <AlertTriangle className="h-8 w-8 text-amber-600" aria-hidden="true" />
              <p role="alert" className="max-w-md text-sm text-gray-600">{loadError}</p>
              <button
                type="button"
                onClick={retryLoad}
                className="h-11 rounded-full bg-brand-primary px-6 text-sm font-medium text-white transition-colors hover:bg-black"
              >
                Reintentar
              </button>
            </div>
          ) : (
            <Empty onCreate={() => setCreating(true)} />
          )}
        </section>
      </main>

      {pendingUnpublish && (
        <UnpublishRestaurantModal
          restaurant={pendingUnpublish}
          busy={unpublishing}
          onCancel={() => setPendingUnpublish(null)}
          onConfirm={unpublish}
        />
      )}
    </div>
  );
}

type RestaurantFormFields = {
  name: string;
  type: string;
  location: string;
  rfc: string;
  tableCount: number;
};

function RestaurantForm({
  onSubmit,
  onCancel,
}: {
  onSubmit: (data: RestaurantFormFields) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState('');
  const [type, setType] = useState('');
  const [location, setLocation] = useState('');
  const [rfc, setRfc] = useState('XAXX010101000');
  const [tableCount] = useState(500);
  // Evita crear el restaurante dos veces con un doble clic o Enter repetido.
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  return (
    <form
      onSubmit={async (event: FormEvent) => {
        event.preventDefault();
        if (submittingRef.current) return;
        submittingRef.current = true;
        setSubmitting(true);
        try {
          await onSubmit({ name, type, location, rfc, tableCount });
        } finally {
          submittingRef.current = false;
          setSubmitting(false);
        }
      }}
      className="max-w-2xl rounded-2xl border border-border bg-white p-6 shadow-sm md:p-8"
    >
      <div className="mb-8 flex items-center gap-3">
        <span className="rounded-xl bg-brand-secondary p-3">
          <Building2 className="h-6 w-6 text-brand-primary" />
        </span>
        <div>
          <h2 className="font-serif text-3xl">Crea tu restaurante</h2>
          <p className="mt-1 text-sm text-gray-500">
            Registra los datos operativos requeridos por la plataforma para comenzar.
          </p>
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Nombre del restaurante" value={name} setValue={setName} placeholder="Ej. Casa del Olivo" wide />
        <Field label="Tipo de cocina" value={type} setValue={setType} placeholder="Ej. Mexicana contemporánea" />
        <Field label="Ubicación" value={location} setValue={setLocation} placeholder="Ej. Av. Reforma 123, CDMX" />
        <Field
          label="RFC fiscal (12-13 caracteres)"
          value={rfc}
          setValue={setRfc}
          placeholder="Ej. XAXX010101000"
        />
      </div>

      <div className="mt-8 flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          disabled={submitting}
          className="h-11 rounded-full border border-border bg-white px-6 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={submitting || !name || !type || !location || !rfc || tableCount < 1}
          className="inline-flex h-11 items-center gap-2 rounded-full bg-brand-primary px-6 text-sm font-medium text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-40"
        >
          <CirclePlus className="h-4 w-4" /> {submitting ? 'Registrando…' : 'Registrar Restaurante'}
        </button>
      </div>
    </form>
  );
}

function Field({
  label,
  value,
  setValue,
  placeholder,
  wide = false,
}: {
  label: string;
  value: string;
  setValue: (value: string) => void;
  placeholder: string;
  wide?: boolean;
}) {
  return (
    <label className={wide ? 'sm:col-span-2' : ''}>
      <span className="mb-2 block text-sm font-medium text-gray-600">{label}</span>
      <input
        required
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={placeholder}
        className="h-11 w-full rounded-xl border border-border bg-white px-4 text-sm outline-none focus:border-brand-primary"
      />
    </label>
  );
}

type PendingConfirmation = {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
};

/** Confirmación para acciones que no se pueden deshacer (borrar piso, área o mesa). */
function ConfirmDialog({
  confirmation,
  busy,
  onCancel,
  onConfirm,
}: {
  confirmation: PendingConfirmation;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const latest = useRef({ busy, onCancel });
  useEffect(() => {
    latest.current = { busy, onCancel };
  });

  // Foco inicial en «Cancelar» (la opción segura) y Escape para cerrar.
  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !latest.current.busy) latest.current.onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(event) => !busy && event.target === event.currentTarget && onCancel()}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-message"
        className="w-full max-w-md rounded-2xl border border-border bg-white p-6 shadow-xl"
      >
        <div className="flex items-start gap-4">
          <span className="rounded-full bg-red-50 p-3 text-red-700">
            <Trash2 className="h-5 w-5" />
          </span>
          <div>
            <h2 id="confirm-title" className="font-serif text-2xl text-brand-primary">
              {confirmation.title}
            </h2>
            <p id="confirm-message" className="mt-2 text-sm leading-relaxed text-gray-500">
              {confirmation.message}
            </p>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="h-10 rounded-full border border-border bg-white px-5 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-red-700 px-5 text-sm font-medium text-white transition-colors hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash2 className="h-4 w-4" /> {busy ? 'Eliminando…' : confirmation.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function UnpublishRestaurantModal({
  restaurant,
  busy,
  onCancel,
  onConfirm,
}: {
  restaurant: ManagedRestaurant;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(event) => !busy && event.target === event.currentTarget && onCancel()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="unpublish-title"
        className="w-full max-w-md rounded-2xl border border-border bg-white p-6 shadow-xl"
      >
        <div className="flex items-start gap-4">
          <span className="rounded-full bg-amber-50 p-3 text-amber-700">
            <AlertTriangle className="h-5 w-5" />
          </span>
          <div>
            <h2 id="unpublish-title" className="font-serif text-2xl text-brand-primary">
              Despublicar restaurante
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-gray-500">
              <strong className="font-semibold text-gray-700">{restaurant.name}</strong> dejará de aparecer en el
              catálogo y los clientes no podrán hacer reservas nuevas, ni en línea ni presenciales.
            </p>
            <p className="mt-2 text-sm leading-relaxed text-gray-500">
              Las reservas existentes se conservan y recepción puede seguir atendiéndolas. Su plano, horario y
              equipo no cambian, y puedes volver a publicarlo cuando quieras.
            </p>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="h-10 rounded-full border border-border bg-white px-5 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-brand-primary px-5 text-sm font-medium text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-40"
          >
            <EyeOff className="h-4 w-4" /> {busy ? 'Despublicando…' : 'Despublicar'}
          </button>
        </div>
      </div>
    </div>
  );
}

function Editor({
  restaurant,
  token,
  onUnpublish,
  onReload,
  onFloorChange,
  onScheduleChange,
}: {
  restaurant: ManagedRestaurant;
  token: string;
  onUnpublish: (restaurant: ManagedRestaurant) => void;
  onReload: () => void | Promise<void>;
  onFloorChange: (floorId: string, update: (floor: FloorLayout) => FloorLayout) => void;
  onScheduleChange: (day: Weekday, changes: Partial<RestaurantHours>) => void;
}) {
  const dispatch = useAppDispatch();
  const [floorId, setFloorId] = useState(restaurant.layout.floors[0]?.id ?? '');
  const [areaName, setAreaName] = useState('');
  const [areaId, setAreaId] = useState(restaurant.layout.floors[0]?.areas?.[0]?.id ?? '');
  const [shape, setShape] = useState<TableShape>('round-4');
  const [activeScreen, setActiveScreen] = useState<'tables' | 'capacity' | 'team' | 'schedule' | 'methods' | 'profile'>('tables');
  const [actionsOpen, setActionsOpen] = useState(false);
  const [editorError, setEditorError] = useState('');
  const [editorSuccess, setEditorSuccess] = useState('');
  // Lo que el admin escribe en "Límite de mesas", ligado al restaurante en que lo escribió.
  // El Editor no se vuelve a montar al cambiar de restaurante: sin este vínculo, el campo
  // conservaba el límite del restaurante anterior y "Guardar" lo escribía en el nuevo.
  const [capacityDraft, setCapacityDraft] = useState<{ restaurantId: string; value: number } | null>(null);
  // Una acción de estructura a la vez: un doble clic ya no crea dos mesas (la segunda
  // chocaba por etiqueta repetida) ni repite borrados.
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [confirmation, setConfirmation] = useState<PendingConfirmation | null>(null);

  const runExclusive = async (action: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await action();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const confirmPending = async () => {
    if (!confirmation) return;
    await runExclusive(confirmation.onConfirm);
    setConfirmation(null);
  };

  const floor = restaurant.layout.floors.find((item) => item.id === floorId) || restaurant.layout.floors[0];
  useEffect(() => {
    setAreaId(floor?.areas?.[0]?.id ?? '');
  }, [floorId, floor?.areas]);
  const selectedShape = useMemo(() => shapes.find((item) => item.value === shape)!, [shape]);

  const newFloor = async () => {
    setEditorError('');
    setEditorSuccess('');
    // Primer «Piso n» libre: con «Piso ${total + 1}», borrar un piso intermedio
    // repetía un nombre existente y la API respondía 409.
    const usedNames = new Set(restaurant.layout.floors.map((item) => item.name.trim().toLowerCase()));
    let number = restaurant.layout.floors.length + 1;
    while (usedNames.has(`piso ${number}`)) number += 1;
    const nombre = `Piso ${number}`;
    try {
      if (token) {
        const { piso } = await createFloorApi(token, restaurant.id, {
          nombre,
          orden: restaurant.layout.floors.length,
        });
        try {
          // Área por defecto para poder añadir mesas
          await createAreaApi(token, restaurant.id, { pisoId: piso.id, nombre: 'Principal' });
          setEditorSuccess(`Piso "${nombre}" creado.`);
        } catch (err) {
          // El piso sí se creó: se avisa y se recarga en vez de mostrar «Error al crear piso».
          setEditorError(
            `Se creó "${nombre}", pero no su área inicial (${describeApiError(err, 'error de conexión')}). Agrégala desde «Nueva área».`,
          );
        }
        setFloorId(piso.id);
        await onReload();
      } else {
        const item: FloorLayout = { id: createId(), name: nombre, tables: [], areas: [] };
        dispatch(addFloor({ restaurantId: restaurant.id, floor: item }));
        setFloorId(item.id);
      }
    } catch (err) {
      setEditorError(err instanceof ApiError ? err.message : 'Error al crear piso.');
    }
  };

  const removeSelectedFloor = async (floorToDeleteId: string) => {
    setEditorError('');
    try {
      if (token) {
        await deleteFloorApi(token, floorToDeleteId);
        setEditorSuccess('Piso eliminado.');
        await onReload();
      } else {
        dispatch(removeFloor({ restaurantId: restaurant.id, floorId: floorToDeleteId }));
      }
    } catch (err) {
      setEditorError(err instanceof ApiError ? err.message : 'No se pudo eliminar el piso.');
    }
  };

  const newArea = async () => {
    if (!floor || !areaName.trim()) return;
    setEditorError('');
    const rect = findFreeAreaRect(floor);
    try {
      if (token) {
        await createAreaApi(token, restaurant.id, {
          pisoId: floor.id,
          nombre: areaName.trim(),
          posX: rect.x,
          posY: rect.y,
          ancho: rect.width,
          alto: rect.height,
        });
        setAreaName('');
        setEditorSuccess('Área creada exitosamente.');
        await onReload();
      } else {
        dispatch(
          addArea({
            restaurantId: restaurant.id,
            floorId: floor.id,
            area: {
              id: createId(),
              name: areaName.trim(),
              position: { x: rect.x, y: rect.y },
              size: { width: rect.width, height: rect.height },
              color: '#f5f5f4',
            },
          }),
        );
        setAreaName('');
      }
    } catch (err) {
      setEditorError(err instanceof ApiError ? err.message : 'Error al crear área.');
    }
  };

  const removeSelectedArea = async (areaId: string) => {
    setEditorError('');
    try {
      if (token) {
        const areaToDelete = floor.areas?.find((area) => area.id === areaId);
        const transfers = floor.tables.flatMap((table) => {
          const destination = floor.areas?.find((area) =>
            area.id !== areaId
            && table.position.x >= area.position.x
            && table.position.x <= area.position.x + area.size.width
            && table.position.y >= area.position.y
            && table.position.y <= area.position.y + area.size.height,
          );
          return destination ? [{ table, destination }] : [];
        });

        // La posición y el área se guardaban por separado en versiones anteriores.
        // Reconciliamos las mesas que ya están visualmente dentro de otra área antes
        // de pedir al servidor que elimine el área seleccionada.
        for (const { table, destination } of transfers) {
          await updateTableApi(token, table.id, { areaId: destination.id });
          dispatch(
            moveTable({
              restaurantId: restaurant.id,
              floorId: floor.id,
              tableId: table.id,
              position: table.position,
              areaId: destination.id,
              area: destination.name,
            }),
          );
        }
        if (transfers.length > 0) {
          onFloorChange(floor.id, (currentFloor) => ({
            ...currentFloor,
            tables: currentFloor.tables.map((table) => {
              const transfer = transfers.find((item) => item.table.id === table.id);
              return transfer
                ? { ...table, areaId: transfer.destination.id, area: transfer.destination.name }
                : table;
            }),
          }));
        }

        const stillInArea = floor.tables.filter((table) =>
          table.areaId === areaId && !transfers.some((item) => item.table.id === table.id),
        );
        if (areaToDelete && stillInArea.length > 0) {
          setEditorError(
            `No se puede eliminar "${areaToDelete.name}": coloca sus ${stillInArea.length} mesa(s) dentro de otra área primero.`,
          );
          return;
        }

        await deleteAreaApi(token, areaId);
        setEditorSuccess('Área eliminada.');
        await onReload();
      } else {
        dispatch(removeArea({ restaurantId: restaurant.id, floorId: floor.id, areaId }));
      }
    } catch (err) {
      setEditorError(err instanceof ApiError ? err.message : 'No se pudo eliminar el área.');
    }
  };

  const configuredTableCount = restaurant.tableCount ?? 12;
  const tableCapacity =
    capacityDraft?.restaurantId === restaurant.id ? capacityDraft.value : configuredTableCount;
  const setTableCapacity = (value: number) => setCapacityDraft({ restaurantId: restaurant.id, value });
  const placedTables = restaurant.layout.floors.reduce((total, item) => total + item.tables.length, 0);

  const newTable = async () => {
    if (!floor) return;
    setEditorError('');
    const targetArea = floor.areas?.find((area) => area.id === areaId) ?? floor.areas?.[0];
    const etiqueta = nextTableLabel(restaurant.layout.floors);
    const position = findFreeTablePosition(floor, targetArea);

    try {
      if (token && targetArea) {
        await createTableApi(token, restaurant.id, {
          areaId: targetArea.id,
          etiqueta,
          capacidad: selectedShape.capacity,
          forma: toApiShape(shape),
          posX: position.x,
          posY: position.y,
        });
        setEditorSuccess(`Mesa "${etiqueta}" agregada al área ${targetArea.name}.`);
        await onReload();
      } else {
        dispatch(
          addTable({
            restaurantId: restaurant.id,
            floorId: floor.id,
            table: {
              id: createId(),
              label: etiqueta,
              capacity: selectedShape.capacity,
              status: 'available',
              shape,
              position,
            },
          }),
        );
      }
    } catch (err) {
      setEditorError(err instanceof ApiError ? err.message : 'No se pudo crear la mesa.');
    }
  };

  const removeSelectedTable = async (tableId: string) => {
    setEditorError('');
    try {
      if (token) {
        await deleteTableApi(token, tableId);
        setEditorSuccess('Mesa eliminada.');
        await onReload();
      } else {
        dispatch(removeTable({ restaurantId: restaurant.id, floorId: floor.id, tableId }));
      }
    } catch (err) {
      setEditorError(err instanceof ApiError ? err.message : 'Error al eliminar mesa.');
    }
  };

  const saveTableCapacity = async () => {
    setEditorError('');
    setEditorSuccess('');
    if (tableCapacity < 1) {
      setEditorError('El límite debe ser al menos 1 mesa.');
      return;
    }
    try {
      if (token) {
        await updateRestaurantApi(token, restaurant.id, { limiteMesas: tableCapacity });
        setEditorSuccess(`Capacidad actualizada a ${tableCapacity} mesas.`);
        await onReload();
        // Ya guardado: el campo vuelve a mostrar el valor confirmado por la API.
        setCapacityDraft(null);
      } else {
        setEditorSuccess(`Capacidad configurada en ${tableCapacity} mesas.`);
      }
    } catch (err) {
      setEditorError(err instanceof ApiError ? err.message : 'No se pudo actualizar la capacidad.');
    }
  };

  // Los cambios del panel se guardan en la API al hacerlos; publicar solo cambia la
  // visibilidad en el catálogo. Por eso solo se ofrece cuando el restaurante es borrador.
  const publish = async () => {
    setEditorError('');
    setEditorSuccess('');
    try {
      if (token) {
        await updateRestaurantApi(token, restaurant.id, { activo: true });
        setEditorSuccess('Restaurante publicado en el catálogo.');
        await onReload();
      } else {
        dispatch(
          setRestaurantStatus({
            restaurantId: restaurant.id,
            status: 'published',
          }),
        );
      }
    } catch (err) {
      setEditorError(err instanceof ApiError ? err.message : 'No se pudo publicar el restaurante.');
    }
  };

  const schedule = restaurant.schedule ?? createDefaultSchedule();
  const screens = [
    { value: 'tables' as const, label: 'Distribución de mesas' },
    { value: 'team' as const, label: 'Equipo y Accesos' },
    { value: 'schedule' as const, label: 'Horario' },
    { value: 'methods' as const, label: 'Tipos de reserva' },
    { value: 'profile' as const, label: 'Imagen' },
  ];

  return (
    <div className="space-y-5">
      {/* Encabezado del restaurante seleccionado */}
      <div className="flex flex-col justify-between gap-6 pb-2 sm:flex-row sm:items-end">
        <div className="min-w-0">
          <p className="mb-2 flex items-center gap-2 text-sm text-gray-500">
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${restaurant.status === 'published' ? 'bg-emerald-600' : 'bg-gray-400'}`}
            />
            {restaurant.status === 'published' ? 'Publicado' : 'Borrador'}
            <span aria-hidden="true">·</span>
            <span className="truncate">{restaurant.type} · {restaurant.location}</span>
          </p>
          <h1 className="font-serif text-4xl font-medium tracking-tight">{restaurant.name}</h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {restaurant.status !== 'published' && (
            <button
              type="button"
              onClick={publish}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-brand-primary px-6 text-sm font-medium text-white transition-colors hover:bg-black"
            >
              <Send className="h-4 w-4" />
              Publicar restaurante
            </button>
          )}
          <div className="relative">
            <button
              type="button"
              onClick={() => setActionsOpen((open) => !open)}
              aria-label="Más acciones"
              aria-haspopup="menu"
              aria-expanded={actionsOpen}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-white text-brand-primary transition-colors hover:border-gray-300"
            >
              <Ellipsis className="h-5 w-5" />
            </button>
            {actionsOpen && (
              <>
                <button
                  type="button"
                  aria-label="Cerrar menú"
                  className="fixed inset-0 z-40 cursor-default"
                  onClick={() => setActionsOpen(false)}
                />
                <div role="menu" className="absolute right-0 top-14 z-50 w-56 rounded-2xl border border-border bg-white p-2 shadow-xl">
                  <Link
                    role="menuitem"
                    to={`/mesero/${restaurant.id}`}
                    className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm text-gray-700 transition-colors hover:bg-brand-secondary"
                  >
                    <Utensils className="h-4 w-4" /> Vista de mesero
                  </Link>
                  <Link
                    role="menuitem"
                    to={`/recepcion/${restaurant.id}`}
                    className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm text-gray-700 transition-colors hover:bg-brand-secondary"
                  >
                    <DoorOpen className="h-4 w-4" /> Abrir recepción
                  </Link>
                  {restaurant.status === 'published' && (
                    <>
                      <div className="my-1 border-t border-border" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setActionsOpen(false);
                          onUnpublish(restaurant);
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm text-gray-700 transition-colors hover:bg-amber-50 hover:text-amber-800"
                      >
                        <EyeOff className="h-4 w-4" /> Despublicar restaurante
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {confirmation && (
        <ConfirmDialog
          confirmation={confirmation}
          busy={busy}
          onCancel={() => setConfirmation(null)}
          onConfirm={confirmPending}
        />
      )}

      {/* Alertas */}
      <Notices
        error={editorError}
        success={editorSuccess}
        onDismiss={() => {
          setEditorError('');
          setEditorSuccess('');
        }}
      />

      {/* Navegación por pestañas */}
      <nav aria-label="Secciones del restaurante" className="flex gap-8 overflow-x-auto border-b border-border">
        {screens.map((screen) => (
          <button
            key={screen.value}
            type="button"
            onClick={() => {
              setActiveScreen(screen.value);
              setEditorError('');
              setEditorSuccess('');
            }}
            aria-current={activeScreen === screen.value ? 'page' : undefined}
            className={`-mb-px whitespace-nowrap border-b-2 pb-3 text-sm font-medium transition-colors ${
              activeScreen === screen.value
                ? 'border-brand-primary text-brand-primary'
                : 'border-transparent text-gray-500 hover:text-brand-primary'
            }`}
          >
            {screen.label}
          </button>
        ))}
      </nav>

      {/* Pantallas secundarias */}
      {activeScreen === 'team' && (
        <EmployeeManager restaurantId={restaurant.id} token={token} />
      )}
      {activeScreen === 'schedule' && (
        <ScheduleEditor
          restaurantId={restaurant.id}
          schedule={schedule}
          token={token}
          onScheduleChange={onScheduleChange}
        />
      )}
      {activeScreen === 'profile' && (
        <ImageEditor restaurant={restaurant} token={token} onReload={onReload} />
      )}
      {activeScreen === 'methods' && (
        <ReservationMethodsEditor restaurantId={restaurant.id} token={token} />
      )}

      {/* Pantalla principal de mesas y plano */}
      {activeScreen === 'tables' && (
        <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_320px]">
          {/* Plano */}
          <div className="min-w-0 space-y-5">
            {/* Pisos */}
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Pisos">
              {restaurant.layout.floors.map((item) => {
                const active = floor?.id === item.id;
                return (
                  <div
                    key={item.id}
                    className={`flex h-10 items-center rounded-full border text-sm font-medium transition-colors ${
                      active
                        ? 'border-brand-primary bg-brand-primary text-white'
                        : 'border-border bg-white text-gray-600 hover:border-gray-300 hover:text-brand-primary'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setFloorId(item.id)}
                      aria-pressed={active}
                      className="h-full rounded-full pl-5 pr-3"
                    >
                      {item.name}
                      <span className="ml-2 text-xs opacity-70">{item.tables.length}</span>
                    </button>
                    {active && restaurant.layout.floors.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmation({
                            title: 'Eliminar piso',
                            message: `Se eliminará «${item.name}» junto con sus áreas. Si el piso tiene mesas, primero elimínalas o muévelas. Esta acción no se puede deshacer.`,
                            confirmLabel: 'Eliminar piso',
                            onConfirm: () => removeSelectedFloor(item.id),
                          })
                        }
                        disabled={busy}
                        className="mr-2 rounded-full p-1 transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40"
                        title={`Eliminar ${item.name}`}
                        aria-label={`Eliminar ${item.name}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {(!active || restaurant.layout.floors.length === 1) && <span className="pr-2" />}
                  </div>
                );
              })}
              <button
                type="button"
                onClick={() => runExclusive(newFloor)}
                disabled={busy}
                className="flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium text-gray-500 transition-colors hover:text-brand-primary disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Plus className="h-4 w-4" /> Piso
              </button>
            </div>

            {/* Áreas del piso */}
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Áreas del piso">
              <span className="mr-1 text-sm text-gray-500">Áreas</span>
              {floor?.areas?.map((area) => {
                const active = area.id === areaId;
                return (
                  <div
                    key={area.id}
                    className={`flex h-9 items-center rounded-full border bg-white text-sm transition-colors ${
                      active ? 'border-brand-primary text-brand-primary' : 'border-border text-gray-600 hover:border-gray-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setAreaId(area.id)}
                      aria-pressed={active}
                      className="h-full max-w-[160px] truncate rounded-full pl-4 pr-2 font-medium"
                    >
                      {area.name}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmation({
                          title: 'Eliminar área',
                          message: `Se eliminará el área «${area.name}». Las mesas que estén colocadas dentro de otra área pasarán a ella; si aún quedan mesas en «${area.name}», no se eliminará. Esta acción no se puede deshacer.`,
                          confirmLabel: 'Eliminar área',
                          onConfirm: () => removeSelectedArea(area.id),
                        })
                      }
                      disabled={busy}
                      className="mr-2 rounded-full p-1 text-gray-500 transition-colors hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-40"
                      title={`Eliminar área ${area.name}`}
                      aria-label={`Eliminar área ${area.name}`}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
              <div className="flex items-center">
                <input
                  value={areaName}
                  onChange={(event) => setAreaName(event.target.value)}
                  onKeyDown={(event) => event.key === 'Enter' && runExclusive(newArea)}
                  placeholder="Nueva área"
                  aria-label="Nombre de la nueva área"
                  className="h-9 w-36 rounded-full border border-border bg-white px-4 text-sm outline-none focus:border-brand-primary"
                />
                {areaName.trim() && (
                  <button
                    type="button"
                    onClick={() => runExclusive(newArea)}
                    disabled={busy}
                    aria-label="Agregar área"
                    className="ml-2 flex h-9 w-9 items-center justify-center rounded-full bg-brand-primary text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
            {(!floor?.areas || floor.areas.length === 0) && (
              <p className="text-sm text-gray-500">Crea un área para poder asignar y ordenar mesas.</p>
            )}

            {floor && (
              <Canvas
                restaurantId={restaurant.id}
                token={token}
                floor={floor}
                onRemoveTable={(tableId) => {
                  const label = floor.tables.find((table) => table.id === tableId)?.label ?? '';
                  setConfirmation({
                    title: 'Eliminar mesa',
                    message: `Se eliminará la mesa ${label}. Las reservas pasadas se conservan, pero ya no mostrarán esta mesa; si tiene reservas activas, primero cancélalas o complétalas. Esta acción no se puede deshacer.`,
                    confirmLabel: 'Eliminar mesa',
                    onConfirm: () => removeSelectedTable(tableId),
                  });
                }}
                onFloorChange={onFloorChange}
                onError={(message) => {
                  setEditorSuccess('');
                  setEditorError(message);
                }}
              />
            )}
          </div>

          {/* Panel lateral */}
          <aside className="space-y-10 xl:pt-1">
            <section>
              <h3 className="font-serif text-xl font-medium">Añadir mesa</h3>
              <p className="mt-1 text-sm text-gray-500">
                {floor?.areas?.find((area) => area.id === areaId)
                  ? `Se colocará en ${floor.areas.find((area) => area.id === areaId)?.name}.`
                  : 'Elige un tipo de mesa.'}
              </p>
              <div className="mt-5 grid grid-cols-2 gap-3">
                {shapes.map((item) => {
                  const active = shape === item.value;
                  const glyph = {
                    'square-2': 'h-5 w-5 rounded-md',
                    'square-4': 'h-5 w-5 rounded-md',
                    'round-4': 'h-5 w-5 rounded-full',
                    'rect-6': 'h-5 w-8 rounded-md',
                    'rect-8': 'h-5 w-8 rounded-md',
                    'large-group': 'h-5 w-10 rounded-lg',
                  }[item.value];
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setShape(item.value)}
                      aria-pressed={active}
                      className={`flex flex-col items-start gap-3 rounded-2xl border bg-white p-4 text-left transition-colors ${
                        active ? 'border-brand-primary ring-1 ring-brand-primary' : 'border-border hover:border-gray-300'
                      }`}
                    >
                      <span className={`border-2 border-brand-primary ${glyph}`} aria-hidden="true" />
                      <span>
                        <span className="block text-sm font-medium text-brand-primary">{item.label}</span>
                        <span className="block text-xs text-gray-500">{item.capacity} personas</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                disabled={busy || placedTables >= configuredTableCount || !floor?.areas?.length}
                onClick={() => runExclusive(newTable)}
                className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-brand-primary text-sm font-medium text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
                {placedTables >= configuredTableCount
                  ? `Límite (${configuredTableCount}) alcanzado`
                  : !floor?.areas?.length
                  ? 'Agrega un área primero'
                  : 'Añadir mesa'}
              </button>
            </section>

            <section className="border-t border-border pt-8">
              <h3 className="font-serif text-xl font-medium">Capacidad</h3>
              <p className="mt-1 text-sm text-gray-500">
                {placedTables} de {configuredTableCount} mesas colocadas
              </p>
              <div
                className="mt-3 h-1.5 overflow-hidden rounded-full bg-border"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={configuredTableCount}
                aria-valuenow={placedTables}
              >
                <div
                  className="h-full rounded-full bg-brand-primary transition-all"
                  style={{ width: `${Math.min(100, (placedTables / Math.max(1, configuredTableCount)) * 100)}%` }}
                />
              </div>
              <label htmlFor="table-capacity" className="mb-2 mt-6 block text-sm font-medium text-gray-600">
                Límite de mesas
              </label>
              <div className="flex gap-2">
                <input
                  id="table-capacity"
                  type="number"
                  min={Math.max(1, placedTables)}
                  max={500}
                  value={tableCapacity}
                  onChange={(event) => setTableCapacity(Number(event.target.value))}
                  className="h-11 min-w-0 flex-1 rounded-full border border-border bg-white px-5 text-sm outline-none focus:border-brand-primary"
                />
                <button
                  type="button"
                  onClick={saveTableCapacity}
                  disabled={tableCapacity < placedTables}
                  className="h-11 rounded-full border border-border bg-white px-5 text-sm font-medium text-brand-primary transition-colors hover:border-gray-300 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Guardar
                </button>
              </div>
              {tableCapacity < placedTables && (
                <p className="mt-2 text-sm text-red-700">
                  Debe ser mayor o igual a las {placedTables} mesas ya colocadas.
                </p>
              )}
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}

function EmployeeManager({
  restaurantId,
  token,
}: {
  restaurantId: string;
  token: string;
}) {
  // Lista ligada al restaurante que la pidió: el componente no se vuelve a montar al
  // cambiar de restaurante y antes mostraba un momento el equipo del anterior.
  const [team, setTeam] = useState<{ restaurantId: string; employees: ApiEmployee[] } | null>(null);
  const [loadError, setLoadError] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'RECEPCIONISTA' | 'MESERO'>('MESERO');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  // Evitan duplicar cuentas con un doble clic y cambiar dos veces el mismo empleado.
  const [creating, setCreating] = useState(false);
  const creatingRef = useRef(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const latestLoad = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++latestLoad.current;
    if (!token) return;
    try {
      const { empleados } = await getEmployees(token, restaurantId);
      if (requestId !== latestLoad.current) return;
      setLoadError('');
      setTeam({ restaurantId, employees: empleados });
    } catch (err) {
      if (requestId !== latestLoad.current) return;
      // Antes se ignoraba y la pantalla decía «No hay empleados registrados».
      setLoadError(describeApiError(err, 'No se pudo cargar el equipo de este restaurante.'));
    }
  }, [restaurantId, token]);

  useEffect(() => {
    load();
  }, [load]);

  const employees = team?.restaurantId === restaurantId ? team.employees : null;

  const addEmployee = async (event: FormEvent) => {
    event.preventDefault();
    if (creatingRef.current) return;
    setError('');
    setSuccess('');
    const normalizedEmail = email.trim().toLowerCase();
    if (password.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres.');
      return;
    }

    creatingRef.current = true;
    setCreating(true);
    try {
      if (token) {
        await createEmployeeApi(token, restaurantId, {
          nombre: name.trim(),
          email: normalizedEmail,
          password,
          rol: role,
        });
        setName('');
        setEmail('');
        setPassword('');
        setSuccess('Cuenta creada y vinculada al restaurante.');
        await load();
      }
    } catch (err) {
      setError(describeApiError(err, 'Error al crear la cuenta de empleado.'));
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  };

  const toggleActive = async (employeeId: string, currentActive: boolean) => {
    if (updatingId) return;
    setError('');
    setUpdatingId(employeeId);
    try {
      if (token) {
        await updateEmployeeApi(token, employeeId, { activo: !currentActive });
        setSuccess(currentActive ? 'Cuenta desactivada.' : 'Cuenta reactivada.');
        await load();
      }
    } catch (err) {
      setError(describeApiError(err, 'No se pudo actualizar el empleado.'));
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <section className="max-w-3xl pt-2">
      <h3 className="font-serif text-2xl font-medium">Equipo y accesos</h3>
      <p className="mb-8 mt-1 text-sm text-gray-500">
        Registra credenciales para meseros y recepcionistas. Podrán ingresar al sistema desde la pantalla de login.
      </p>

      <Notices error={error} success={success} onDismiss={() => { setError(''); setSuccess(''); }} />

      <form onSubmit={addEmployee} className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
        <input
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Nombre"
          className="h-11 rounded-xl border border-border bg-white px-4 text-sm outline-none focus:border-brand-primary"
        />
        <input
          required
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="correo@equipo.com"
          className="h-11 rounded-xl border border-border bg-white px-4 text-sm outline-none focus:border-brand-primary"
        />
        <input
          required
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Contraseña (mín 8 car.)"
          className="h-11 rounded-xl border border-border bg-white px-4 text-sm outline-none focus:border-brand-primary"
        />
        <select
          value={role}
          onChange={(event) => setRole(event.target.value as 'RECEPCIONISTA' | 'MESERO')}
          className="h-11 rounded-xl border border-border bg-white px-4 text-sm outline-none focus:border-brand-primary"
        >
          <option value="MESERO">Mesero</option>
          <option value="RECEPCIONISTA">Recepcionista</option>
        </select>
        <button
          disabled={creating}
          className="h-11 rounded-full bg-brand-primary px-6 text-sm font-medium text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-40 sm:col-span-2 md:col-span-4 md:justify-self-start"
        >
          {creating ? 'Creando cuenta…' : 'Crear cuenta de personal'}
        </button>
      </form>

      <div className="mt-12 border-t border-border pt-8">
        <h4 className="font-serif text-xl font-medium">Empleados registrados</h4>
        {loadError && !employees ? (
          <div className="flex flex-wrap items-center gap-3 py-4">
            <p role="alert" className="text-sm text-red-700">{loadError}</p>
            <button
              type="button"
              onClick={load}
              className="rounded-full border border-border bg-white px-4 py-1.5 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300"
            >
              Reintentar
            </button>
          </div>
        ) : !employees ? (
          <p className="py-4 text-sm text-gray-500">Cargando equipo…</p>
        ) : employees.length === 0 ? (
          <p className="py-4 text-sm text-gray-500">No hay empleados registrados en este restaurante.</p>
        ) : (
          <div className="mt-2 divide-y divide-border">
          {employees.map((employee) => (
            <div
              key={employee.id}
              className={`flex items-center justify-between gap-4 py-4 text-sm ${employee.activo ? '' : 'opacity-60'}`}
            >
              <span className="min-w-0">
                <span className="block truncate font-medium text-brand-primary">{employee.nombre}</span>
                <span className="mt-0.5 block truncate text-gray-500">
                  {employee.email} · {employee.rol === 'MESERO' ? 'Mesero' : 'Recepcionista'}
                  {!employee.activo && ' · Inactivo'}
                </span>
              </span>
              <button
                type="button"
                onClick={() => toggleActive(employee.id, employee.activo)}
                disabled={updatingId !== null}
                className="shrink-0 rounded-full border border-border bg-white px-4 py-1.5 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {updatingId === employee.id ? 'Guardando…' : employee.activo ? 'Desactivar' : 'Activar'}
              </button>
            </div>
          ))}
          </div>
        )}
      </div>
    </section>
  );
}

const timeToMinutes = (value: string) => {
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
};

/** La API exige cierre posterior a la apertura el mismo día (no admite pasar de medianoche). */
const isValidRange = (hours?: Pick<RestaurantHours, 'open' | 'close'>) =>
  Boolean(hours?.open && hours?.close) && timeToMinutes(hours!.close) > timeToMinutes(hours!.open);

const DEFAULT_DAY_HOURS = { open: '12:00', close: '22:00' };

function ScheduleEditor({
  restaurantId,
  schedule,
  token,
  onScheduleChange,
}: {
  restaurantId: string;
  schedule: RestaurantSchedule;
  token: string;
  onScheduleChange: (day: Weekday, changes: Partial<RestaurantHours>) => void;
}) {
  const dispatch = useAppDispatch();
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const updateDay = (day: Weekday, changes: Partial<RestaurantHours>) => {
    let next = changes;
    // Un día cerrado llega de la API como 00:00–00:00 y la API rechaza ese rango.
    // Al abrirlo se proponen las horas de otro día abierto (o 12:00–22:00).
    if (changes.enabled && !isValidRange(schedule[day])) {
      const template =
        weekdays.map((item) => schedule[item.value]).find((hours) => hours?.enabled && isValidRange(hours)) ??
        DEFAULT_DAY_HOURS;
      next = { ...changes, open: template.open, close: template.close };
    }
    setSuccess('');
    dispatch(updateRestaurantDay({ restaurantId, day, changes: next }));
    onScheduleChange(day, next);
  };

  const saveToApi = async () => {
    setError('');
    setSuccess('');
    if (!token) return;

    const invalidDays = weekdays.filter((day) => schedule[day.value]?.enabled && !isValidRange(schedule[day.value]));
    if (invalidDays.length > 0) {
      setError(
        `Revisa el horario de ${invalidDays.map((day) => day.label).join(', ')}: la hora de cierre debe ser posterior a la de apertura. Aún no se admiten horarios que terminan después de medianoche.`,
      );
      return;
    }

    const horariosToSend: ApiHours[] = weekdays
      .filter((day) => schedule[day.value]?.enabled)
      .map((day) => ({
        diaSemana: day.dayIndex,
        apertura: schedule[day.value].open,
        cierre: schedule[day.value].close,
      }));

    setSaving(true);
    try {
      await replaceHoursApi(token, restaurantId, horariosToSend);
      setSuccess('Horario guardado.');
    } catch (err) {
      setError(describeApiError(err, 'No se pudo guardar el horario.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="max-w-3xl pt-2">
      <div className="flex items-start justify-between gap-4">
        <h3 className="font-serif text-2xl font-medium">Horario de servicio</h3>
        {token && (
          <button
            type="button"
            onClick={saveToApi}
            disabled={saving}
            className="h-11 shrink-0 rounded-full bg-brand-primary px-6 text-sm font-medium text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-40"
          >
            {saving ? 'Guardando…' : 'Guardar horario'}
          </button>
        )}
      </div>
      <p className="mb-8 mt-1 text-sm text-gray-500">
        Define los días y rangos en los que el restaurante admite reservaciones.
      </p>

      <Notices error={error} success={success} onDismiss={() => { setError(''); setSuccess(''); }} />

      <div className="divide-y divide-border">
        {weekdays.map((day) => {
          const hours = schedule[day.value];
          const invalid = hours.enabled && !isValidRange(hours);
          return (
            <div
              key={day.value}
              className="grid items-center gap-3 py-3.5 sm:grid-cols-[160px_auto_1fr_1fr]"
            >
              <label className="flex items-center gap-3 text-sm font-medium text-brand-primary">
                <input
                  type="checkbox"
                  checked={hours.enabled}
                  onChange={(event) => updateDay(day.value, { enabled: event.target.checked })}
                  className="h-4 w-4 accent-brand-primary rounded"
                />
                {day.label}
              </label>
              <span className="hidden text-sm text-gray-500 sm:inline">de</span>
              <input
                aria-label={`Apertura ${day.label}`}
                type="time"
                value={hours.open}
                disabled={!hours.enabled}
                aria-invalid={invalid}
                onChange={(event) => updateDay(day.value, { open: event.target.value })}
                className="h-10 rounded-full border border-border bg-white px-4 text-sm outline-none focus:border-brand-primary disabled:cursor-not-allowed disabled:opacity-40"
              />
              <input
                aria-label={`Cierre ${day.label}`}
                type="time"
                value={hours.close}
                disabled={!hours.enabled}
                aria-invalid={invalid}
                onChange={(event) => updateDay(day.value, { close: event.target.value })}
                className={`h-10 rounded-full border bg-white px-4 text-sm outline-none focus:border-brand-primary disabled:cursor-not-allowed disabled:opacity-40 ${
                  invalid ? 'border-red-400' : 'border-border'
                }`}
              />
              {invalid && (
                <p className="text-sm text-red-700 sm:col-span-4">
                  El cierre debe ser posterior a la apertura.
                </p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

const PAID_CODES = ['AUTO_FIXED', 'PER_PERSON', 'TABLE_FIXED', 'TABLE_PER_PERSON'];
const PAID_UNITS: Record<string, string> = {
  AUTO_FIXED: 'por reserva',
  PER_PERSON: 'por persona',
  TABLE_FIXED: 'por reserva',
  TABLE_PER_PERSON: 'por persona',
};
const MAX_PRICE = 100000;

type MethodsConfig = { active: string[]; prices: Record<string, string> };

const sameConfig = (first: MethodsConfig, second: MethodsConfig) =>
  [...first.active].sort().join() === [...second.active].sort().join() &&
  PAID_CODES.every((code) => !first.active.includes(code) || first.prices[code] === second.prices[code]);

/**
 * Tipos de reserva como borrador con «Guardar cambios». Antes cada interruptor
 * guardaba al instante y se quedaba encendido aunque la API lo rechazara, y una
 * modalidad de pago se activaba con una tarifa por defecto que el admin no elegía.
 */
function ReservationMethodsEditor({
  restaurantId,
  token,
}: {
  restaurantId: string;
  token: string;
}) {
  const [data, setData] = useState<{ restaurantId: string; saved: MethodsConfig; draft: MethodsConfig } | null>(null);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);
  const latestLoad = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++latestLoad.current;
    try {
      if (!token) throw new Error('Inicia sesión de nuevo para configurar los tipos de reserva.');
      const { modalidades } = await getRestaurantReservationMethods(token, restaurantId);
      if (requestId !== latestLoad.current) return;
      const config: MethodsConfig = {
        active: modalidades.filter((method) => method.activa).map((method) => method.codigo),
        prices: Object.fromEntries(
          PAID_CODES.map((code) => {
            const amount = modalidades.find((method) => method.codigo === code)?.importe;
            return [code, typeof amount === 'number' ? String(amount) : ''];
          }),
        ),
      };
      setLoadError('');
      setData({ restaurantId, saved: config, draft: config });
    } catch (err) {
      if (requestId !== latestLoad.current) return;
      setLoadError(
        err instanceof ApiError
          ? describeApiError(err, 'No se pudieron cargar los tipos de reserva.')
          : err instanceof Error
            ? err.message
            : 'No se pudieron cargar los tipos de reserva.',
      );
    }
  }, [restaurantId, token]);

  useEffect(() => {
    load();
  }, [load]);

  // Datos de otro restaurante (el editor no se vuelve a montar al cambiar) cuentan como no cargados.
  const ready = data?.restaurantId === restaurantId ? data : null;
  const dirty = ready ? !sameConfig(ready.draft, ready.saved) : false;

  const updateDraft = (update: (draft: MethodsConfig) => MethodsConfig) => {
    setSuccess('');
    setData((current) => (current ? { ...current, draft: update(current.draft) } : current));
  };

  const toggle = (code: string) =>
    updateDraft((draft) => ({
      ...draft,
      active: draft.active.includes(code) ? draft.active.filter((item) => item !== code) : [...draft.active, code],
    }));

  const setPrice = (code: string, value: string) =>
    updateDraft((draft) => ({ ...draft, prices: { ...draft.prices, [code]: value } }));

  const save = async () => {
    if (!ready) return;
    setError('');
    setSuccess('');
    const { draft } = ready;
    if (draft.active.length === 0) {
      setError('Debes mantener al menos una modalidad activa.');
      return;
    }
    const missingPrice = reservationMethodsList.find((method) => {
      if (!PAID_CODES.includes(method.backendCode) || !draft.active.includes(method.backendCode)) return false;
      const raw = draft.prices[method.backendCode] ?? '';
      const amount = Number(raw);
      return !raw.trim() || !Number.isFinite(amount) || amount <= 0 || amount > MAX_PRICE;
    });
    if (missingPrice) {
      setError(`Indica una tarifa mayor a $0 y de hasta $${MAX_PRICE.toLocaleString('es-MX')} para «${missingPrice.label}».`);
      return;
    }

    setSaving(true);
    try {
      await updateMethodsApi(
        token,
        restaurantId,
        reservationMethodsList.map((method) => {
          const active = draft.active.includes(method.backendCode);
          const paid = PAID_CODES.includes(method.backendCode);
          return {
            codigo: method.backendCode,
            activa: active,
            // Solo se envía la tarifa de las modalidades de pago activas; las demás conservan la guardada.
            ...(paid && active ? { importe: Number(draft.prices[method.backendCode]) } : {}),
          };
        }),
      );
      // Lo enviado ya es lo guardado; la recarga solo confirma (si falla, no deja el borrador como pendiente).
      setData((current) => (current ? { ...current, saved: draft } : current));
      setSuccess('Tipos de reserva guardados.');
      void load();
    } catch (err) {
      setError(describeApiError(err, 'No se pudieron guardar los tipos de reserva.'));
    } finally {
      setSaving(false);
    }
  };

  const discard = () => {
    setError('');
    setSuccess('');
    setData((current) => (current ? { ...current, draft: current.saved } : current));
  };

  const renderMethod = (method: (typeof reservationMethodsList)[number], draft: MethodsConfig) => {
    const isChecked = draft.active.includes(method.backendCode);
    const unit = PAID_UNITS[method.backendCode];
    const labelId = `method-${method.value}`;
    return (
      <li key={method.value} className="px-5 py-5">
        <div className="flex items-center justify-between gap-6">
          <div className="min-w-0">
            <p id={labelId} className="text-base font-medium text-brand-primary">{method.label}</p>
            <p className="mt-1 text-sm leading-relaxed text-gray-500">{method.description}</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={isChecked}
            aria-labelledby={labelId}
            disabled={saving}
            onClick={() => toggle(method.backendCode)}
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${isChecked ? 'bg-brand-primary' : 'bg-gray-300'}`}
          >
            <span
              aria-hidden="true"
              className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-[#fff] shadow transition-transform ${isChecked ? 'translate-x-5' : ''}`}
            />
          </button>
        </div>
        {isChecked && unit && (
          <label className="mt-4 flex items-center gap-3 text-sm text-gray-500">
            Tarifa
            <span className="flex h-11 w-44 items-center rounded-full border border-border bg-white px-5 focus-within:border-brand-primary">
              <span className="mr-2 text-gray-500">$</span>
              <input
                type="number"
                min={0}
                max={MAX_PRICE}
                step="0.01"
                placeholder="0.00"
                aria-label={`Tarifa de ${method.label}`}
                value={draft.prices[method.backendCode] ?? ''}
                onChange={(event) => setPrice(method.backendCode, event.target.value)}
                className="min-w-0 flex-1 bg-transparent text-sm text-brand-primary outline-none"
              />
              <span className="ml-2 text-xs text-gray-500">MXN</span>
            </span>
            {unit}
          </label>
        )}
      </li>
    );
  };

  const freeMethods = reservationMethodsList.filter((method) => !PAID_CODES.includes(method.backendCode));
  const paidMethods = reservationMethodsList.filter((method) => PAID_CODES.includes(method.backendCode));

  return (
    <section className="max-w-6xl pt-2">
      <h3 className="font-serif text-2xl font-medium">Tipos de reserva</h3>
      <p className="mb-10 mt-1 text-sm text-gray-500">
        Activa las modalidades que tus comensales podrán elegir al reservar. Los cambios se aplican al pulsar
        «Guardar cambios».
      </p>

      <Notices error={error} success={success} onDismiss={() => { setError(''); setSuccess(''); }} />

      {!ready ? (
        loadError ? (
          <div className="space-y-4">
            <p role="alert" className="text-sm text-red-700">{loadError}</p>
            <button
              type="button"
              onClick={load}
              className="h-11 rounded-full border border-border bg-white px-6 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300"
            >
              Reintentar
            </button>
          </div>
        ) : (
          <p className="text-sm text-gray-500">Cargando tipos de reserva…</p>
        )
      ) : (
        <>
          <div className="grid items-start gap-10 lg:grid-cols-2">
            <div>
              <h4 className="font-serif text-xl font-medium">Con pago</h4>
              <p className="mb-4 mt-1 text-sm text-gray-500">
                Se cobra una tarifa al confirmar la reserva. Indica la tarifa al activarla.
              </p>
              <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
                {paidMethods.map((method) => renderMethod(method, ready.draft))}
              </ul>
            </div>
            <div>
              <h4 className="font-serif text-xl font-medium">Sin costo</h4>
              <p className="mb-4 mt-1 text-sm text-gray-500">El comensal reserva sin pagar.</p>
              <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
                {freeMethods.map((method) => renderMethod(method, ready.draft))}
              </ul>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-end gap-3 border-t border-border pt-6">
            {dirty && <p className="mr-auto text-sm text-amber-700">Tienes cambios sin guardar.</p>}
            <button
              type="button"
              onClick={discard}
              disabled={!dirty || saving}
              className="h-11 rounded-full border border-border bg-white px-6 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Descartar
            </button>
            <button
              type="button"
              onClick={save}
              disabled={!dirty || saving}
              className="h-11 rounded-full bg-brand-primary px-6 text-sm font-medium text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-40"
            >
              {saving ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

/** Distancia mínima (px) para considerar que el puntero arrastra y no solo hace clic. */
const DRAG_THRESHOLD_PX = 4;

type TableSnapshot = Pick<TableInfo, 'position' | 'areaId' | 'area'>;
type AreaSnapshot = Partial<Pick<RestaurantArea, 'position' | 'size'>>;

function Canvas({
  restaurantId,
  token,
  floor,
  onRemoveTable,
  onFloorChange,
  onError,
}: {
  restaurantId: string;
  token: string;
  floor: FloorLayout;
  onRemoveTable: (tableId: string) => void;
  onFloorChange: (floorId: string, update: (floor: FloorLayout) => FloorLayout) => void;
  /** Se llama cuando la API rechaza un movimiento; el plano ya se revirtió. */
  onError: (message: string) => void;
}) {
  const dispatch = useAppDispatch();
  const ref = useRef<HTMLDivElement>(null);
  // Guardados en curso por mesa/área: el último valor confirmado por la API y el
  // número del arrastre más reciente. Si un guardado falla, se vuelve al último valor
  // confirmado, salvo que haya un arrastre posterior (su resultado es el que manda).
  const pending = useRef(new Map<string, { sequence: number; confirmed: unknown }>());

  const point = (event: PointerEvent) => {
    const box = ref.current!.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(100, ((event.clientX - box.left) / box.width) * 100)),
      y: Math.max(0, Math.min(100, ((event.clientY - box.top) / box.height) * 100)),
    };
  };

  const applyTable = (tableId: string, changes: TableSnapshot) => {
    dispatch(moveTable({ restaurantId, floorId: floor.id, tableId, ...changes }));
    onFloorChange(floor.id, (currentFloor) => ({
      ...currentFloor,
      tables: currentFloor.tables.map((item) => (item.id === tableId ? { ...item, ...changes } : item)),
    }));
  };

  const applyArea = (areaId: string, changes: AreaSnapshot) => {
    dispatch(updateArea({ restaurantId, floorId: floor.id, areaId, changes }));
    onFloorChange(floor.id, (currentFloor) => ({
      ...currentFloor,
      areas: currentFloor.areas?.map((item) => (item.id === areaId ? { ...item, ...changes } : item)),
    }));
  };

  /**
   * Guarda en la API lo que ya se ve en pantalla. Antes el resultado se ignoraba
   * (`void`): si la API lo rechazaba (p. ej. 409 al cambiar de área una mesa con
   * reservas futuras), el plano mostraba algo que no estaba guardado.
   */
  async function persist<T>(
    key: string,
    origin: T,
    applied: T,
    request: () => Promise<unknown>,
    revert: (to: T) => void,
    failureMessage: string,
  ) {
    if (!token) return;
    const previous = pending.current.get(key);
    const sequence = (previous?.sequence ?? 0) + 1;
    pending.current.set(key, { sequence, confirmed: previous ? previous.confirmed : origin });
    try {
      await request();
      const current = pending.current.get(key);
      if (!current) return;
      if (current.sequence === sequence) pending.current.delete(key);
      else current.confirmed = applied;
    } catch (err) {
      const current = pending.current.get(key);
      if (!current || current.sequence !== sequence) return;
      pending.current.delete(key);
      revert(current.confirmed as T);
      onError(err instanceof ApiError ? err.message : failureMessage);
    }
  }

  const areaAt = (position: TableInfo['position']) =>
    floor.areas?.find((area) =>
      position.x >= area.position.x
      && position.x <= area.position.x + area.size.width
      && position.y >= area.position.y
      && position.y <= area.position.y + area.size.height,
    );

  const moveTableFrom = (table: TableInfo, event: React.PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    const origin: TableSnapshot = { position: table.position, areaId: table.areaId, area: table.area };
    let latestPosition = table.position;
    trackDrag(event, {
      move: (pointer) => {
        const position = point(pointer);
        latestPosition = {
          x: Math.max(4, Math.min(96, position.x)),
          y: Math.max(5, Math.min(95, position.y)),
        };
        applyTable(table.id, { position: latestPosition });
      },
      drop: () => {
        const destination = areaAt(latestPosition);
        const newArea = destination && destination.id !== table.areaId ? destination : undefined;
        const applied: TableSnapshot = {
          position: latestPosition,
          areaId: newArea?.id ?? table.areaId,
          area: newArea?.name ?? table.area,
        };
        if (newArea) applyTable(table.id, applied);
        void persist(
          `table:${table.id}`,
          origin,
          applied,
          () => updateTableApi(token, table.id, {
            posX: latestPosition.x,
            posY: latestPosition.y,
            ...(newArea ? { areaId: newArea.id } : {}),
          }),
          (to) => applyTable(table.id, to),
          `No se pudo guardar la posición de la mesa ${table.label}.`,
        );
      },
      cancel: () => applyTable(table.id, origin),
    });
  };

  const moveAreaFrom = (area: RestaurantArea, event: React.PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).dataset.resize) return;
    event.preventDefault();
    const start = point(event.nativeEvent);
    const origin = area.position;
    let latestPosition = origin;
    trackDrag(event, {
      move: (pointer) => {
        const now = point(pointer);
        latestPosition = {
          x: Math.max(0, Math.min(100 - area.size.width, origin.x + now.x - start.x)),
          y: Math.max(0, Math.min(100 - area.size.height, origin.y + now.y - start.y)),
        };
        applyArea(area.id, { position: latestPosition });
      },
      drop: () =>
        void persist(
          `area-position:${area.id}`,
          origin,
          latestPosition,
          () => updateAreaApi(token, area.id, { posX: latestPosition.x, posY: latestPosition.y }),
          (to) => applyArea(area.id, { position: to }),
          `No se pudo guardar la posición del área ${area.name}.`,
        ),
      cancel: () => applyArea(area.id, { position: origin }),
    });
  };

  const resizeAreaFrom = (area: RestaurantArea, event: React.PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const start = point(event.nativeEvent);
    const origin = area.size;
    let latestSize = origin;
    trackDrag(event, {
      move: (pointer) => {
        const now = point(pointer);
        latestSize = {
          width: Math.max(10, Math.min(100 - area.position.x, origin.width + now.x - start.x)),
          height: Math.max(10, Math.min(100 - area.position.y, origin.height + now.y - start.y)),
        };
        applyArea(area.id, { size: latestSize });
      },
      drop: () =>
        void persist(
          `area-size:${area.id}`,
          origin,
          latestSize,
          () => updateAreaApi(token, area.id, { ancho: latestSize.width, alto: latestSize.height }),
          (to) => applyArea(area.id, { size: to }),
          `No se pudo guardar el tamaño del área ${area.name}.`,
        ),
      cancel: () => applyArea(area.id, { size: origin }),
    });
  };

  /**
   * Sigue el puntero hasta soltarlo. El arrastre empieza solo al superar
   * DRAG_THRESHOLD_PX: un clic sin mover no cambia nada ni llama a la API (antes
   * enviaba un PATCH y podía pasar la mesa a otra área). Si el navegador cancela el
   * gesto, se deshace lo movido.
   */
  const trackDrag = (
    start: { clientX: number; clientY: number },
    handlers: { move: (event: PointerEvent) => void; drop: () => void; cancel: () => void },
  ) => {
    let dragging = false;
    const move = (event: PointerEvent) => {
      if (!dragging && Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) < DRAG_THRESHOLD_PX) return;
      dragging = true;
      handlers.move(event);
    };
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
    };
    const up = () => {
      stop();
      if (dragging) handlers.drop();
    };
    const cancel = () => {
      stop();
      if (dragging) handlers.cancel();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
  };

  return (
    <section className="min-w-0">
      <div
        ref={ref}
        className="relative h-[560px] overflow-hidden rounded-2xl border border-border bg-stone-50"
        data-plan="canvas"
        style={{
          backgroundImage: 'radial-gradient(#d6d3d1 1px, transparent 1px)',
          backgroundSize: '22px 22px',
        }}
      >
        {floor.areas?.map((area) => (
          <div
            key={area.id}
            onPointerDown={(event) => moveAreaFrom(area, event)}
            className="absolute cursor-move select-none rounded-xl border border-dashed border-stone-300 p-3 text-xs font-medium text-stone-500"
            data-plan="area"
            style={{
              left: `${area.position.x}%`,
              top: `${area.position.y}%`,
              width: `${area.size.width}%`,
              height: `${area.size.height}%`,
              backgroundColor: area.color,
            }}
          >
            <span>{area.name}</span>
            <button
              data-resize="true"
              onPointerDown={(event) => resizeAreaFrom(area, event)}
              className="absolute bottom-0 right-0 h-4 w-4 cursor-nwse-resize rounded-tl bg-stone-400/60"
              aria-label={`Cambiar tamaño de ${area.name}`}
            />
          </div>
        ))}

        {floor.tables.map((table) => (
          <div
            key={table.id}
            className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${table.position.x}%`, top: `${table.position.y}%` }}
          >
            <button
              onPointerDown={(event) => moveTableFrom(table, event)}
              className={`flex touch-none flex-col items-center justify-center border-2 border-brand-primary bg-white text-xs font-semibold text-brand-primary shadow-md hover:shadow-lg ${tableStyles[table.shape]}`}
            >
              <span>{table.label}</span>
              <span className="text-[10px] font-normal text-gray-500">{table.capacity} pers.</span>
            </button>
            <button
              onClick={() => onRemoveTable(table.id)}
              className="absolute -right-2 -top-2 z-20 rounded-full border border-border bg-white p-0.5 text-gray-500 shadow-sm transition-colors hover:text-red-700"
              aria-label={`Eliminar mesa ${table.label}`}
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const IMAGE_MAX_BYTES = 5 * 1024 * 1024;

function ImageEditor({
  restaurant,
  token,
  onReload,
}: {
  restaurant: ManagedRestaurant;
  token: string;
  onReload: () => void | Promise<void>;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setSuccess('');
    if (!IMAGE_TYPES.includes(file.type)) {
      setError('Usa una imagen JPG, PNG o WebP.');
      return;
    }
    if (file.size > IMAGE_MAX_BYTES) {
      setError('La imagen pesa más de 5 MB. Elige una más ligera.');
      return;
    }
    setBusy(true);
    try {
      await uploadRestaurantImage(restaurant.id, file, token);
      await onReload();
      setSuccess('Imagen actualizada.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo subir la imagen.');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const remove = async () => {
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      await deleteRestaurantImage(restaurant.id, token);
      await onReload();
      setSuccess('Imagen eliminada.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo eliminar la imagen.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="max-w-5xl pt-2">
      <h3 className="font-serif text-2xl font-medium">Imagen del restaurante</h3>
      <p className="mb-10 mt-1 text-sm text-gray-500">
        Es la foto que verán los comensales en el catálogo y en el carrusel.
      </p>

      <Notices error={error} success={success} onDismiss={() => { setError(''); setSuccess(''); }} />

      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="relative aspect-[4/3] overflow-hidden rounded-[2rem] bg-brand-primary shadow-md">
          {restaurant.image ? (
            <img src={restaurant.image} alt={`Imagen de ${restaurant.name}`} className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <div
              className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(255,255,255,0.22),_transparent_42%),linear-gradient(135deg,_#30251f,_#6c4e3a)]"
              aria-hidden="true"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-80" />
          <div className="absolute inset-x-0 bottom-0 p-8 text-white">
            <span className="mb-3 inline-block rounded-full border border-white/20 bg-white/20 px-3 py-1 text-xs font-medium uppercase tracking-wider backdrop-blur-sm">
              {restaurant.type}
            </span>
            <p className="font-serif text-3xl font-medium leading-tight">{restaurant.name}</p>
            <p className="mt-2 text-sm text-white/80">{restaurant.location}</p>
          </div>
          {!restaurant.image && (
            <p className="absolute inset-x-0 top-1/3 text-center text-sm text-white/70">Aún no hay imagen</p>
          )}
        </div>

        <div className="space-y-6">
          <div>
            <h4 className="font-serif text-xl font-medium">Cómo se verá</h4>
            <p className="mt-1 text-sm leading-relaxed text-gray-500">
              Así aparece tu tarjeta en el catálogo. El texto va sobre la foto, así que conviene una imagen
              horizontal y no muy clara.
            </p>
          </div>
          <input
            ref={inputRef}
            type="file"
            accept={IMAGE_TYPES.join(',')}
            className="sr-only"
            aria-label="Elegir imagen"
            onChange={(event) => upload(event.target.files?.[0])}
          />
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy || !token}
              onClick={() => inputRef.current?.click()}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-brand-primary px-6 text-sm font-medium text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ImagePlus className="h-4 w-4" />
              {busy ? 'Procesando…' : restaurant.image ? 'Cambiar imagen' : 'Subir imagen'}
            </button>
            {restaurant.image && (
              <button
                type="button"
                disabled={busy || !token}
                onClick={remove}
                className="h-11 rounded-full border border-border bg-white px-6 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Quitar
              </button>
            )}
          </div>
          <p className="text-sm text-gray-500">JPG, PNG o WebP, máximo 5 MB. Recomendado: 1200 px de ancho o más.</p>
          {!token && <p className="text-sm text-gray-500">Inicia sesión de nuevo para subir una imagen.</p>}
        </div>
      </div>
    </section>
  );
}

function Empty({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="flex min-h-[430px] flex-col items-center justify-center rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center">
      <div className="rounded-2xl bg-brand-secondary p-5">
        <Building2 className="h-10 w-10 text-brand-primary" />
      </div>
      <h2 className="mt-5 font-serif text-3xl">Tu operación empieza aquí</h2>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-gray-500">
        Crea un restaurante para organizar sus pisos, configurar empleados y gestionar reservaciones.
      </p>
      <button
        onClick={onCreate}
        className="mt-6 inline-flex items-center gap-2 rounded-xl bg-brand-primary px-5 py-3 text-sm font-medium text-white shadow-sm hover:bg-black transition-colors"
      >
        <Plus className="h-4 w-4" /> Crear restaurante
      </button>
    </div>
  );
}
