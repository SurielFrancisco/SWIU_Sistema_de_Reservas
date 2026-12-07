import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Check, UtensilsCrossed, Users, X } from 'lucide-react';
import { useAppSelector } from '@/app/hooks';
import BrandLogo from '@/components/BrandLogo';
import UserMenu from '@/features/auth/components/UserMenu';
import type { FloorLayout, TableInfo, TableStatus } from '@/features/restaurants/types';
import { PLAN_ASPECT_RATIO, tableSize } from '@/features/restaurants/floorGeometry';

export const statusLabel: Record<TableStatus, string> = {
  available: 'Disponible',
  reserved: 'Reservada',
  occupied: 'Ocupada',
  'out-of-service': 'Fuera de servicio',
};

export const statuses: TableStatus[] = ['available', 'reserved', 'occupied', 'out-of-service'];

/** Punto de color: el color solo comunica estado, nunca decora botones. */
export const statusDot: Record<TableStatus, string> = {
  available: 'border border-gray-400 bg-white',
  reserved: 'bg-blue-600',
  occupied: 'bg-stone-400',
  'out-of-service': 'bg-red-600',
};

const tableStatusClass: Record<TableStatus, string> = {
  available: 'border-border bg-white text-brand-primary hover:border-brand-primary/50 hover:shadow-md',
  reserved: 'border-blue-200 bg-blue-50 text-blue-800',
  occupied: 'border-stone-200 bg-stone-100 text-stone-500',
  'out-of-service': 'border-red-200 bg-red-50 text-red-700',
};

export function StatusDot({ status, className = '' }: { status: TableStatus; className?: string }) {
  return <span aria-hidden="true" className={`inline-block h-2 w-2 shrink-0 rounded-full ${statusDot[status]} ${className}`} />;
}

/** Encabezado de las consolas de personal: logo, restaurante y menú de usuario. */
export function OperationsHeader({
  role,
  restaurantName,
  children,
}: {
  role: string;
  restaurantName?: string;
  children?: ReactNode;
}) {
  const isStaff = useAppSelector((state) => state.auth.role !== 'admin');
  return (
    <header className="border-b border-border bg-white px-5 py-4 md:px-8">
      <div className="mx-auto flex max-w-[1536px] flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-0 items-center gap-4">
          <BrandLogo to="/admin" static={isStaff} />
          {restaurantName && (
            <>
              <span className="hidden h-8 w-px bg-border sm:block" aria-hidden="true" />
              <div className="hidden min-w-0 sm:block">
                <p className="text-xs text-gray-500">{role}</p>
                <p className="truncate font-serif text-lg leading-tight">{restaurantName}</p>
              </div>
            </>
          )}
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden sm:block">{children}</div>
          <UserMenu />
        </div>
        {/* En teléfono el nombre y las acciones pasan a una fila propia */}
        {restaurantName && (
          <div className="w-full sm:hidden">
            <p className="text-xs text-gray-500">{role}</p>
            <p className="truncate font-serif text-lg leading-tight">{restaurantName}</p>
          </div>
        )}
        {children && <div className="w-full sm:hidden [&>*]:w-full">{children}</div>}
      </div>
    </header>
  );
}

/** Pantalla cuando el restaurante no existe o no se pudo cargar. */
export function UnavailableState({
  message,
  detail,
  to,
  label,
  onRetry,
}: {
  message: string;
  /** Motivo concreto (p. ej. el error de la API). */
  detail?: string;
  to?: string;
  label?: string;
  onRetry?: () => void;
}) {
  const isStaff = useAppSelector((state) => state.auth.role !== 'admin');
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-brand-secondary p-6 text-center">
      <BrandLogo static={isStaff} className="absolute left-6 top-6 md:left-8 md:top-8" />
      <UtensilsCrossed className="h-10 w-10 text-gray-300" aria-hidden="true" />
      <h1 className="mt-4 font-serif text-2xl font-medium text-brand-primary">{message}</h1>
      {detail && <p role="alert" className="mt-2 max-w-md text-sm text-gray-500">{detail}</p>}
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-brand-primary px-6 text-sm font-medium text-white transition-colors hover:bg-black"
          >
            Reintentar
          </button>
        )}
        {to && label && (
          <Link
            to={to}
            className={
              onRetry
                ? 'inline-flex h-11 items-center gap-2 rounded-full border border-border bg-white px-6 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300'
                : 'inline-flex h-11 items-center gap-2 rounded-full bg-brand-primary px-6 text-sm font-medium text-white transition-colors hover:bg-black'
            }
          >
            <ArrowLeft className="h-4 w-4" /> {label}
          </Link>
        )}
      </div>
    </main>
  );
}

