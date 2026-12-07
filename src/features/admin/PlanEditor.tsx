import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, Lock, Pencil, Undo2, WandSparkles, X } from 'lucide-react';
import type { FloorLayout, RestaurantArea, TableInfo } from '@/features/restaurants/types';
import {
  PLAN_ASPECT_RATIO,
  areaAt,
  areaIssue,
  arrangeFloor,
  clampAreaPosition,
  clampAreaSize,
  clampTableCenter,
  findFloorIssues,
  tableIssue,
  tableSize,
} from '@/features/restaurants/floorGeometry';
import { updateArea as updateAreaApi } from '@/lib/api/structure';
import { updateTable as updateTableApi } from '@/lib/api/tables';
import { describeApiError } from '@/lib/api/client';
import Notices from '@/components/Notices';

/**
 * Plano del administrador.
 *
 * Por defecto está bloqueado: solo se ve. «Editar plano» activa el modo edición, donde
 * mover mesas y áreas o cambiar el tamaño de un área modifica un borrador local. Nada se
 * envía a la API hasta pulsar «Guardar cambios»; «Descartar» vuelve a lo guardado.
 * Las reglas de `floorGeometry` impiden encimar elementos: soltar algo donde no cabe lo
 * regresa a su lugar y explica por qué.
 */

type Draft = { floorId: string; areas: RestaurantArea[]; tables: TableInfo[] };

/** Distancia mínima (px) para considerar que el puntero arrastra y no solo hace clic. */
const DRAG_THRESHOLD_PX = 4;
/** Cuadrícula de arrastre (%): alinea mesas y áreas con facilidad. */
const SNAP = 0.5;
const snap = (value: number) => Math.round(value / SNAP) * SNAP;
const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

const samePoint = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.abs(a.x - b.x) < 0.001 && Math.abs(a.y - b.y) < 0.001;

