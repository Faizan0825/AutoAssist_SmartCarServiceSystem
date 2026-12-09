import { fetchFromApi } from './api';

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: 'CUSTOMER' | 'MECHANIC' | 'ADMIN';
  [key: string]: any;
}

export const homeFor = (role?: string) =>
  role === 'ADMIN' ? '/admin' : role === 'MECHANIC' ? '/dashboard/mechanic' : '/dashboard/user';

export function saveSession(data: { token: string; refreshToken: string; user: SessionUser }) {
  localStorage.setItem('autoassist_token', data.token);
  localStorage.setItem('autoassist_refresh', data.refreshToken);
  localStorage.setItem('autoassist_user', JSON.stringify(data.user));
}

export function currentUser(): SessionUser | null {
  if (typeof window === 'undefined' || !localStorage.getItem('autoassist_token')) return null;
  try {
    return JSON.parse(localStorage.getItem('autoassist_user') || 'null');
  } catch {
    return null;
  }
}

/** Ends the session on the server too, so a copied token stops working. */
export async function signOut(goTo = '/signin') {
  const refreshToken = localStorage.getItem('autoassist_refresh');
  await fetchFromApi('/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken }) }).catch(() => {});
  for (const key of ['autoassist_token', 'autoassist_refresh', 'autoassist_user']) localStorage.removeItem(key);
  window.location.href = goTo;
}
