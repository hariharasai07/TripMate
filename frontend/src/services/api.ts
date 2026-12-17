const API_BASE = import.meta.env.VITE_API_URL ?? '';
const TOKEN_KEY = 'tripmate_admin_token';

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setAuthToken(token: string | null) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;
  isNetworkError: boolean;

  constructor(message: string, status = 0, code = 'ERROR', details?: unknown, isNetworkError = false) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
    this.isNetworkError = isNetworkError;
  }
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  const headers = new Headers(options.headers ?? {});
  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      'Unable to connect. Please check your internet connection.',
      0,
      'NETWORK_ERROR',
      undefined,
      true
    );
  }

  if (response.status === 401) {
    setAuthToken(null);
    window.dispatchEvent(new CustomEvent('tripmate:unauthorized'));
  }

  if (!response.ok) {
    let body: { error?: string; code?: string; details?: unknown } = {};
    try {
      body = await response.json();
    } catch {
      // ignore non-json error
    }
    throw new ApiError(
      body.error ?? `Request failed (${response.status})`,
      response.status,
      body.code ?? 'HTTP_ERROR',
      body.details,
      false
    );
  }

  return response.json() as Promise<T>;
}

export async function apiDownloadBlob(path: string): Promise<Blob> {
  const token = getAuthToken();
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { headers });
  if (!res.ok) {
    throw new ApiError('Failed to download report', res.status, 'DOWNLOAD_ERROR');
  }
  return res.blob();
}
