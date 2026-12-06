import type { FloorLayout, RestaurantArea, TableInfo, TableShape } from './types';

/**
 * Geometría del plano de mesas.
 *
 * Las posiciones se guardan en % de un lienzo 4:3: el mismo que ve el cliente
 * (máx. 800×600 px). Aquí se fija el tamaño real de cada mesa en ese lienzo y las
 * reglas que impiden que algo se encime:
 *  - las áreas no se enciman entre sí ni se salen del plano;
 *  - cada mesa cabe completa dentro de su área, sin tapar el nombre del área;
 *  - las mesas no se enciman entre sí y guardan una separación mínima.
 * Antes el editor usaba otra proporción y mesas en píxeles fijos, así que algo que
 * no se encimaba en el editor sí podía encimarse en el plano del cliente.
 */

/** Proporción del lienzo en todas las vistas del plano. */
export const PLAN_ASPECT_RATIO = '4 / 3';
const REFERENCE = { width: 800, height: 600 };

// Tamaño de cada forma en el plano del cliente a tamaño completo (Table.tsx, clases `sm:`).
const SHAPE_PX: Record<TableShape, { width: number; height: number }> = {
  'square-2': { width: 56, height: 56 },
  'square-4': { width: 64, height: 64 },
  'round-4': { width: 64, height: 64 },
  'rect-6': { width: 88, height: 64 },
  'rect-8': { width: 104, height: 64 },
  'large-group': { width: 112, height: 72 },
};

export type Point = { x: number; y: number };
export type Rect = { x: number; y: number; width: number; height: number };

/** Separación mínima entre mesas (≈ 20 × 18 px): deja sitio a las sillas que dibuja el plano del cliente. */
const TABLE_GAP = { x: 2.5, y: 3 };
/** Margen interior de un área; arriba queda libre para su nombre. */
const AREA_PADDING = { x: 1, top: 6, bottom: 1.5 };
/** Separación al colocar áreas nuevas. */
const AREA_GAP = 1;
/** Medida mínima que acepta la API para un área (`ancho`, `alto`). */
export const MIN_AREA_SIZE = 10;
// Área nueva: caben unas 6 mesas de 4. Si no hay espacio se prueban tamaños menores;
// el último aún admite una mesa grupal.
const DEFAULT_AREA_SIZE = { width: 36, height: 32 };
const FALLBACK_AREA_SIZES = [
  { width: 28, height: 26 },
  { width: 22, height: 22 },
  { width: 17, height: 21 },
];
/** Área inicial de un piso nuevo («Principal»): ocupa buena parte del plano. */
export const STARTER_AREA_RECT: Rect = { x: 2, y: 2, width: 64, height: 60 };
const CANVAS: Rect = { x: 0, y: 0, width: 100, height: 100 };
// Tolerancias en %: solape estricto y medio píxel de holgura al comprobar que algo cabe
// (las posiciones se guardan redondeadas a 0.1 %).
const EPSILON = 0.01;
const FIT_TOLERANCE = 0.06;
/** Cuadrícula de colocación automática (%). */
const SNAP = 0.5;

export const round = (value: number) => Math.round(value * 10) / 10;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Tamaño de una mesa en % del lienzo. */
export const tableSize = (shape: TableShape) => ({
  width: (SHAPE_PX[shape].width / REFERENCE.width) * 100,
  height: (SHAPE_PX[shape].height / REFERENCE.height) * 100,
});

export const tableRect = (table: Pick<TableInfo, 'position' | 'shape'>): Rect => {
  const size = tableSize(table.shape);
  return { x: table.position.x - size.width / 2, y: table.position.y - size.height / 2, ...size };
};

export const areaRect = (area: Pick<RestaurantArea, 'position' | 'size'>): Rect => ({
  x: area.position.x,
  y: area.position.y,
  width: area.size.width,
  height: area.size.height,
});

/** Zona útil de un área para colocar mesas. */
const areaInner = (area: Pick<RestaurantArea, 'position' | 'size'>): Rect => {
  const rect = areaRect(area);
  return {
    x: rect.x + AREA_PADDING.x,
    y: rect.y + AREA_PADDING.top,
    width: rect.width - AREA_PADDING.x * 2,
    height: rect.height - AREA_PADDING.top - AREA_PADDING.bottom,
  };
};

const overlaps = (a: Rect, b: Rect, gapX = 0, gapY = 0) =>
  a.x < b.x + b.width + gapX - EPSILON &&
  b.x < a.x + a.width + gapX - EPSILON &&
  a.y < b.y + b.height + gapY - EPSILON &&
  b.y < a.y + a.height + gapY - EPSILON;

