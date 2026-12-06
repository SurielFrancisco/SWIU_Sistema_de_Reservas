import type {
  FloorLayout,
  Restaurant,
  RestaurantArea,
  RestaurantLayout,
  TableInfo,
  TableStatus,
} from '@/features/restaurants/types';
import { apiFetch } from './client';
import type { ManagedRestaurant, RestaurantSchedule, Weekday } from '@/features/restaurants/types';

interface ApiTable {
  id: string;
  etiqueta: string;
  capacidad: number;
  forma: string;
  estado: 'AVAILABLE' | 'RESERVED' | 'OCCUPIED' | 'OUT_OF_SERVICE';
  areaId: string;
  posX?: number;
  posY?: number;
  area?: { nombre: string; piso?: { nombre: string } };
}

interface ApiAreaLayout {
  id: string;
  nombre: string;
  posX?: number;
  posY?: number;
  ancho?: number;
  alto?: number;
  mesas: ApiTable[];
}

interface ApiFloor {
  id: string;
  nombre: string;
  orden: number;
  areas: ApiAreaLayout[];
}

export interface ApiRestaurant {
  id: string;
  nombre: string;
  tipoCocina: string;
  ubicacion: string;
  activo: boolean;
  zonaHoraria: string;
  limiteMesas?: number;
  imagenUrl?: string | null;
  horarios?: Array<{ diaSemana: number; aperturaMin: number; cierreMin: number }>;
  pisos?: ApiFloor[];
}

const statusMap: Record<ApiTable['estado'], TableStatus> = {
  AVAILABLE: 'available',
  RESERVED: 'reserved',
  OCCUPIED: 'occupied',
  OUT_OF_SERVICE: 'out-of-service',
};

const shapeMap: Record<string, TableInfo['shape']> = {
  cuadrada: 'square-4',
  redonda: 'round-4',
  rectangular: 'rect-6',
  grupal: 'large-group',
  // Mesas creadas desde el panel antes de normalizar la forma guardaban el código interno.
  'square-2': 'square-2',
  'square-4': 'square-4',
  'round-4': 'round-4',
  'rect-6': 'rect-6',
  'rect-8': 'rect-8',
  'large-group': 'large-group',
};

const apiShapeMap: Record<TableInfo['shape'], string> = {
  'square-2': 'cuadrada',
  'square-4': 'cuadrada',
  'round-4': 'redonda',
  'rect-6': 'rectangular',
  'rect-8': 'rectangular',
  'large-group': 'grupal',
};

/** Forma que se guarda en la API (`cuadrada`, `redonda`, `rectangular`, `grupal`). */
export const toApiShape = (shape: TableInfo['shape']) => apiShapeMap[shape];

/** Cloudinary: entrega la imagen recortada y optimizada (formato y calidad automáticos). */
export function optimizeImageUrl(url: string | null | undefined, width = 1200): string {
  if (!url) return '';
  return url.includes('res.cloudinary.com') && url.includes('/upload/')
    ? url.replace('/upload/', `/upload/f_auto,q_auto,w_${width}/`)
    : url;
}

export function mapRestaurant(api: ApiRestaurant, image = optimizeImageUrl(api.imagenUrl)): Restaurant {
  return {
    id: api.id,
    name: api.nombre,
    type: api.tipoCocina,
    location: api.ubicacion,
    rating: 0,
    image,
  };
}

const weekdays: Weekday[] = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const defaultSchedule = (): RestaurantSchedule => ({
  monday: { enabled: false, open: '00:00', close: '00:00' },
  tuesday: { enabled: false, open: '00:00', close: '00:00' },
  wednesday: { enabled: false, open: '00:00', close: '00:00' },
  thursday: { enabled: false, open: '00:00', close: '00:00' },
  friday: { enabled: false, open: '00:00', close: '00:00' },
  saturday: { enabled: false, open: '00:00', close: '00:00' },
  sunday: { enabled: false, open: '00:00', close: '00:00' },
});

export function mapSchedule(api: ApiRestaurant): RestaurantSchedule {
  const schedule = defaultSchedule();
  for (const hour of api.horarios ?? []) {
    const day = weekdays[hour.diaSemana];
    if (day) schedule[day] = {
      enabled: true,
      open: `${String(Math.floor(hour.aperturaMin / 60)).padStart(2, '0')}:${String(hour.aperturaMin % 60).padStart(2, '0')}`,
      close: `${String(Math.floor(hour.cierreMin / 60)).padStart(2, '0')}:${String(hour.cierreMin % 60).padStart(2, '0')}`,
    };
  }
  return schedule;
}

