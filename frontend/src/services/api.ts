import type { HealthResponse } from '../types/api';

export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  let response: Response;

  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error;
    }
    throw new ApiError('Unable to connect to the Ecomfy Connect API.');
  }

  if (!response.ok) {
    let message = `Request failed with status ${response.status}.`;

    try {
      const payload = (await response.json()) as { message?: string | string[] };
      if (Array.isArray(payload.message)) {
        message = payload.message.join(' ');
      } else if (payload.message) {
        message = payload.message;
      }
    } catch {
      // Keep the status-based fallback when the response is not JSON.
    }

    throw new ApiError(message, response.status);
  }

  return (await response.json()) as T;
}

export async function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  let response: Response;

  try {
    response = await fetch(`${API_URL}/health`, { signal });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw error;
    }
    throw new ApiError('Unable to connect to the Ecomfy Connect API.');
  }

  let payload: unknown;

  try {
    payload = await response.json();
  } catch {
    throw new ApiError('The health endpoint returned an invalid response.', response.status);
  }

  if (
    response.status === 200 &&
    isHealthResponse(payload, 'ok', 'connected')
  ) {
    return payload;
  }

  if (
    response.status === 503 &&
    isHealthResponse(payload, 'error', 'disconnected')
  ) {
    return payload;
  }

  throw new ApiError('The health endpoint returned an unexpected response.', response.status);
}

function isHealthResponse(
  value: unknown,
  status: HealthResponse['status'],
  database: HealthResponse['database'],
): value is HealthResponse {
  return (
    typeof value === 'object' &&
    value !== null &&
    'status' in value &&
    value.status === status &&
    'database' in value &&
    value.database === database
  );
}
