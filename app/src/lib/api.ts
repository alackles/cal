/**
 * The one way the app talks to the backend.
 *
 * On the web the app is served by the API process itself, so `/api` on the
 * same origin just works. For the Metro dev server (or a phone), set
 * EXPO_PUBLIC_API_URL, e.g. http://127.0.0.1:8000/api.
 */
import { getToken } from './token';

const BASE = (process.env.EXPO_PUBLIC_API_URL ?? '/api').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(
    public status: number,
    public detail: unknown,
  ) {
    super(ApiError.describe(status, detail));
  }

  /** FastAPI errors are either a string or a list of {msg} objects. */
  static describe(status: number, detail: unknown): string {
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail)) {
      return detail.map((d) => (d && typeof d === 'object' && 'msg' in d ? String(d.msg) : String(d))).join('; ');
    }
    return `Request failed (${status})`;
  }
}

let onUnauthorized: (() => void) | null = null;

/** Called on any 401, so an expired login sends you back to the login screen. */
export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn;
}

type Options = {
  method?: string;
  json?: unknown;
  form?: Record<string, string>;
  query?: Record<string, string | undefined>;
};

export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const headers: Record<string, string> = {};
  let body: string | undefined;
  if (opts.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.json);
  } else if (opts.form) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    body = new URLSearchParams(opts.form).toString();
  }
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let url = BASE + path;
  if (opts.query) {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(opts.query)) if (v !== undefined) q.append(k, v);
    url += `?${q.toString()}`;
  }

  const res = await fetch(url, { method: opts.method ?? (body ? 'POST' : 'GET'), headers, body });
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  const data = text ? JSON.parse(text) : undefined;
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized?.();
    throw new ApiError(res.status, data?.detail);
  }
  return data as T;
}
