const API_URL = (import.meta.env.VITE_API_URL ?? 'https://sdreservas-api-1.onrender.com/api/v1').replace(/\/$/, '');
export const API_UNAUTHORIZED_EVENT = 'sdreservas:unauthorized';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
    readonly details?: Array<{ campo?: string; mensaje?: string }>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * Texto para mostrar al usuario. En errores de validación la API pone un mensaje
 * genérico («Revisa los datos ingresados») y el motivo real en `details`; aquí se unen.
 */
export function describeApiError(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback;
  const details = [...new Set((error.details ?? []).map((detail) => detail.mensaje).filter(Boolean))];
  return details.length > 0 ? `${error.message}: ${details.join('; ')}.` : error.message;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { token?: string | null } = {},
): Promise<T> {
  const { token, ...request } = options;
  const headers = new Headers(request.headers);
  if (typeof request.body === 'string' && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, { ...request, headers });
  } catch {
    throw new ApiError('No pudimos conectarnos. Revisa tu conexión a internet e inténtalo de nuevo.', 0);
  }
  const body = (await response.json().catch(() => null)) as
    | { error?: { code?: string; message?: string; details?: Array<{ campo?: string; mensaje?: string }> } }
    | T
    | null;

  if (!response.ok) {
    const error = body && typeof body === 'object' && 'error' in body ? body.error : undefined;
    if (response.status === 401 && token && typeof window !== 'undefined') {
      window.dispatchEvent(new Event(API_UNAUTHORIZED_EVENT));
    }
    throw new ApiError(error?.message ?? 'No se pudo completar la acción. Inténtalo de nuevo.', response.status, error?.code, error?.details);
  }

  return body as T;
}
