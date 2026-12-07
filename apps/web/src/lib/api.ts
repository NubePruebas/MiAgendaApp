import type { ApiErrorBody } from "@miagendaapp/shared";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    signal,
    credentials: "include",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (!response.ok) {
    let message = `El servidor respondió ${response.status}.`;
    try {
      const data = (await response.json()) as ApiErrorBody;
      if (data.error) message = data.error;
    } catch {
      // Respuesta sin JSON: se queda el mensaje genérico.
    }
    throw new ApiError(response.status, message);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const api = {
  get: <T>(path: string, signal?: AbortSignal) => request<T>("GET", path, undefined, signal),
  post: <T = void>(path: string, body: unknown = {}) => request<T>("POST", path, body),
  patch: <T = void>(path: string, body: unknown) => request<T>("PATCH", path, body),
  put: <T = void>(path: string, body: unknown) => request<T>("PUT", path, body),
  delete: <T = void>(path: string, body?: unknown) => request<T>("DELETE", path, body),
};

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Algo salió mal.";
}