export function mapManagedRestaurant(api: ApiRestaurant, ownerEmail: string, image = optimizeImageUrl(api.imagenUrl)): ManagedRestaurant {
  const schedule = mapSchedule(api);
  return {
    ...mapRestaurant(api, image),
    ownerEmail,
    status: api.activo ? 'published' : 'draft',
    tableCount: api.limiteMesas ?? api.pisos?.reduce((total, floor) => total + floor.areas.reduce((count, area) => count + area.mesas.length, 0), 0),
    layout: mapLayout(api),
    schedule,
    timeZone: api.zonaHoraria,
  };
}

export function mapLayout(api: ApiRestaurant): RestaurantLayout {
  const floors: FloorLayout[] = (api.pisos ?? []).map((floor) => {
    const tables = floor.areas.flatMap((area) =>
      area.mesas.map((table, index): TableInfo => ({
        id: table.id,
        label: table.etiqueta,
        capacity: table.capacidad,
        status: statusMap[table.estado],
        shape: (() => {
          const shape = shapeMap[table.forma.toLowerCase()] ?? 'square-4';
          return shape === 'square-4' && table.capacidad <= 2 ? 'square-2' : shape;
        })(),
        position: {
          x: table.posX ?? 16 + (index % 4) * 20,
          y: table.posY ?? 22 + Math.floor(index / 4) * 22,
        },
        area: area.nombre,
        areaId: area.id,
      })),
    );
    const areas: RestaurantArea[] = floor.areas.map((area, index) => ({
      id: area.id,
      name: area.nombre,
      position: { x: area.posX ?? 8 + (index % 3) * 30, y: area.posY ?? 10 },
      size: { width: area.ancho ?? 28, height: area.alto ?? 26 },
      color: index % 2 === 0 ? '#f5f5f4' : '#e7e5e4',
    }));
    return { id: floor.id, name: floor.nombre, tables, areas };
  });

  return { id: api.id, floors };
}

export const getPublicRestaurants = () =>
  apiFetch<{ restaurantes: ApiRestaurant[] }>('/restaurants/public');

export const getRestaurants = (token: string) =>
  apiFetch<{ restaurantes: ApiRestaurant[] }>('/restaurants', { token });

export const getRestaurant = (id: string, token: string) =>
  apiFetch<{ restaurante: ApiRestaurant }>(`/restaurants/${id}`, { token });

export const getPublicRestaurant = (id: string) =>
  apiFetch<{ restaurante: ApiRestaurant }>(`/restaurants/${id}/public`);

export const createRestaurant = (
  token: string,
  input: { nombre: string; tipoCocina: string; ubicacion: string; rfc: string; limiteMesas: number; zonaHoraria?: string },
) => apiFetch<{ restaurante: ApiRestaurant }>('/restaurants', {
  method: 'POST', token, body: JSON.stringify(input),
});

export const updateRestaurant = (
  token: string,
  restaurantId: string,
  input: Partial<Pick<ApiRestaurant, 'nombre' | 'tipoCocina' | 'ubicacion' | 'activo'> & { limiteMesas: number }>,
) => apiFetch<{ restaurante: ApiRestaurant }>(`/restaurants/${restaurantId}`, {
  method: 'PATCH', token, body: JSON.stringify(input),
});

export const updateTableStatus = (
  token: string,
  tableId: string,
  estado: 'AVAILABLE' | 'RESERVED' | 'OCCUPIED' | 'OUT_OF_SERVICE',
  motivo?: string,
) =>
  apiFetch<{ mesa: ApiTable }>(`/tables/${tableId}/status`, {
    method: 'PATCH',
    token,
    body: JSON.stringify({ estado, motivo }),
  });

export const getReservationMethods = (id: string, token: string) =>
  apiFetch<{ modalidades: Array<{ codigo: string; activa: boolean; importe?: number | null }> }>(
    `/restaurants/${id}/reservation-methods`,
    { token },
  );

export const uploadRestaurantImage = (id: string, file: Blob, token: string) =>
  apiFetch<{ restaurante: { id: string; imagenUrl: string } }>(`/restaurants/${id}/image`, {
    method: 'PUT',
    body: file,
    headers: { 'Content-Type': file.type },
    token,
  });

export const deleteRestaurantImage = (id: string, token: string) =>
  apiFetch<null>(`/restaurants/${id}/image`, { method: 'DELETE', token });