/**
 * Aviso fijo cuando la última carga falló pero hay datos anteriores en pantalla (p. ej. el
 * plano guardado al iniciar sesión). Antes solo salía un aviso temporal y la consola
 * parecía al día: recepción mostraba «No hay reservas para hoy» con el backend caído.
 */
export function StaleDataNotice({ detail, onRetry }: { detail: string; onRetry: () => void }) {
  return (
    <p role="alert" className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-red-700">
      <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>La información puede no estar actualizada. {detail}</span>
      <button
        type="button"
        onClick={onRetry}
        className="font-medium underline underline-offset-2 transition-colors hover:text-red-900"
      >
        Reintentar
      </button>
    </p>
  );
}

/** Pantalla mientras se carga el restaurante de una consola operativa. */
export function LoadingState({ message }: { message: string }) {
  const isStaff = useAppSelector((state) => state.auth.role !== 'admin');
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-brand-secondary p-6 text-center">
      <BrandLogo static={isStaff} className="absolute left-6 top-6 md:left-8 md:top-8" />
      <p role="status" className="text-sm text-gray-500">{message}</p>
    </main>
  );
}

export function PageTitle({
  eyebrow,
  title,
  description,
  className = 'mb-8',
}: {
  eyebrow: string;
  title: string;
  description: string;
  className?: string;
}) {
  return (
    <div className={className}>
      <p className="text-sm text-gray-500">{eyebrow}</p>
      <h1 className="mt-1 font-serif text-3xl font-medium tracking-tight md:text-4xl">{title}</h1>
      <p className="mt-2 max-w-2xl text-sm text-gray-500 md:text-base">{description}</p>
    </div>
  );
}

/** Cifras clave en una sola franja, sin tarjetas. */
export function StatsRow({
  items,
  compact = false,
}: {
  items: Array<{ label: string; value: number; dot?: TableStatus }>;
  /** Sin bordes ni margen: para colocarla junto al título. */
  compact?: boolean;
}) {
  return (
    <dl className={`grid grid-cols-2 gap-x-6 gap-y-5 sm:flex sm:flex-wrap sm:gap-x-10 ${compact ? '' : 'mb-10 border-y border-border py-6'}`}>
      {items.map((item) => (
        <div key={item.label}>
          <dd className="font-serif text-4xl font-medium leading-none">{item.value}</dd>
          <dt className="mt-2 flex items-center gap-2 text-sm text-gray-500">
            {item.dot && <StatusDot status={item.dot} />}
            {item.label}
          </dt>
        </div>
      ))}
    </dl>
  );
}