const contains = (outer: Rect, inner: Rect) =>
  inner.x >= outer.x - FIT_TOLERANCE &&
  inner.y >= outer.y - FIT_TOLERANCE &&
  inner.x + inner.width <= outer.x + outer.width + FIT_TOLERANCE &&
  inner.y + inner.height <= outer.y + outer.height + FIT_TOLERANCE;

const tablesOverlap = (a: Pick<TableInfo, 'position' | 'shape'>, b: Pick<TableInfo, 'position' | 'shape'>) =>
  overlaps(tableRect(a), tableRect(b), TABLE_GAP.x, TABLE_GAP.y);

/** Área cuyo rectángulo contiene el punto (p. ej. el centro de una mesa). */
export const areaAt = (floor: FloorLayout, point: Point) =>
  floor.areas?.find((area) => contains(areaRect(area), { ...point, width: 0, height: 0 }));

/** Centro válido más cercano para que la mesa no se salga del plano. */
export const clampTableCenter = (point: Point, shape: TableShape): Point => {
  const size = tableSize(shape);
  return {
    x: round(clamp(point.x, size.width / 2, 100 - size.width / 2)),
    y: round(clamp(point.y, size.height / 2, 100 - size.height / 2)),
  };
};

/** Posición válida más cercana para que el área no se salga del plano. */
export const clampAreaPosition = (point: Point, size: RestaurantArea['size']): Point => ({
  x: round(clamp(point.x, 0, 100 - size.width)),
  y: round(clamp(point.y, 0, 100 - size.height)),
});

export const clampAreaSize = (size: RestaurantArea['size'], position: Point): RestaurantArea['size'] => ({
  width: round(clamp(size.width, MIN_AREA_SIZE, 100 - position.x)),
  height: round(clamp(size.height, MIN_AREA_SIZE, 100 - position.y)),
});

/** Motivo por el que una mesa no es válida en el plano, o `null` si está bien. */
export function tableIssue(floor: FloorLayout, table: TableInfo): string | null {
  const area = floor.areas?.find((item) => item.id === table.areaId) ?? areaAt(floor, table.position);
  if (!area) return 'No está dentro de ningún área.';
  if (!contains(areaInner(area), tableRect(table))) return `No cabe completa dentro del área «${area.name}».`;
  const other = floor.tables.find((item) => item.id !== table.id && tablesOverlap(table, item));
  if (other) return `Se encima con la mesa ${other.label}.`;
  return null;
}

/** Motivo por el que un área no es válida en el plano, o `null` si está bien. */
export function areaIssue(floor: FloorLayout, area: RestaurantArea): string | null {
  if (!contains(CANVAS, areaRect(area))) return 'Se sale del plano.';
  const other = floor.areas?.find((item) => item.id !== area.id && overlaps(areaRect(area), areaRect(item)));
  if (other) return `Se encima con el área «${other.name}».`;
  return null;
}

export type FloorIssues = { areas: Map<string, string>; tables: Map<string, string> };

export function findFloorIssues(floor: FloorLayout): FloorIssues {
  const areas = new Map<string, string>();
  const tables = new Map<string, string>();
  for (const area of floor.areas ?? []) {
    const issue = areaIssue(floor, area);
    if (issue) areas.set(area.id, issue);
  }
  for (const table of floor.tables) {
    const issue = tableIssue(floor, table);
    if (issue) tables.set(table.id, issue);
  }
  return { areas, tables };
}

/** Centros posibles (cuadrícula de SNAP) donde la mesa cabe completa dentro del área. */
function spotsInArea(area: RestaurantArea, shape: TableShape): Point[] {
  const size = tableSize(shape);
  const inner = areaInner(area);
  const first = (min: number) => Math.ceil((min - EPSILON) / SNAP) * SNAP;
  const spots: Point[] = [];
  for (let y = first(inner.y + size.height / 2); y + size.height / 2 <= inner.y + inner.height + EPSILON; y += SNAP) {
    for (let x = first(inner.x + size.width / 2); x + size.width / 2 <= inner.x + inner.width + EPSILON; x += SNAP) {
      spots.push({ x: round(x), y: round(y) });
    }
  }
  return spots;
}

/**
 * Hueco del área donde cabe una mesa de esa forma sin encimarse con `others`.
 * Sin `near`, el primero recorriendo por filas (mesas nuevas, en orden); con `near`,
 * el más cercano a ese punto (al acomodar, para mover la mesa lo menos posible).
 * `null` si el área está llena.
 */
