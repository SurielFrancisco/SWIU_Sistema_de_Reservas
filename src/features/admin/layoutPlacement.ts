import type { FloorLayout } from '@/features/restaurants/types';

// La colocación de mesas y áreas vive en `features/restaurants/floorGeometry.ts`,
// compartida con las demás vistas del plano.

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
