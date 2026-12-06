import type { FloorLayout, RestaurantArea } from '@/features/restaurants/types';

/**
 * Colocación automática de mesas y áreas nuevas en el plano del administrador.
 * Todas las medidas están en porcentaje del lienzo (0–100), igual que `posX/posY`
 * en la API. Sin esto, la base de datos aplica la misma posición por defecto a
 * todas las mesas (16, 22) y áreas (8, 10) y quedan encimadas.
 */

type Point = { x: number; y: number };
type Rect = { x: number; y: number; width: number; height: number };

// Separación mínima entre centros de mesas. La mesa más grande mide ~96×64 px
// en un lienzo de ~900×560 px, es decir ~11 % × ~12 %.
const TABLE_GAP_X = 11;
const TABLE_GAP_Y = 13;
// Mismos límites que aplica el arrastre de mesas en el lienzo.
const TABLE_MIN_X = 4;
const TABLE_MAX_X = 96;
const TABLE_MIN_Y = 5;
const TABLE_MAX_Y = 95;
// Margen dentro del área: deja libre la etiqueta con el nombre (arriba a la izquierda).
const AREA_PADDING_X = 6;
const AREA_PADDING_TOP = 10;
const AREA_PADDING_BOTTOM = 6;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * Holgura de un punto respecto a la mesa más cercana, en "separaciones":
 * 1 o más significa que no se traslapa con ninguna mesa.
 */
const clearance = (floor: FloorLayout, point: Point) =>
  floor.tables.reduce(
    (min, table) =>
      Math.min(
        min,
        Math.max(
          Math.abs(table.position.x - point.x) / TABLE_GAP_X,
          Math.abs(table.position.y - point.y) / TABLE_GAP_Y,
        ),
      ),
    Number.POSITIVE_INFINITY,
  );

function candidatesIn(region: Rect, stepX: number, stepY: number): Point[] {
  const startX = clamp(region.x + AREA_PADDING_X, TABLE_MIN_X, TABLE_MAX_X);
  const endX = clamp(region.x + region.width - AREA_PADDING_X, startX, TABLE_MAX_X);
  const startY = clamp(region.y + AREA_PADDING_TOP, TABLE_MIN_Y, TABLE_MAX_Y);
  const endY = clamp(region.y + region.height - AREA_PADDING_BOTTOM, startY, TABLE_MAX_Y);
  const points: Point[] = [];
  for (let y = startY; y <= endY; y += stepY) {
    for (let x = startX; x <= endX; x += stepX) points.push({ x, y });
  }
  return points;
}

/**
 * Posición para una mesa nueva dentro de su área (o del piso si no hay área).
 * 1. Recorre el área por filas y usa el primer hueco sin traslape.
 * 2. Si el área ya está llena, la deja dentro del área en el punto más alejado
 *    de las demás mesas: nunca fuera, porque la mesa pertenece a esa área.
 */
export function findFreeTablePosition(floor: FloorLayout, area?: RestaurantArea): Point {
  const region: Rect = area
    ? { x: area.position.x, y: area.position.y, width: area.size.width, height: area.size.height }
    : { x: 0, y: 0, width: 100, height: 100 };

  const spot = candidatesIn(region, TABLE_GAP_X, TABLE_GAP_Y).find((point) => clearance(floor, point) >= 1);
  if (spot) return round(spot);

  let best: Point = { x: region.x + region.width / 2, y: region.y + region.height / 2 };
  let bestClearance = -1;
  for (const point of candidatesIn(region, 1, 1)) {
    const value = clearance(floor, point);
    if (value > bestClearance) {
      best = point;
      bestClearance = value;
    }
  }
  return round({
    x: clamp(best.x, TABLE_MIN_X, TABLE_MAX_X),
    y: clamp(best.y, TABLE_MIN_Y, TABLE_MAX_Y),
  });
}

const AREA_GAP = 2;
const AREA_STEP = 2;
// Del tamaño por defecto al mínimo que acepta la API (10 × 10).
const AREA_SIZES = [
  { width: 28, height: 26 },
  { width: 22, height: 20 },
  { width: 16, height: 16 },
  { width: 10, height: 10 },
];

const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.width + AREA_GAP &&
  b.x < a.x + a.width + AREA_GAP &&
  a.y < b.y + b.height + AREA_GAP &&
  b.y < a.y + a.height + AREA_GAP;

/**
 * Primer rectángulo libre para un área nueva, sin encimarse con las existentes.
 * Si no cabe el tamaño por defecto, prueba tamaños menores.
 */
export function findFreeAreaRect(floor: FloorLayout): Rect {
  const existing: Rect[] = (floor.areas ?? []).map((area) => ({
    x: area.position.x,
    y: area.position.y,
    width: area.size.width,
    height: area.size.height,
  }));

  for (const size of AREA_SIZES) {
    for (let y = AREA_GAP; y + size.height <= 100; y += AREA_STEP) {
      for (let x = AREA_GAP; x + size.width <= 100; x += AREA_STEP) {
        const candidate = { x, y, ...size };
        if (!existing.some((area) => overlaps(candidate, area))) return candidate;
      }
    }
  }
  return { x: 8, y: 10, ...AREA_SIZES[0] };
}

/**
 * Siguiente etiqueta libre con formato `M-n` en todo el restaurante. Parte del
 * número más alto ya usado (no del total de mesas): así, borrar una mesa no
 * provoca una etiqueta repetida (la API responde 409 si se repite).
 */
export function nextTableLabel(floors: FloorLayout[]): string {
  const used = new Set(floors.flatMap((floor) => floor.tables.map((table) => table.label.trim().toUpperCase())));
  const highest = [...used].reduce((max, label) => {
    const match = /^M-(\d+)$/.exec(label);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  let next = highest + 1;
  while (used.has(`M-${next}`)) next += 1;
  return `M-${next}`;
}

const round = (point: Point): Point => ({
  x: Math.round(point.x * 10) / 10,
  y: Math.round(point.y * 10) / 10,
});