export default function PlanEditor({
  floor,
  token,
  locked,
  onReload,
  onFloorChange,
  onRemoveTable,
  onEditingChange,
}: {
  floor: FloorLayout;
  token: string;
  /** Otra acción en curso (crear, borrar…): no se puede entrar a editar. */
  locked: boolean;
  onReload: () => void | Promise<void>;
  onFloorChange: (floorId: string, update: (floor: FloorLayout) => FloorLayout) => void;
  onRemoveTable: (tableId: string) => void;
  onEditingChange: (editing: boolean) => void;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Un borrador de otro piso (o restaurante) no cuenta: el plano vuelve a modo lectura.
  const active = draft !== null && draft.floorId === floor.id ? draft : null;
  const editing = active !== null;
  const shown: FloorLayout = useMemo(
    () => (active ? { ...floor, areas: active.areas, tables: active.tables } : floor),
    [active, floor],
  );
  const issues = useMemo(() => findFloorIssues(shown), [shown]);
  const issueCount = issues.areas.size + issues.tables.size;

  const changes = useMemo(() => {
    if (!active) return { areas: [] as RestaurantArea[], tables: [] as TableInfo[] };
    return {
      areas: active.areas.filter((area) => {
        const original = floor.areas?.find((item) => item.id === area.id);
        return (
          original &&
          (!samePoint(original.position, area.position) ||
            !samePoint(
              { x: original.size.width, y: original.size.height },
              { x: area.size.width, y: area.size.height },
            ))
        );
      }),
      tables: active.tables.filter((table) => {
        const original = floor.tables.find((item) => item.id === table.id);
        return original && (!samePoint(original.position, table.position) || original.areaId !== table.areaId);
      }),
    };
  }, [active, floor]);
  const changeCount = changes.areas.length + changes.tables.length;

  useEffect(() => {
    onEditingChange(editing);
  }, [editing, onEditingChange]);
  // Si el plano se desmonta durante la edición, el resto del panel no queda bloqueado.
  useEffect(() => () => onEditingChange(false), [onEditingChange]);

  // Aviso del navegador al cerrar o recargar la pestaña con cambios sin guardar.
  useEffect(() => {
    if (changeCount === 0) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [changeCount]);

  const startEditing = () => {
    setError('');
    setSuccess('');
    setConfirmDiscard(false);
    setDraft({ floorId: floor.id, areas: floor.areas ?? [], tables: floor.tables });
  };

  const discard = () => {
    setDraft(null);
    setConfirmDiscard(false);
    setError('');
  };

  const updateDraft = (update: (current: Draft) => Draft) =>
    setDraft((current) => (current && current.floorId === floor.id ? update(current) : current));

  const arrange = () => {
    if (!editing) return;
    const result = arrangeFloor(shown);
    updateDraft((current) => ({ ...current, areas: result.floor.areas ?? [], tables: result.floor.tables }));
    if (result.unresolved.length > 0) {
      setSuccess('');
      setError(result.unresolved.join(' '));
    } else {
      setError('');
      setSuccess('Plano acomodado sin elementos encimados. Revísalo y pulsa «Guardar cambios».');
    }
  };

  const save = async () => {
    if (!active || issueCount > 0 || changeCount === 0 || saving) return;
    setSaving(true);
    setError('');
    setSuccess('');
    const failures: string[] = [];
    // Primero las áreas (posición y tamaño) y después las mesas (posición y área).
    for (const area of changes.areas) {
      try {
        await updateAreaApi(token, area.id, {
          posX: area.position.x,
          posY: area.position.y,
          ancho: area.size.width,
          alto: area.size.height,
        });
      } catch (err) {
        failures.push(`Área «${area.name}»: ${describeApiError(err, 'no se pudo guardar')}`);
      }
    }
    for (const table of changes.tables) {
      const original = floor.tables.find((item) => item.id === table.id);
      try {
        await updateTableApi(token, table.id, {
          posX: table.position.x,
          posY: table.position.y,
          ...(original?.areaId !== table.areaId && table.areaId ? { areaId: table.areaId } : {}),
        });
      } catch (err) {
        failures.push(`Mesa ${table.label}: ${describeApiError(err, 'no se pudo guardar')}`);
      }
    }

    if (failures.length === 0) {
      // Se muestra lo guardado de inmediato y se sale del modo edición; la recarga confirma.
      const saved = active;
      onFloorChange(floor.id, (current) => ({ ...current, areas: saved.areas, tables: saved.tables }));
      setDraft(null);
      setSuccess(changeCount === 1 ? 'Plano guardado.' : `Plano guardado: ${changeCount} cambios.`);
    } else {
      // Se sigue en edición: al recargar, solo los cambios que fallaron quedan pendientes.
      setError(
        `Se guardaron ${changeCount - failures.length} de ${changeCount} cambios. ${failures.join(' · ')}`,
      );
    }
    setSaving(false);
    // Si no se guardó nada (p. ej. sin conexión), no hay nada que recargar: la recarga también
    // fallaría y su aviso taparía el error real.
    if (failures.length < changeCount) await onReload();
  };

  return (
    <section aria-label="Plano del piso" className="min-w-0">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {!editing ? (
          <>
            <Lock className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
            <p className="min-w-0 flex-1 text-sm text-gray-500">
              {issueCount > 0
                ? `Hay ${issueCount} elemento(s) encimados o fuera de su área. Edita el plano para acomodarlos.`
                : 'El plano está bloqueado para que no se mueva nada por accidente.'}
            </p>
            <button
              type="button"
              onClick={startEditing}
              disabled={locked || !token}
              title={!token ? 'Inicia sesión de nuevo para editar el plano' : undefined}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-brand-primary px-5 text-sm font-medium text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" /> Editar plano
            </button>
          </>
        ) : (
          <>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-brand-primary">Editando el plano</p>
              <p className="text-xs text-gray-500">
                Arrastra mesas y áreas; usa la esquina inferior derecha de un área para cambiar su tamaño.{' '}
                {changeCount === 0 ? 'Sin cambios.' : (
                  <span className="font-medium text-amber-700">
                    {changeCount === 1 ? '1 cambio sin guardar.' : `${changeCount} cambios sin guardar.`}
                  </span>
                )}
              </p>
            </div>
            {issueCount > 0 && (
              <button
                type="button"
                onClick={arrange}
                disabled={saving}
                className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-white px-4 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <WandSparkles className="h-4 w-4" aria-hidden="true" /> Acomodar automáticamente
              </button>
            )}
            {confirmDiscard ? (
              <span className="inline-flex items-center gap-2 text-sm text-gray-600">
                ¿Descartar {changeCount === 1 ? 'el cambio' : `los ${changeCount} cambios`}?
                <button
                  type="button"
                  onClick={discard}
                  className="h-10 rounded-full bg-red-700 px-4 text-sm font-medium text-white transition-colors hover:bg-red-800"
                >
                  Descartar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDiscard(false)}
                  className="h-10 rounded-full border border-border bg-white px-4 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300"
                >
                  Seguir editando
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => (changeCount > 0 ? setConfirmDiscard(true) : discard())}
                disabled={saving}
                className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-white px-4 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {changeCount > 0 ? <Undo2 className="h-4 w-4" aria-hidden="true" /> : <X className="h-4 w-4" aria-hidden="true" />}
                {changeCount > 0 ? 'Descartar' : 'Salir'}
              </button>
            )}
            <button
              type="button"
              onClick={save}
              disabled={saving || changeCount === 0 || issueCount > 0 || confirmDiscard}
              title={issueCount > 0 ? 'Resuelve los elementos marcados en rojo antes de guardar' : undefined}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-brand-primary px-5 text-sm font-medium text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Check className="h-4 w-4" aria-hidden="true" /> {saving ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </>
        )}
      </div>

      <PlanCanvas
        floor={shown}
        editing={editing && !saving}
        issues={issues}
        onDraftChange={(update) => updateDraft((current) => update(current))}
        onRejected={(message) => {
          setSuccess('');
          setError(message);
        }}
        onRemoveTable={onRemoveTable}
      />

      {/* Debajo del plano: si apareciera arriba durante un arrastre, empujaría el lienzo
          y la mesa dejaría de seguir al cursor. */}
      {editing && issueCount > 0 && (
        <div role="status" className="mt-3 flex items-start gap-2 text-sm text-red-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            {issueCount === 1 ? 'Hay 1 elemento' : `Hay ${issueCount} elementos`} marcados en rojo (encimados o fuera
            de su área). Muévelos o pulsa «Acomodar automáticamente»; no se puede guardar hasta resolverlos.
          </p>
        </div>
      )}

      <Notices error={error} success={success} onDismiss={() => { setError(''); setSuccess(''); }} />
    </section>
  );
}

