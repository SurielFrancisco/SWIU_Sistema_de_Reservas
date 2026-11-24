import { apiFetch } from './client';

export interface ApiUser {
  id: string;
  email: string;
  nombre: string;
  rol: 'CLIENTE' | 'ADMIN' | 'RECEPCIONISTA' | 'MESERO';
}

interface AuthResponse {
  token: string;
  user: ApiUser;
}

export const login = (email: string, password: string) =>
  apiFetch<AuthResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });

export const register = (nombre: string, email: string, password: string) =>
  apiFetch<AuthResponse>('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ nombre, email, password }),
  });

export const registerAdmin = (nombre: string, email: string, password: string) =>
  apiFetch<AuthResponse>('/auth/register-admin', {
    method: 'POST',
    body: JSON.stringify({ nombre, email, password }),
  });

export const getCurrentUser = (token: string) =>
  apiFetch<{ user: ApiUser }>('/auth/me', { token });

export const updateCurrentUser = (token: string, input: { nombre?: string; email?: string; password?: string; passwordActual?: string }) =>
  apiFetch<{ user: ApiUser }>('/auth/me', {
    method: 'PATCH',
    token,
    body: JSON.stringify(input),
  });
