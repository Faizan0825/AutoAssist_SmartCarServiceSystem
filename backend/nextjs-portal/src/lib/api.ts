export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

let refreshInFlight: Promise<boolean> | null = null;

async function requestNewTokens(): Promise<boolean> {
  const refreshToken = localStorage.getItem('autoassist_refresh');
  if (!refreshToken) return false;

  const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  });
  if (!response.ok) {
    // Refresh tokens work once: another tab may have just renewed the session
    const current = localStorage.getItem('autoassist_refresh');
    return !!current && current !== refreshToken;
  }

  const { data } = await response.json();
  localStorage.setItem('autoassist_token', data.token);
  localStorage.setItem('autoassist_refresh', data.refreshToken);
  return true;
}

/** Renews the 15-minute access token. Simultaneous callers share one request. */
export function refreshSession(): Promise<boolean> {
  refreshInFlight ??= requestNewTokens()
    .catch(() => false)
    .finally(() => {
      refreshInFlight = null;
    });
  return refreshInFlight;
}

/** Renews the access token if it has expired or will expire within five minutes. */
export async function ensureFreshSession(): Promise<void> {
  try {
    const payload = localStorage.getItem('autoassist_token')!.split('.')[1];
    const { exp } = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    if (exp * 1000 - Date.now() > 5 * 60 * 1000) return;
  } catch {}
  await refreshSession();
}

export async function fetchFromApi<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const send = () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('autoassist_token') : null;
    return fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
  };

  let response = await send();
  if (response.status === 401 && typeof window !== 'undefined' && (await refreshSession())) {
    response = await send();
  }

  const json = await response.json();
  if (!response.ok) {
    throw new Error(
      response.status === 401 ? 'Your session has ended. Please sign in again.' : json.message || 'API request failed'
    );
  }

  return json.data;
}