function PlanCanvas({
  floor,
  editing,
  issues,
  onDraftChange,
  onRejected,
  onRemoveTable,
}: {
  floor: FloorLayout;
  editing: boolean;
  issues: ReturnType<typeof findFloorIssues>;
  onDraftChange: (update: (draft: Draft) => Draft) => void;
  onRejected: (message: string) => void;
  onRemoveTable: (tableId: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<string | null>(null);

  /** Posición del puntero en % del lienzo. */
  const toPlan = (event: { clientX: number; clientY: number }) => {
    const box = ref.current!.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) / box.width) * 100,
      y: ((event.clientY - box.top) / box.height) * 100,
    };
  };

  const withTables = (draft: Draft, tables: Map<string, Partial<TableInfo>>) => ({
    ...draft,
    tables: draft.tables.map((table) => (tables.has(table.id) ? { ...table, ...tables.get(table.id) } : table)),
  });

  /**
   * Sigue el puntero hasta soltarlo. El arrastre empieza al superar DRAG_THRESHOLD_PX
   * (un clic no mueve nada). Al soltar, `validate` decide: si devuelve un mensaje, todo
   * vuelve a como estaba al empezar y se muestra el mensaje.
   */
  const track = (
    start: { clientX: number; clientY: number },
    key: string,
    handlers: { move: (event: PointerEvent) => void; validate: () => string | null; restore: () => void },
  ) => {
    let moved = false;
    const move = (event: PointerEvent) => {
      if (!moved && Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) < DRAG_THRESHOLD_PX) return;
      if (!moved) setDragging(key);
      moved = true;
      handlers.move(event);
    };
    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      setDragging(null);
    };
    const up = () => {
      stop();
      if (!moved) return;
      const problem = handlers.validate();
      if (problem) {
        handlers.restore();
        onRejected(problem);
      }
    };
    const cancel = () => {
      stop();
      if (moved) handlers.restore();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
  };

  const dragTable = (table: TableInfo, event: React.PointerEvent) => {
    if (!editing) return;
    event.preventDefault();
    const pointer = toPlan(event);
    const offset = { x: pointer.x - table.position.x, y: pointer.y - table.position.y };
    const origin = { position: table.position, areaId: table.areaId, area: table.area };
    let latest: TableInfo = table;
    track(event, `table:${table.id}`, {
      move: (pointerEvent) => {
        const now = toPlan(pointerEvent);
        const position = clampTableCenter({ x: snap(now.x - offset.x), y: snap(now.y - offset.y) }, table.shape);
        const destination = areaAt(floor, position);
        latest = { ...table, position, areaId: destination?.id ?? table.areaId, area: destination?.name ?? table.area };
        onDraftChange((draft) => withTables(draft, new Map([[table.id, latest]])));
      },
      validate: () => {
        if (!areaAt(floor, latest.position)) return `La mesa ${table.label} debe quedar dentro de un área.`;
        const candidate = { ...floor, tables: floor.tables.map((item) => (item.id === table.id ? latest : item)) };
        const problem = tableIssue(candidate, latest);
        return problem ? `No se puede colocar la mesa ${table.label} ahí: ${lowerFirst(problem)}` : null;
      },
      restore: () => onDraftChange((draft) => withTables(draft, new Map([[table.id, origin]]))),
    });
  };

  const dragArea = (area: RestaurantArea, event: React.PointerEvent) => {
    if (!editing || (event.target as HTMLElement).dataset.resize) return;
    event.preventDefault();
    const startPointer = toPlan(event);
    const ownTables = floor.tables.filter((table) => table.areaId === area.id);
    let latestArea = area;
    let latestTables = ownTables;
    const apply = (nextArea: RestaurantArea, nextTables: TableInfo[]) =>
      onDraftChange((draft) => ({
        ...withTables(draft, new Map(nextTables.map((table) => [table.id, { position: table.position }]))),
        areas: draft.areas.map((item) => (item.id === area.id ? nextArea : item)),
      }));
    track(event, `area:${area.id}`, {
      move: (pointerEvent) => {
        const now = toPlan(pointerEvent);
        const position = clampAreaPosition(
          { x: snap(area.position.x + now.x - startPointer.x), y: snap(area.position.y + now.y - startPointer.y) },
          area.size,
        );
        const shift = { x: position.x - area.position.x, y: position.y - area.position.y };
        // Las mesas del área se mueven con ella.
        latestArea = { ...area, position };
        latestTables = ownTables.map((table) => ({
          ...table,
          position: { x: Math.round((table.position.x + shift.x) * 10) / 10, y: Math.round((table.position.y + shift.y) * 10) / 10 },
        }));
        apply(latestArea, latestTables);
      },
      validate: () => {
        const problem = validateArea(floor, latestArea, latestTables);
        return problem ? `No se puede mover «${area.name}» ahí: ${problem}` : null;
      },
      restore: () => apply(area, ownTables),
    });
  };

  const resizeArea = (area: RestaurantArea, event: React.PointerEvent) => {
    if (!editing) return;
    event.preventDefault();
    event.stopPropagation();
    const startPointer = toPlan(event);
    const ownTables = floor.tables.filter((table) => table.areaId === area.id);
    let latestArea = area;
    const apply = (nextArea: RestaurantArea) =>
      onDraftChange((draft) => ({ ...draft, areas: draft.areas.map((item) => (item.id === area.id ? nextArea : item)) }));
    track(event, `area:${area.id}`, {
      move: (pointerEvent) => {
        const now = toPlan(pointerEvent);
        latestArea = {
          ...area,
          size: clampAreaSize(
            { width: snap(area.size.width + now.x - startPointer.x), height: snap(area.size.height + now.y - startPointer.y) },
            area.position,
          ),
        };
        apply(latestArea);
      },
      validate: () => {
        const problem = validateArea(floor, latestArea, ownTables);
        return problem ? `«${area.name}» no puede quedar de ese tamaño: ${problem}` : null;
      },
      restore: () => apply(area),
    });
  };

  return (
    <div
      ref={ref}
      data-plan="canvas"
      className={`relative mx-auto w-full max-w-[880px] select-none overflow-hidden rounded-2xl border bg-stone-50 ${
        editing ? 'touch-none border-brand-primary' : 'border-border'
      }`}
      style={{
        aspectRatio: PLAN_ASPECT_RATIO,
        backgroundImage: 'radial-gradient(#d6d3d1 1px, transparent 1px)',
        backgroundSize: editing ? '2.5% 3.333%' : '22px 22px',
      }}
    >
      {floor.areas?.map((area) => {
        const problem = issues.areas.get(area.id);
        const active = dragging === `area:${area.id}`;
        return (
          <div
            key={area.id}
            data-plan="area"
            onPointerDown={(event) => dragArea(area, event)}
            title={problem}
            className={`absolute rounded-xl border border-dashed p-2 text-xs font-medium transition-shadow ${
              editing ? 'cursor-move' : ''
            } ${problem ? 'border-red-500 text-red-700' : 'border-stone-300 text-stone-500'} ${
              active ? 'z-[5] shadow-lg' : ''
            }`}
            style={{
              left: `${area.position.x}%`,
              top: `${area.position.y}%`,
              width: `${area.size.width}%`,
              height: `${area.size.height}%`,
              backgroundColor: area.color || '#f5f5f4',
            }}
          >
            <span className="pointer-events-none block truncate">{area.name}</span>
            {editing && (
              <button
                type="button"
                data-resize="true"
                onPointerDown={(event) => resizeArea(area, event)}
                aria-label={`Cambiar tamaño de ${area.name}`}
                className="absolute -bottom-1 -right-1 h-5 w-5 cursor-nwse-resize rounded-md border border-stone-400 bg-white shadow-sm"
              />
            )}
          </div>
        );
      })}

      {floor.tables.map((table) => {
        const size = tableSize(table.shape);
        const problem = issues.tables.get(table.id);
        const active = dragging === `table:${table.id}`;
        return (
          <div
            key={table.id}
            className={`group absolute -translate-x-1/2 -translate-y-1/2 ${active ? 'z-30' : 'z-10'}`}
            style={{
              left: `${table.position.x}%`,
              top: `${table.position.y}%`,
              width: `${size.width}%`,
              height: `${size.height}%`,
            }}
          >
            <div
              onPointerDown={(event) => dragTable(table, event)}
              title={problem ?? `Mesa ${table.label} · ${table.capacity} personas`}
              className={`flex h-full w-full flex-col items-center justify-center border-2 bg-white text-brand-primary shadow-sm transition-shadow ${
                table.shape === 'round-4' ? 'rounded-full' : 'rounded-xl'
              } ${problem ? 'border-red-600 text-red-700' : 'border-brand-primary'} ${
                editing ? 'cursor-grab active:cursor-grabbing hover:shadow-md' : ''
              } ${active ? 'shadow-xl' : ''}`}
            >
              <span className="text-xs font-semibold leading-none">{table.label}</span>
              <span className="mt-0.5 text-[10px] leading-none text-gray-500">{table.capacity} pers.</span>
            </div>
            {!editing && (
              <button
                type="button"
                onClick={() => onRemoveTable(table.id)}
                aria-label={`Eliminar mesa ${table.label}`}
                className="absolute -right-2 -top-2 z-20 rounded-full border border-border bg-white p-0.5 text-gray-500 opacity-0 shadow-sm transition-opacity hover:text-red-700 focus:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

/**
 * Un área movida o redimensionada no se encima con otras y sigue conteniendo sus mesas.
 * Devuelve el motivo en minúscula (para completar una frase) o `null`.
 */
function validateArea(base: FloorLayout, area: RestaurantArea, ownTables: TableInfo[]): string | null {
  const byId = new Map(ownTables.map((table) => [table.id, table]));
  const candidate: FloorLayout = {
    ...base,
    areas: base.areas?.map((item) => (item.id === area.id ? area : item)),
    tables: base.tables.map((table) => byId.get(table.id) ?? table),
  };
  const problem = areaIssue(candidate, area);
  if (problem) return lowerFirst(problem);
  for (const table of ownTables) {
    const tableProblem = tableIssue(candidate, table);
    if (tableProblem) return `la mesa ${table.label} ${lowerFirst(tableProblem)}`;
  }
  return null;
}
