import type { ReservationMethod } from '@/features/restaurants/types';

export type ReservationStatus = 'upcoming' | 'checked_in' | 'completed' | 'cancelled' | 'no_show' | 'pending_payment';
export type PaymentStatus = 'paid' | 'not-paid';

export interface ReservationDetails {
  id: string;
  restaurantId: string;
  /** Nombre del restaurante, para identificarlo en «Mis reservas» (puede faltar en copias antiguas). */
  restaurantName?: string;
  floorId: string;
  tableId: string;
  tableLabel: string;
  date: string;
  time: string;
  durationMinutes: number;
  guests: number;
  customerName: string;
  status: ReservationStatus;
  paymentStatus?: PaymentStatus;
  depositAmount?: number;
  reservationMethod?: ReservationMethod;
}

export interface ReservationDraft {
  restaurantId: string | null;
  floorId: string | null;
  selectedTableId: string | null;
  reservationMethod: ReservationMethod;
  selectedZone: string | null;
  date: string;
  time: string;
  guests: number;
  durationMinutes: number;
  preferences: string;
}

export interface ReservationsState {
  draft: ReservationDraft;
  reservations: ReservationDetails[];
}
