import type { ApiErrorBody } from '@/types';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL ?? '').replace(/\/+$/, '');
let csrfRequest: Promise<string> | null = null;
let refreshRequest: Promise<boolean> | null = null;
let inMemoryCsrfToken: string | undefined;

function buildApiUrl(path: string): string {
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return `${API_BASE_URL}${path}`;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: Array<{ path: string; message: string }>;

  constructor(status: number, message: string, code?: string, details?: Array<{ path: string; message: string }>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    if (details) this.details = details;
  }
}

function readCookie(name: string): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split('=').slice(1).join('=')) : undefined;
}

export function clearCsrfToken(): void {
  inMemoryCsrfToken = undefined;
}

export async function ensureCsrfToken(force = false): Promise<string> {
  if (force) {
    inMemoryCsrfToken = undefined;
  } else {
    const existing = readCookie('ledgerly_csrf') ?? inMemoryCsrfToken;
    if (existing) {
      inMemoryCsrfToken = existing;
      return existing;
    }
  }

  if (!csrfRequest) {
    csrfRequest = fetch(buildApiUrl('/api/auth/csrf'), {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    })
      .then(async (response) => {
        if (!response.ok) throw new ApiError(response.status, 'Could not start a secure session');
        const data = (await response.json()) as { token: string };
        inMemoryCsrfToken = data.token;
        return data.token;
      })
      .finally(() => {
        csrfRequest = null;
      });
  }

  return csrfRequest;
}

async function parseError(response: Response): Promise<ApiError> {
  let body: ApiErrorBody | undefined;
  try {
    body = (await response.json()) as ApiErrorBody;
  } catch {
    body = undefined;
  }
  return new ApiError(
    response.status,
    body?.message || 'Something went wrong. Please try again.',
    body?.code,
    body?.details,
  );
}

async function refreshSession(): Promise<boolean> {
  if (!refreshRequest) {
    refreshRequest = (async () => {
      const csrf = await ensureCsrfToken(true);
      try {
        const response = await fetch(buildApiUrl('/api/auth/refresh'), {
          method: 'POST',
          credentials: 'include',
          headers: { 'x-csrf-token': csrf },
        });
        return response.ok;
      } finally {
        inMemoryCsrfToken = undefined;
      }
    })().finally(() => {
      refreshRequest = null;
    });
  }
  return refreshRequest;
}

export interface ApiOptions {
  method?: string;
  body?: unknown;
  signal?: AbortSignal;
  authRetry?: boolean;
  csrfRetry?: boolean;
}

export async function apiRaw(path: string, options: ApiOptions = {}): Promise<Response> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = { Accept: 'application/json' };

  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (!SAFE_METHODS.has(method)) headers['X-CSRF-Token'] = await ensureCsrfToken();

  const response = await fetch(buildApiUrl(path), {
    method,
    credentials: 'include',
    headers,
    cache: 'no-store',
    signal: options.signal,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });

  if (response.status === 401 && options.authRetry !== false) {
    const refreshed = await refreshSession();
    if (refreshed) {
      return apiRaw(path, { ...options, authRetry: false });
    }
    clearCsrfToken();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('ledgerly:session-expired'));
    }
  }

  if (response.status === 403 && options.csrfRetry !== false) {
    const error = await parseError(response.clone());
    if (error.code === 'CSRF_INVALID') {
      await ensureCsrfToken(true);
      return apiRaw(path, { ...options, csrfRetry: false });
    }
  }

  return response;
}

export async function apiFetch<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const response = await apiRaw(path, options);
  if (!response.ok) throw await parseError(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export async function downloadInvoicePdf(invoiceId: string, invoiceNumber: string): Promise<void> {
  const response = await apiRaw(`/api/invoices/${invoiceId}/pdf`);
  if (!response.ok) throw await parseError(response);
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${invoiceNumber}.pdf`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
