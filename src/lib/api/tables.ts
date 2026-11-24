import { apiFetch } from './client';

export type ApiTableStatus = 'AVAILABLE' | 'RESERVED' | 'OCCUPIED' | 'OUT_OF_SERVICE';
export interface ApiTable { id: string; restauranteId: string; areaId: string; etiqueta: string; capacidad: number; forma: string; estado: ApiTableStatus; posX?: number; posY?: number }

export const getTables = (token: string, restaurantId: string) => apiFetch<{ mesas: ApiTable[] }>(`/restaurants/${restaurantId}/tables`, { token });
export const createTable = (token: string, restaurantId: string, input: Pick<ApiTable, 'areaId' | 'etiqueta' | 'capacidad'> & { forma?: string; posX?: number; posY?: number }) => apiFetch<{ mesa: ApiTable }>(`/restaurants/${restaurantId}/tables`, { method: 'POST', token, body: JSON.stringify(input) });
export const updateTable = (token: string, tableId: string, input: Partial<Pick<ApiTable, 'areaId' | 'etiqueta' | 'capacidad' | 'forma' | 'posX' | 'posY'>>) => apiFetch<{ mesa: ApiTable }>(`/tables/${tableId}`, { method: 'PATCH', token, body: JSON.stringify(input) });
export const deleteTable = (token: string, tableId: string) => apiFetch<void>(`/tables/${tableId}`, { method: 'DELETE', token });
