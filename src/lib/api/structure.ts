import { apiFetch } from './client';

export interface ApiFloor { id: string; restauranteId: string; nombre: string; orden: number }
export interface ApiArea { id: string; pisoId: string; nombre: string; piso?: { nombre: string }; posX?: number; posY?: number; ancho?: number; alto?: number }
export interface ApiHours { diaSemana: number; apertura: string; cierre: string }

export const getFloors = (token: string, restaurantId: string) => apiFetch<{ pisos: ApiFloor[] }>(`/restaurants/${restaurantId}/floors`, { token });
export const createFloor = (token: string, restaurantId: string, input: Pick<ApiFloor, 'nombre'> & { orden?: number }) => apiFetch<{ piso: ApiFloor }>(`/restaurants/${restaurantId}/floors`, { method: 'POST', token, body: JSON.stringify(input) });
export const deleteFloor = (token: string, floorId: string) => apiFetch<void>(`/floors/${floorId}`, { method: 'DELETE', token });
export const getAreas = (token: string, restaurantId: string) => apiFetch<{ areas: ApiArea[] }>(`/restaurants/${restaurantId}/areas`, { token });
export const createArea = (token: string, restaurantId: string, input: { pisoId: string; nombre: string; posX?: number; posY?: number; ancho?: number; alto?: number }) => apiFetch<{ area: ApiArea }>(`/restaurants/${restaurantId}/areas`, { method: 'POST', token, body: JSON.stringify(input) });
export const updateArea = (token: string, areaId: string, input: Partial<Pick<ApiArea, 'nombre' | 'posX' | 'posY' | 'ancho' | 'alto'>>) => apiFetch<{ area: ApiArea }>(`/areas/${areaId}`, { method: 'PATCH', token, body: JSON.stringify(input) });
export const deleteArea = (token: string, areaId: string) => apiFetch<void>(`/areas/${areaId}`, { method: 'DELETE', token });
export const getHours = (token: string, restaurantId: string) => apiFetch<{ zonaHoraria: string; horarios: ApiHours[] }>(`/restaurants/${restaurantId}/hours`, { token });
export const replaceHours = (token: string, restaurantId: string, horarios: ApiHours[]) => apiFetch<{ horarios: ApiHours[] }>(`/restaurants/${restaurantId}/hours`, { method: 'PUT', token, body: JSON.stringify({ horarios }) });
