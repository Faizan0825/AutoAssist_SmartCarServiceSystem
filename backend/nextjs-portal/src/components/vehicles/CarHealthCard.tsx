'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, CheckCircle2, CircleHelp, Clock, HeartPulse } from 'lucide-react';
import { fetchFromApi, postToApi } from '@/lib/api';
import { useLanguage } from '@/lib/i18n';

const STATUS: Record<string, { label: string; style: string; icon: React.ElementType }> = {
  OVERDUE: { label: 'Overdue', style: 'bg-rose-50 text-rose-800 border-rose-200', icon: AlertTriangle },
  DUE_SOON: { label: 'Due soon', style: 'bg-amber-50 text-amber-800 border-amber-200', icon: Clock },
  OK: { label: 'Fine', style: 'bg-emerald-50 text-emerald-800 border-emerald-200', icon: CheckCircle2 },
  UNKNOWN: { label: 'Not known', style: 'bg-slate-50 text-slate-600 border-slate-200', icon: CircleHelp },
};

const scoreColor = (score: number) => (score >= 80 ? 'text-emerald-700' : score >= 50 ? 'text-amber-700' : 'text-rose-700');
const date = (value?: string | null) => (value ? new Date(value).toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const today = () => new Date().toISOString().slice(0, 10);

/** A car's health score and its regular services. The owner can note a service done elsewhere or book one. */
export function CarHealthCard({ vehicleId, onMileage }: { vehicleId: string; onMileage?: (mileage: number) => void }) {
  const { language } = useLanguage();
  const [health, setHealth] = useState<any>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [entry, setEntry] = useState({ doneAt: today(), mileage: '' });
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    fetchFromApi<any>(`/vehicles/${vehicleId}/health`).then(setHealth).catch((err) => setError(err.message));
  }, [vehicleId]);
  useEffect(load, [load]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const next = await postToApi(`/vehicles/${vehicleId}/maintenance`, { item: editing, doneAt: entry.doneAt, ...(entry.mileage && { mileage: Number(entry.mileage) }) });
      setHealth(next);
      onMileage?.(next.mileage);
      setEditing(null);
    } catch (err: any) {
      setError(err.message);
    }
    setBusy(false);
  };

  if (!health) return error ? <p role="alert" className="text-xs text-rose-700">{error}</p> : <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />;

  return (
    <section className="border-t border-slate-100 pt-4 space-y-3" aria-label="Car health">
      <div className="flex items-center justify-between gap-3">
        <h5 className="font-semibold text-slate-800 flex items-center gap-1.5">
          <HeartPulse className="w-4 h-4 text-rose-500" aria-hidden /> Car health
        </h5>
        <p className={`text-2xl font-extrabold tabular-nums ${scoreColor(health.score)}`} translate="no">
          {health.score}
          <span className="text-sm font-semibold text-slate-400">/100</span>
        </p>
      </div>
      {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}
      <ul className="space-y-2">
        {health.items.map((item: any) => {
          const { label, style, icon: Icon } = STATUS[item.status];
          return (
            <li key={item.item} className="rounded-lg border border-slate-100 p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-800">{language === 'ur' ? item.nameUr : item.name}</p>
                  <p className="text-xs text-slate-500">
                    {item.lastDoneAt ? (
                      <>
                        Last: {date(item.lastDoneAt)}
                        {item.lastMileage != null && ` · ${item.lastMileage.toLocaleString('en-PK')} km`}
                        {item.dueAt && ` · Next: ${date(item.dueAt)}`}
                        {item.dueMileage != null && ` / ${item.dueMileage.toLocaleString('en-PK')} km`}
                      </>
                    ) : (
                      'When was this last done?'
                    )}
                  </p>
                </div>
                <span className={`shrink-0 inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${style}`}>
                  <Icon className="w-3.5 h-3.5" aria-hidden /> {label}
                </span>
              </div>
              <div className="flex gap-3 text-xs font-semibold">
                {(item.status === 'OVERDUE' || item.status === 'DUE_SOON') && (
                  <Link href={`/dashboard/user?request=new&vehicle=${vehicleId}&category=${item.category}`} className="text-emerald-700 hover:underline">
                    Book a mechanic
                  </Link>
                )}
                <button type="button" onClick={() => { setEditing(editing === item.item ? null : item.item); setEntry({ doneAt: today(), mileage: health.mileage ? String(health.mileage) : '' }); }} className="text-slate-600 hover:underline">
                  I had this done
                </button>
              </div>
              {editing === item.item && (
                <form onSubmit={save} className="flex flex-wrap items-end gap-2 text-xs">
                  <label className="flex flex-col gap-1">
                    Date
                    <input type="date" required max={today()} value={entry.doneAt} onChange={(e) => setEntry({ ...entry, doneAt: e.target.value })} className="px-2 py-1.5 border border-slate-300 rounded-lg" />
                  </label>
                  <label className="flex flex-col gap-1">
                    Reading (km)
                    <input type="number" min={0} value={entry.mileage} onChange={(e) => setEntry({ ...entry, mileage: e.target.value })} className="w-28 px-2 py-1.5 border border-slate-300 rounded-lg" />
                  </label>
                  <button disabled={busy} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold disabled:opacity-50">Save</button>
                </form>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
