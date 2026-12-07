import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useAppSelector } from '@/app/hooks';
import type { ManagedRestaurant, TableInfo, TableStatus } from '@/features/restaurants/types';
import { getPublicRestaurant, getRestaurant, mapManagedRestaurant, updateTableStatus } from '@/lib/api/restaurants';
import { ApiError, describeApiError } from '@/lib/api/client';
import Notices from '@/components/Notices';
import {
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
} from '@/features/operations/components';

/** El mesero no marca "reservada": eso depende de las reservas. */
const waiterOptions: TableStatus[] = ['available', 'occupied', 'out-of-service'];

const backendStatus = {
  available: 'AVAILABLE',
  occupied: 'OCCUPIED',
  'out-of-service': 'OUT_OF_SERVICE',
} as const;

const statusMessage: Record<TableStatus, string> = {
  available: 'Mesa disponible.',
  reserved: 'Mesa reservada.',
  occupied: 'Mesa marcada como ocupada.',
  'out-of-service': 'Mesa fuera de servicio.',
};

export default function WaiterView() {
  const { restaurantId } = useParams();
  const auth = useAppSelector((state) => state.auth);
  const fallbackRestaurant = useAppSelector((state) =>
    state.admin.restaurants.find((item) => item.id === restaurantId),
  );

  const [restaurantData, setRestaurantData] = useState<ManagedRestaurant | null>(null);
  const [floorId, setFloorId] = useState('');
  const [selectedTable, setSelectedTable] = useState<TableInfo | null>(null);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);
  const [askingReason, setAskingReason] = useState(false);
  const [reason, setReason] = useState('');
  // Motivo si el restaurante no se pudo cargar. Sin él y sin restaurante, se está cargando:
  // antes ambos casos mostraban «Restaurante no disponible» y el error se ignoraba.
  const [loadFailure, setLoadFailure] = useState('');

  const loadData = useCallback(async () => {
    if (!restaurantId) return;
    try {
      const { restaurante } = auth.token
        ? await getRestaurant(restaurantId, auth.token)
        : await getPublicRestaurant(restaurantId);
      setRestaurantData(mapManagedRestaurant(restaurante, auth.email));
      setLoadFailure('');
    } catch (err) {
      setLoadFailure(describeApiError(err, 'No se pudo cargar la información del restaurante.'));
    }
  }, [auth.email, auth.token, restaurantId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const restaurant = restaurantData || fallbackRestaurant;

  const floor =
    restaurant?.layout.floors.find((item) => item.id === floorId) ||
    restaurant?.layout.floors[0];

  const currentSelectedTable = floor?.tables.find((t) => t.id === selectedTable?.id) || null;

  const counts = useMemo(
    () => ({
      available: floor?.tables.filter((t) => t.status === 'available').length || 0,
      occupied: floor?.tables.filter((t) => t.status === 'occupied').length || 0,
      reserved: floor?.tables.filter((t) => t.status === 'reserved').length || 0,
      outOfService: floor?.tables.filter((t) => t.status === 'out-of-service').length || 0,
    }),
    [floor],
  );

  const selectTable = (table: TableInfo) => {
    setSelectedTable(table);
    setAskingReason(false);
    setReason('');
  };

  const applyStatus = async (status: TableStatus, motivo?: string) => {
    if (!currentSelectedTable || !auth.token || status === 'reserved') return;
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      await updateTableStatus(auth.token, currentSelectedTable.id, backendStatus[status], motivo);
      setSuccess(`Mesa ${currentSelectedTable.label}: ${statusMessage[status].toLowerCase()}`);
      setAskingReason(false);
      setReason('');
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo actualizar la mesa.');
    } finally {
      setSaving(false);
    }
  };

  const chooseStatus = (status: TableStatus) => {
    if (!currentSelectedTable || status === currentSelectedTable.status) return;
    if (status === 'out-of-service') {
      setAskingReason(true);
      return;
    }
    setAskingReason(false);
    void applyStatus(status);
  };

  // Solo el admin tiene a dónde volver; para el personal, «/» lleva a la portada de clientes.
  const backLink = auth.role === 'admin' ? { to: '/admin', label: 'Volver a administración' } : {};

  if (!restaurant) {
    if (!loadFailure) return <LoadingState message="Cargando vista de mesero…" />;
    return (
      <UnavailableState
        message="No se pudo abrir la vista de mesero"
        detail={loadFailure}
        onRetry={() => {
          setLoadFailure('');
          void loadData();
        }}
        {...backLink}
      />
    );
  }

  if (!floor) {
    return <UnavailableState message="Este restaurante aún no tiene pisos ni mesas configurados" {...backLink} />;
  }

  return (
    <div className="min-h-screen bg-brand-secondary text-brand-primary">
      <OperationsHeader role="Mesero" restaurantName={restaurant.name} />

      <main className="mx-auto max-w-[1600px] p-5 md:p-8 md:pt-10">
        <PageTitle
          eyebrow="Operación de salón"
          title="Mesas del salón"
          description="Marca cuándo una mesa se libera, está ocupada o queda fuera de servicio."
        />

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
          success={success}
          onDismiss={() => {
            setError('');
            setSuccess('');
          }}
        />

        <StatsRow
          items={[
            { label: 'Disponibles', value: counts.available, dot: 'available' },
            { label: 'Reservadas', value: counts.reserved, dot: 'reserved' },
            { label: 'Ocupadas', value: counts.occupied, dot: 'occupied' },
            { label: 'Fuera de servicio', value: counts.outOfService, dot: 'out-of-service' },
          ]}
        />

        <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_320px]">
          <section aria-label="Plano del salón" className="min-w-0">
            <FloorTabs
              floors={restaurant.layout.floors}
              activeId={floor.id}
              onSelect={(id) => {
                setFloorId(id);
                setSelectedTable(null);
                setAskingReason(false);
              }}
            />
            <FloorPlan floor={floor} selectedId={currentSelectedTable?.id} onSelect={selectTable} />
          </section>

          <aside aria-label="Información de mesa" className="xl:pt-1">
            <h2 className="font-serif text-xl font-medium">Información de mesa</h2>

            {currentSelectedTable ? (
              <div className="mt-6">
                <p className="text-sm text-gray-500">Mesa seleccionada</p>
                <p className="mt-1 font-serif text-5xl font-medium leading-none">{currentSelectedTable.label}</p>

                <p className="mt-3 text-sm text-gray-500">
                  {currentSelectedTable.capacity} personas
                  {currentSelectedTable.area ? ` · ${currentSelectedTable.area}` : ''}
                </p>

                <p className="mb-3 mt-8 text-sm font-medium text-gray-600">Estado de la mesa</p>
                {currentSelectedTable.status === 'reserved' && (
                  <p className="mb-3 text-sm text-gray-500">
                    Está reservada. Si los comensales ya llegaron, márcala como ocupada.
                  </p>
                )}
                <TableStatusPicker
                  current={askingReason ? 'out-of-service' : currentSelectedTable.status}
                  options={
                    currentSelectedTable.status === 'reserved'
                      ? ['reserved', ...waiterOptions]
                      : waiterOptions
                  }
                  disabled={saving || !auth.token}
                  onChange={(status) => status !== 'reserved' && chooseStatus(status)}
                />

                {askingReason && (
                  <div className="mt-5">
                    <label className="block">
                      <span className="mb-2 block text-sm font-medium text-gray-600">
                        Motivo para dejarla fuera de servicio
                      </span>
                      <input
                        autoFocus
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                        placeholder="Ej. Mesa dañada, derrame…"
                        className={fieldClass}
                      />
                    </label>
                    <div className="mt-4 flex gap-3">
                      <button
                        type="button"
                        disabled={saving || reason.trim().length < 3}
                        onClick={() => applyStatus('out-of-service', reason.trim())}
                        className={primaryButton}
                      >
                        Confirmar
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => {
                          setAskingReason(false);
                          setReason('');
                        }}
                        className={secondaryButton}
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}

                {!auth.token && (
                  <p className="mt-5 text-sm text-gray-500">Inicia sesión de nuevo para cambiar estados.</p>
                )}
              </div>
            ) : (
              <p className="mt-6 text-sm leading-relaxed text-gray-500">
                Elige una mesa en el plano para ver y cambiar su estado.
              </p>
            )}

            <p className="mt-10 border-t border-border pt-5 text-sm leading-relaxed text-gray-500">
              Aquí marcas si una mesa se libera, está ocupada o queda fuera de servicio. Las reservas y los check-in los gestiona recepción.
            </p>
          </aside>
        </div>
      </main>
    </div>
  );
}
