import { apiFetch } from './client';

export interface ReputationSummary { reputacion: number; nivel: 'ALTA' | 'MEDIA' | 'BAJA'; limites: { plataforma: number; restaurante: number; gratuitas: boolean }; activas: { plataforma: number; porRestaurante: Array<{ restauranteId: string; total: number }> }; rachaPagadas: number }
export interface ReputationMovement { id: string; tipo: string; delta: number; reputacionAntes: number; reputacionDespues: number; reservaId: string | null; createdAt: string }
export const getReputation = (token: string) => apiFetch<ReputationSummary>('/me/reputation', { token });
export const getReputationHistory = (token: string) => apiFetch<{ movimientos: ReputationMovement[] }>('/me/reputation/history', { token });
