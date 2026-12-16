import { useEffect, useState } from 'react';
import { fetchFromApi } from './api';

export interface Category {
  key: string;
  name: string;
  icon?: string;
  symptoms: { en: string; ur?: string }[];
  isEmergency: boolean;
}

export interface AppConfig {
  categories: Category[];
  areas: { city: string; zone?: string; center: [number, number]; emergencyEnabled: boolean }[];
  serviceFee: number;
  commissionPercent: number;
  minOfferMinutes: number;
  maxOfferMinutes: number;
  customerCancelUntil: string;
  supportPhone?: string;
  supportEmail?: string;
  maintenanceMode: boolean;
  maintenanceMessage?: string;
  googleClientId: string | null;
  paymentMethods: { key: string; available: boolean }[];
  /** Days after a repair in which the customer can say the same fault came back. 0: no warranty. */
  warrantyDays?: number;
  [key: string]: any;
}

let loading: Promise<AppConfig> | null = null;

/** Settings that staff can change in the admin portal. Loaded once per visit. */
export function loadConfig(): Promise<AppConfig> {
  loading ??= fetchFromApi<AppConfig>('/config').catch((error) => {
    loading = null;
    throw error;
  });
  return loading;
}

export function useConfig(): AppConfig | null {
  const [config, setConfig] = useState<AppConfig | null>(null);
  useEffect(() => {
    loadConfig().then(setConfig).catch(() => {});
  }, []);
  return config;
}
