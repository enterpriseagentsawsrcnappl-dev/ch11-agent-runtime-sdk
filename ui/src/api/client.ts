import type { ErrorEnvelope } from './types';

/** An error answered by the API. The body is {"code", "message"} (see app/main.py). */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, envelope: Partial<ErrorEnvelope>) {
    super(envelope.message ?? `Request failed with status ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.code = envelope.code ?? `http_${status}`;
  }
}

export function isForbidden(err: unknown): boolean {
  return err instanceof ApiError && err.status === 403;
}

/** Turns any thrown value into a readable line. */
export function formatApiError(err: unknown): string {
  if (err instanceof ApiError) return `${err.message} (${err.code})`;
  if (err instanceof Error) return err.message;
  return 'Unexpected error';
}

/** GET a JSON resource from the same origin. The Vite proxy forwards /v1, /health and /openapi.json. */
export async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(path, { headers: { Accept: 'application/json' } });
  const text = await res.text();
  const body: unknown = text ? safeJson(text) : null;
  if (!res.ok) {
    const env = body && typeof body === 'object' ? (body as Partial<ErrorEnvelope>) : {};
    throw new ApiError(res.status, env);
  }
  return body as T;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