function freeSpotInArea(area: RestaurantArea, shape: TableShape, others: TableInfo[], near?: Point): Point | null {
  const free = spotsInArea(area, shape).filter((position) => !others.some((other) => tablesOverlap({ position, shape }, other)));
  if (!near || free.length === 0) return free[0] ?? null;
  const distance = (point: Point) => (point.x - near.x) ** 2 + (point.y - near.y) ** 2;
  return free.reduce((best, point) => (distance(point) < distance(best) ? point : best));
}

/** Posición para una mesa nueva dentro del área, o `null` si ya no cabe. */
export const findFreeTablePosition = (floor: FloorLayout, area: RestaurantArea, shape: TableShape) =>
  freeSpotInArea(area, shape, floor.tables);

function freeRect(others: Rect[], sizes: RestaurantArea['size'][]): Rect | null {
  for (const size of sizes) {
    for (let y = 0; y + size.height <= 100 + EPSILON; y += 1) {
      for (let x = 0; x + size.width <= 100 + EPSILON; x += 1) {
        const candidate = { x, y, ...size };
        if (!others.some((other) => overlaps(candidate, other, AREA_GAP, AREA_GAP))) return candidate;
      }
    }
  }
  return null;
}

/** Rectángulo libre para un área nueva, o `null` si el piso ya no tiene espacio. */
export const findFreeAreaRect = (floor: FloorLayout) =>
  freeRect((floor.areas ?? []).map(areaRect), [DEFAULT_AREA_SIZE, ...FALLBACK_AREA_SIZES]);

/**
 * Acomoda un piso que ya tiene elementos encimados (p. ej. creados antes de estas reglas):
 * 1. Conserva las áreas válidas y reubica en un hueco libre las que se enciman o se salen;
 *    sus mesas se desplazan con ellas.
 * 2. En cada área conserva las mesas válidas y reubica las demás en el primer hueco libre.
 * Devuelve el piso acomodado y lo que no se pudo resolver (p. ej. un área sin espacio).
 */
export function arrangeFloor(floor: FloorLayout): { floor: FloorLayout; unresolved: string[] } {
  const unresolved: string[] = [];
  const placedAreas: RestaurantArea[] = [];
  const shifts = new Map<string, Point>();

  for (const area of floor.areas ?? []) {
    const position = clampAreaPosition(area.position, area.size);
    const candidate = { ...area, position };
    const blocked = placedAreas.some((placed) => overlaps(areaRect(candidate), areaRect(placed)));
    if (!blocked) {
      placedAreas.push(candidate);
      shifts.set(area.id, { x: position.x - area.position.x, y: position.y - area.position.y });
      continue;
    }
    const free = freeRect(placedAreas.map(areaRect), [area.size, DEFAULT_AREA_SIZE, ...FALLBACK_AREA_SIZES]);
    if (!free) {
      unresolved.push(`No hay espacio libre para el área «${area.name}»: reduce otras áreas y vuelve a intentarlo.`);
      placedAreas.push(candidate);
      continue;
    }
    const moved = { ...area, position: { x: free.x, y: free.y }, size: { width: free.width, height: free.height } };
    placedAreas.push(moved);
    shifts.set(area.id, { x: free.x - area.position.x, y: free.y - area.position.y });
  }

  const shiftedTables = floor.tables.map((table) => {
    const owner = table.areaId ? placedAreas.find((area) => area.id === table.areaId) : areaAt({ ...floor, areas: placedAreas }, table.position);
    const shift = owner ? shifts.get(owner.id) : undefined;
    const position = shift ? { x: round(table.position.x + shift.x), y: round(table.position.y + shift.y) } : table.position;
    return { ...table, position, areaId: owner?.id ?? table.areaId, area: owner?.name ?? table.area };
  });

  const placedTables: TableInfo[] = [];
  const sorted = [...shiftedTables].sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x);
  for (const table of sorted) {
    const area = placedAreas.find((item) => item.id === table.areaId);
    if (!area) {
      unresolved.push(`La mesa ${table.label} no pertenece a ningún área.`);
      placedTables.push(table);
      continue;
    }
    const fits =
      contains(areaInner(area), tableRect(table)) && !placedTables.some((other) => tablesOverlap(table, other));
    if (fits) {
      placedTables.push(table);
      continue;
    }
    const spot = freeSpotInArea(area, table.shape, placedTables, table.position);
    if (spot) {
      placedTables.push({ ...table, position: spot });
    } else {
      unresolved.push(`La mesa ${table.label} no cabe en «${area.name}»: agranda el área.`);
      placedTables.push(table);
    }
  }

  const byId = new Map(placedTables.map((table) => [table.id, table]));
  return {
    floor: { ...floor, areas: placedAreas, tables: floor.tables.map((table) => byId.get(table.id) ?? table) },
    unresolved,
  };
}
