import { apiFetch } from './client';

export interface ApiReservationMethod { codigo: string; nombre?: string; esPagada?: boolean; habilitable?: boolean; activa?: boolean; importe?: number | null }
export const getReservationMethodCatalog = (token: string) => apiFetch<{ modalidades: ApiReservationMethod[] }>('/reservation-methods', { token });
export const getRestaurantReservationMethods = (token: string, restaurantId: string) => apiFetch<{ modalidades: ApiReservationMethod[] }>(`/restaurants/${restaurantId}/reservation-methods`, { token });
export const updateRestaurantReservationMethods = (
  token: string,
  restaurantId: string,
  modalidades: Array<Pick<ApiReservationMethod, 'codigo' | 'activa'> & { importe?: number }>,
) => apiFetch<{ modalidades: Array<Pick<ApiReservationMethod, 'codigo' | 'activa'> & { importe?: number }> }>(
  `/restaurants/${restaurantId}/reservation-methods`,
  { method: 'PUT', token, body: JSON.stringify({ modalidades }) },
);
