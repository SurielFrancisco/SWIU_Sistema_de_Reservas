import type { ReservationDetails } from '@/features/reservations/types';
import type { ReservationMethod } from '@/features/restaurants/types';
import { apiFetch } from './client';
import { getZonedMoment } from '@/lib/date';

const methodMap: Record<ReservationMethod, 'AUTO_FREE' | 'ZONE_FREE' | 'TABLE_FREE' | 'AUTO_FIXED' | 'PER_PERSON' | 'TABLE_FIXED' | 'TABLE_PER_PERSON'> = {
  'automatic-free': 'AUTO_FREE',
  'zone-free': 'ZONE_FREE',
  'table-free': 'TABLE_FREE',
  'automatic-fixed-fee': 'AUTO_FIXED',
  'table-fixed-fee': 'TABLE_FIXED',
  'table-per-person-fee': 'TABLE_PER_PERSON',
  'per-person-fee': 'PER_PERSON',
  'zone-table-fee': 'ZONE_FREE',
  'table-deposit': 'TABLE_FREE',
  'refundable-guarantee': 'TABLE_FREE',
  'members-only': 'TABLE_FREE',
};

interface ApiReservation {
  id: string;
  restauranteId: string;
  inicio: string;
  duracionMin: number;
  personas: number;
  estado: string;
  nombreInvitado?: string | null;
  cliente?: { id: string; nombre: string; email: string } | null;
  restaurante?: { id: string; nombre: string; zonaHoraria?: string };
  condiciones?: { modalidad?: string };
  mesas: Array<{ mesaId: string; mesa?: { etiqueta: string } }>;
}

export type StaffReservation = ApiReservation;

/**
 * Fecha y hora locales del restaurante. Antes se usaba la zona del navegador: con el
 * dispositivo en otra zona, «Mis reservas» mostraba otra hora (u otro día).
 * Sin `zonaHoraria` en la respuesta (API anterior), se usa la del navegador.
 */
const formatDate = (value: string, timeZone?: string) => {
  const moment = getZonedMoment(timeZone, new Date(value));
  return { date: moment.date, time: moment.time };
};

const statusMap: Record<string, ReservationDetails['status']> = {
  UPCOMING: 'upcoming',
  CHECKED_IN: 'checked_in',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  NO_SHOW: 'no_show',
  PENDING_PAYMENT: 'pending_payment',
};

/**
 * `ownerName`: nombre de quien consulta sus propias reservas. `/reservations/mine` no incluye al
 * cliente, así que sin él la tarjeta quedaba con el nombre en blanco al recargar la página.
 */
export function mapReservation(api: ApiReservation, ownerName = ''): ReservationDetails {
  const formatted = formatDate(api.inicio, api.restaurante?.zonaHoraria);
  const backendMethod = api.condiciones?.modalidad;
  const reservationMethod = (Object.keys(methodMap) as ReservationMethod[]).find(
    (method) => methodMap[method] === backendMethod,
  );
  return {
    id: api.id,
    restaurantId: api.restauranteId,
    restaurantName: api.restaurante?.nombre,
    floorId: '',
    tableId: api.mesas[0]?.mesaId ?? '',
    tableLabel: api.mesas.map((m) => m.mesa?.etiqueta).filter(Boolean).join(', ') || 'Asignada automáticamente',
    date: formatted.date,
    time: formatted.time,
    durationMinutes: api.duracionMin,
    guests: api.personas,
    customerName: api.cliente?.nombre ?? api.nombreInvitado ?? ownerName,
    status: statusMap[api.estado] ?? 'upcoming',
    reservationMethod,
  };
}

export const getMyReservations = (token: string) =>
  apiFetch<{ reservas: ApiReservation[] }>('/reservations/mine', { token });

export const getRestaurantReservations = (
  token: string,
  restaurantId: string,
  params: { date?: string; estado?: string; limit?: number } = {},
) => {
  const query = new URLSearchParams();
  if (params.date) query.set('date', params.date);
  if (params.estado) query.set('estado', params.estado);
  if (params.limit) query.set('limit', String(params.limit));
  const suffix = query.toString() ? `?${query.toString()}` : '';
  return apiFetch<{ reservas: StaffReservation[] }>(`/restaurants/${restaurantId}/reservations${suffix}`, { token });
};

export const getAvailability = (
  token: string,
  restaurantId: string,
  params: { date: string; time: string; duration: number; guests: number },
  signal?: AbortSignal,
) => {
  const query = new URLSearchParams({
    date: params.date,
    time: params.time,
    duration: String(params.duration),
    guests: String(params.guests),
  });
  return apiFetch<{ disponible: boolean; motivo: string | null; mesas: Array<{ id: string; areaId: string }> }>(
    `/restaurants/${restaurantId}/availability?${query.toString()}`,
    { token, signal },
  );
};

export const cancelReservation = (token: string, id: string) =>
  apiFetch<{ reserva: ApiReservation }>(`/reservations/${id}/cancel`, {
    method: 'POST',
    token,
    body: JSON.stringify({}),
  });

export const getReservation = (token: string, id: string) =>
  apiFetch<{ reserva: ApiReservation }>(`/reservations/${id}`, { token });

export const createWalkInReservation = (
  token: string,
  restaurantId: string,
  input: { nombre: string; personas: number; mesaIds: string[]; duracion?: number },
) => apiFetch<{ reserva: ApiReservation }>(`/restaurants/${restaurantId}/reservations`, {
  method: 'POST', token, body: JSON.stringify(input),
});

export const checkInReservation = (token: string, id: string) =>
  apiFetch<{ reserva: ApiReservation; llegadaTardia: boolean }>(`/reservations/${id}/check-in`, { method: 'POST', token });

export const completeReservation = (token: string, id: string) =>
  apiFetch<{ reserva: ApiReservation; reputacion: unknown }>(`/reservations/${id}/complete`, { method: 'POST', token });

export const markReservationNoShow = (token: string, id: string) =>
  apiFetch<{ reserva: ApiReservation; reputacion: unknown }>(`/reservations/${id}/noshow`, { method: 'POST', token });

export const cancelReservationAsStaff = (token: string, id: string, motivo: string) =>
  apiFetch<{ reserva: ApiReservation }>(`/reservations/${id}/cancel`, {
    method: 'POST', token, body: JSON.stringify({ motivo }),
  });

export const createReservation = (
  token: string,
  input: {
    restauranteId: string;
    modalidad: ReservationMethod;
    fecha: string;
    hora: string;
    duracion: number;
    personas: number;
    areaId?: string;
    mesaId?: string;
  },
) =>
  apiFetch<{ reserva: ApiReservation }>('/reservations', {
    method: 'POST',
    token,
    body: JSON.stringify({ ...input, modalidad: methodMap[input.modalidad] }),
  });
