import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { downloadFile, fetchFromApi } from './api';
import { connectSocket } from './bidding';

/** Loads the page's data again when the server reports a change; bursts of events cause one load. */
export function useLiveReload(reload: () => unknown, events: string[] = ['request_updated', 'bid_accepted', 'verification_updated']) {
  const key = events.join(',');
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const socket = connectSocket();
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(() => reload(), 500);
    };
    for (const event of key.split(',')) socket.on(event, later);
    return () => {
      clearTimeout(timer);
      socket.disconnect();
    };
  }, [reload, key]);
}

export interface AdminMe {
  user: { id: string; name: string; email: string };
  adminRole: string;
  permissions: string[];
}
export const AdminContext = createContext<AdminMe | null>(null);

export function useAdmin() {
  const me = useContext(AdminContext)!;
  return { ...me, can: (permission: string) => me.permissions.includes(permission) };
}

export const ROLE_NAMES: Record<string, string> = {
  SUPER_ADMIN: 'Super Admin',
  OPERATIONS: 'Operations Manager',
  VERIFICATION: 'Verification Officer',
  FINANCE: 'Finance Officer',
  SUPPORT: 'Customer Support Officer',
  ANALYST: 'Read-only Analyst',
};
export const DOCUMENTS: Record<string, string> = {
  CNIC_FRONT: 'CNIC, front', CNIC_BACK: 'CNIC, back', WORKSHOP_PHOTO: 'Workshop photo', CNIC_SELFIE: 'Photo holding the CNIC at the workshop', CERTIFICATE: 'Certificate', OTHER: 'Other document',
};

export const VERIFICATION: Record<string, string> = {
  UNSUBMITTED: 'No application yet', PENDING: 'Waiting for a decision', VERIFIED: 'Verified', REJECTED: 'Sent back',
};
export const TICKET_STATUS: Record<string, string> = { OPEN: 'New', IN_REVIEW: 'In progress', RESOLVED: 'Solved', DISMISSED: 'Dismissed' };
export const TICKET_CATEGORY: Record<string, string> = {
  SERVICE_QUALITY: 'Quality of a repair', PRICING: 'Price or payment', BEHAVIOR: 'Behaviour', ORDER_ISSUE: 'Spare part order', OTHER: 'Something else',
};

export const dateTime = (value?: string) => (value ? new Date(value).toLocaleString('en-PK', { dateStyle: 'medium', timeStyle: 'short' }) : '–');
/** MECHANIC_APPROVED becomes "Mechanic approved". */
export const words = (value = '') => {
  const text = value.replace(/_/g, ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
};

export const toQuery = (filters: Record<string, unknown>) =>
  new URLSearchParams(Object.entries(filters).flatMap(([key, value]) => (value ? [[key, String(value)]] : []))).toString();

/** Loads data and can load it again. An answer to an older question never replaces a newer one. */
export function useData<T = any>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const latest = useRef(0);
  const reload = useCallback(async () => {
    if (!path) return;
    const id = ++latest.current;
    setLoading(true);
    try {
      const result = await fetchFromApi<T>(path);
      if (id !== latest.current) return;
      setData(result);
      setError('');
    } catch (err: any) {
      if (id === latest.current) setError(err.message);
    }
    if (id === latest.current) setLoading(false);
  }, [path]);
  useEffect(() => {
    reload();
  }, [reload]);
  return { data, error, loading, reload };
}

export async function exportTable(kind: string, format: 'csv' | 'xlsx', filters: Record<string, unknown>) {
  const blob = await downloadFile(`/admin/export/${kind}?${toQuery({ ...filters, page: '', format })}`);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `${kind}-${new Date().toISOString().slice(0, 10)}.${format}`;
  link.click();
  URL.revokeObjectURL(link.href);
}