export function FloorTabs({
  floors,
  activeId,
  onSelect,
}: {
  floors: FloorLayout[];
  activeId: string;
  onSelect: (id: string) => void;
}) {
  if (floors.length <= 1) return null;
  return (
    <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Pisos">
      {floors.map((item) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(item.id)}
            className={`h-10 rounded-full border px-5 text-sm font-medium transition-colors ${
              active
                ? 'border-brand-primary bg-brand-primary text-white'
                : 'border-border bg-white text-gray-600 hover:border-gray-300 hover:text-brand-primary'
            }`}
          >
            {item.name}
            <span className="ml-2 text-xs opacity-70">{item.tables.length}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Plano de solo lectura con selección de mesa y leyenda de estados. */
export function FloorPlan({
  floor,
  selectedId,
  onSelect,
}: {
  floor: FloorLayout;
  selectedId?: string | null;
  onSelect: (table: TableInfo) => void;
}) {
  return (
    <div>
      {/* Mismo lienzo 4:3 y tamaño de mesas que el editor y el cliente (floorGeometry):
          antes la altura era fija y el ancho variable, y las mesas podían encimarse. */}
      <div
        className="relative mx-auto w-full max-w-[880px] overflow-hidden rounded-2xl border border-border bg-stone-50"
        data-plan="canvas"
        style={{
          aspectRatio: PLAN_ASPECT_RATIO,
          backgroundImage: 'radial-gradient(#d6d3d1 1px, transparent 1px)',
          backgroundSize: '22px 22px',
        }}
      >
        {floor.areas?.map((area) => (
          <div
            key={area.id}
            className="pointer-events-none absolute rounded-xl border border-dashed border-stone-300 p-2 font-serif text-xs text-stone-500"
            data-plan="area"
            style={{
              left: `${area.position.x}%`,
              top: `${area.position.y}%`,
              width: `${area.size.width}%`,
              height: `${area.size.height}%`,
              backgroundColor: area.color || '#f5f5f4',
            }}
          >
            {area.name}
          </div>
        ))}

        {floor.tables.map((table) => {
          const selected = selectedId === table.id;
          const size = tableSize(table.shape);
          return (
            <button
              key={table.id}
              type="button"
              onClick={() => onSelect(table)}
              aria-pressed={selected}
              aria-label={`Mesa ${table.label}, ${table.capacity} personas, ${statusLabel[table.status]}`}
              className={`absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center border text-xs transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/40 ${
                table.shape === 'round-4' ? 'rounded-full' : 'rounded-xl'
              } ${
                selected
                  ? 'z-20 scale-105 border-brand-primary bg-brand-primary text-white shadow-lg'
                  : `z-10 ${tableStatusClass[table.status]}`
              }`}
              style={{
                left: `${table.position.x}%`,
                top: `${table.position.y}%`,
                width: `${size.width}%`,
                height: `${size.height}%`,
              }}
            >
              <span className="font-serif text-sm font-medium leading-none">{table.label}</span>
              <span className="mt-1 flex items-center gap-0.5 text-[10px] leading-none opacity-75">
                <Users className="h-3 w-3" aria-hidden="true" />
                {table.capacity}
              </span>
            </button>
          );
        })}
      </div>

      <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-gray-500" aria-label="Estados de las mesas">
        {statuses.map((status) => (
          <li key={status} className="flex items-center gap-2">
            <StatusDot status={status} /> {statusLabel[status]}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CloseButton({ onClick, label = 'Cerrar' }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="rounded-full p-2 text-gray-500 transition-colors hover:text-brand-primary"
    >
      <X className="h-5 w-5" />
    </button>
  );
}

/** Contenedor de diálogos con el estilo común (serif, esquinas amplias, cierre con Escape o clic fuera). */
export function Dialog({
  title,
  description,
  onClose,
  children,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/40 p-4"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
      onKeyDown={(event) => event.key === 'Escape' && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="my-auto w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl md:p-8"
      >
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <h2 className="font-serif text-2xl font-medium text-brand-primary">{title}</h2>
            {description && <p className="mt-1 text-sm text-gray-500">{description}</p>}
          </div>
          <CloseButton onClick={onClose} />
        </div>
        {children}
      </div>
    </div>
  );
}

export const fieldClass =
  'h-11 w-full rounded-xl border border-border bg-white px-4 text-sm outline-none transition-colors focus:border-brand-primary';
export const primaryButton =
  'inline-flex h-11 items-center justify-center gap-2 rounded-full bg-brand-primary px-6 text-sm font-medium text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-40';
export const secondaryButton =
  'inline-flex h-11 items-center justify-center gap-2 rounded-full border border-border bg-white px-6 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300 disabled:cursor-not-allowed disabled:opacity-40';

/** Lista de estados para cambiar una mesa: la activa se marca con borde negro y ✓. */
export function TableStatusPicker({
  current,
  options = statuses,
  disabled = false,
  onChange,
}: {
  current: TableStatus;
  options?: TableStatus[];
  disabled?: boolean;
  onChange: (status: TableStatus) => void;
}) {
  return (
    <div className="space-y-2" role="radiogroup" aria-label="Estado de la mesa">
      {options.map((status) => {
        const active = current === status;
        return (
          <button
            key={status}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(status)}
            className={`flex w-full items-center justify-between rounded-2xl border bg-white px-4 py-3 text-left text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
              active ? 'border-brand-primary ring-1 ring-brand-primary' : 'border-border hover:border-gray-300'
            }`}
          >
            <span className="flex items-center gap-3 font-medium">
              <StatusDot status={status} />
              {statusLabel[status]}
            </span>
            {active && <Check className="h-4 w-4" aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}
