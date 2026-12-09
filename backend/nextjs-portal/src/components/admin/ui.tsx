'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { exportTable } from '@/lib/admin';

export const input = 'px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white w-full';
export const primary = 'px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50';
export const secondary = 'px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold disabled:opacity-50';
export const danger = 'px-4 py-2 rounded-lg border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 text-sm font-semibold disabled:opacity-50';

export const Alert = ({ children }: { children: React.ReactNode }) =>
  children ? <p role="alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">{children}</p> : null;
export const Notice = ({ children }: { children: React.ReactNode }) =>
  children ? <p role="status" className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">{children}</p> : null;

export function Page({ title, text, actions, children }: { title: string; text?: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
          {text && <p className="text-sm text-slate-600 mt-1">{text}</p>}
        </div>
        <div className="flex flex-wrap gap-2">{actions}</div>
      </div>
      {children}
    </div>
  );
}

export const Card = ({ title, children, className = '' }: { title?: string; children: React.ReactNode; className?: string }) => (
  <section className={`bg-white rounded-xl border border-slate-200 p-5 min-w-0 ${className}`}>
    {title && <h2 className="font-semibold text-slate-900 mb-3">{title}</h2>}
    {children}
  </section>
);

export const Badge = ({ tone = 'grey', children }: { tone?: 'green' | 'amber' | 'red' | 'blue' | 'grey'; children: React.ReactNode }) => (
  <span
    className={`inline-block text-xs font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${
      { green: 'bg-emerald-100 text-emerald-800', amber: 'bg-amber-100 text-amber-900', red: 'bg-rose-100 text-rose-800', blue: 'bg-sky-100 text-sky-800', grey: 'bg-slate-100 text-slate-700' }[tone]
    }`}
  >
    {children}
  </span>
);

export const Facts = ({ rows }: { rows: [string, React.ReactNode][] }) => (
  <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
    {rows.filter(([, value]) => value !== undefined && value !== null && value !== '').map(([label, value]) => (
      <div key={label} className="min-w-0">
        <dt className="text-slate-500">{label}</dt>
        <dd className="text-slate-900 break-words">{value}</dd>
      </div>
    ))}
  </dl>
);

export interface Column {
  label: string;
  cell: (row: any) => React.ReactNode;
  right?: boolean;
}

/** A table with loading, empty and error states and page numbers. */
export function Table({ columns, list, onPage, empty = 'Nothing found' }: {
  columns: Column[];
  list: { data: any; error?: string; loading?: boolean };
  onPage?: (page: number) => void;
  empty?: string;
}) {
  const rows: any[] | undefined = Array.isArray(list.data) ? list.data : list.data?.items;
  if (list.error) return <Alert>{list.error}</Alert>;
  if (!rows) return <div className="h-64 rounded-xl bg-slate-200 animate-pulse" />;
  return (
    <div className={`bg-white rounded-xl border border-slate-200 ${list.loading ? 'opacity-60' : ''}`}>
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead>
            <tr className="border-b border-slate-200 text-slate-600">
              {columns.map((column) => <th key={column.label} scope="col" className={`px-4 py-3 font-semibold whitespace-nowrap ${column.right ? 'text-right' : ''}`}>{column.label}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => (
              <tr key={row._id} className="hover:bg-slate-50">
                {columns.map((column) => <td key={column.label} className={`px-4 py-3 align-top ${column.right ? 'text-right tabular-nums whitespace-nowrap' : ''}`}>{column.cell(row)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && <p className="p-10 text-center text-sm text-slate-500">{empty}</p>}
      {onPage && list.data?.total !== undefined && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-slate-200 text-sm text-slate-600">
          <span>{list.data.total} in total</span>
          {list.data.pages > 1 && (
            <span className="flex items-center gap-2">
              <button type="button" disabled={list.data.page <= 1} onClick={() => onPage(list.data.page - 1)} className={secondary}>Back</button>
              {list.data.page} of {list.data.pages}
              <button type="button" disabled={list.data.page >= list.data.pages} onClick={() => onPage(list.data.page + 1)} className={secondary}>Next</button>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

const PRESETS: [string, number][] = [['Last 7 days', 7], ['Last 30 days', 30], ['Last 90 days', 90], ['Last 12 months', 365]];
const dayAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });

export function DateRange({ from, to, onChange, all = true }: { from: string; to: string; onChange: (range: { from: string; to: string }) => void; all?: boolean }) {
  const preset = PRESETS.find(([, days]) => from === dayAgo(days - 1) && to === dayAgo(0))?.[0] || (from || to ? 'own' : all ? '' : 'Last 30 days');
  return (
    <div className="flex flex-wrap gap-2">
      <select
        aria-label="Period"
        value={preset}
        onChange={(e) => {
          const days = PRESETS.find(([label]) => label === e.target.value)?.[1];
          onChange(days ? { from: dayAgo(days - 1), to: dayAgo(0) } : e.target.value === 'own' ? { from: from || dayAgo(29), to: dayAgo(1) } : { from: '', to: '' });
        }}
        className={`${input} w-auto`}
      >
        {all && <option value="">All time</option>}
        {PRESETS.map(([label]) => <option key={label}>{label}</option>)}
        <option value="own">Choose dates</option>
      </select>
      {preset === 'own' && (
        <>
          <input type="date" aria-label="From" value={from} max={to || undefined} onChange={(e) => onChange({ from: e.target.value, to })} className={`${input} w-auto`} />
          <input type="date" aria-label="To" value={to} min={from || undefined} onChange={(e) => onChange({ from, to: e.target.value })} className={`${input} w-auto`} />
        </>
      )}
    </div>
  );
}

export interface Filters {
  q: string;
  status: string;
  from: string;
  to: string;
  page: number;
  [key: string]: string | number;
}
export const NO_FILTERS: Filters = { q: '', status: '', from: '', to: '', page: 1 };

/** Search, status and period in one row, with the export buttons. */
export function FilterBar({ filters, onChange, statuses, exportKind, children }: {
  filters: Filters;
  onChange: (filters: Filters) => void;
  statuses: [string, string][];
  exportKind?: string;
  children?: React.ReactNode;
}) {
  const [text, setText] = useState(filters.q);
  const [error, setError] = useState('');
  const state = useRef({ filters, onChange });
  state.current = { filters, onChange };
  useEffect(() => {
    if (text === state.current.filters.q) return;
    const timer = setTimeout(() => state.current.onChange({ ...state.current.filters, q: text, page: 1 }), 350);
    return () => clearTimeout(timer);
  }, [text]);
  const save = (format: 'csv' | 'xlsx') => exportTable(exportKind!, format, filters).then(() => setError(''), (err) => setError(err.message));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2 items-center">
        <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search" aria-label="Search" className={`${input} max-w-xs`} />
        <select aria-label="Status" value={filters.status} onChange={(e) => onChange({ ...filters, status: e.target.value, page: 1 })} className={`${input} w-auto`}>
          <option value="">All</option>
          {statuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <DateRange from={filters.from} to={filters.to} onChange={(range) => onChange({ ...filters, ...range, page: 1 })} />
        {children}
        {exportKind && (
          <span className="ml-auto flex gap-2">
            {(['csv', 'xlsx'] as const).map((format) => (
              <button key={format} type="button" onClick={() => save(format)} className={`${secondary} flex items-center gap-1.5`}>
                <Download className="w-4 h-4" /> {format === 'csv' ? 'CSV' : 'Excel'}
              </button>
            ))}
          </span>
        )}
      </div>
      <Alert>{error}</Alert>
    </div>
  );
}

export interface Question {
  title: string;
  text?: string;
  button: string;
  isDanger?: boolean;
  /** Without a reason field when false. */
  reason?: boolean | 'optional';
  amount?: number;
  run: (reason: string, amount: number) => Promise<unknown>;
}

/** Asks before something important happens. Reasons go into the audit log. */
export function Ask({ question, onClose, onDone }: { question: Question | null; onClose: () => void; onDone: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState('');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!question) return dialog.current?.close();
    setReason('');
    setError('');
    setAmount(String(question.amount || ''));
    dialog.current?.showModal();
  }, [question]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await question!.run(reason.trim(), Number(amount));
      onClose();
      onDone();
    } catch (err: any) {
      setError(err.message);
    }
    setBusy(false);
  };

  return (
    <dialog ref={dialog} onClose={onClose} className="rounded-xl p-0 w-full max-w-md backdrop:bg-slate-900/50">
      {question && (
        <form onSubmit={submit} className="p-6 space-y-4">
          <h2 className="text-lg font-bold text-slate-900">{question.title}</h2>
          {question.text && <p className="text-sm text-slate-600">{question.text}</p>}
          {question.amount !== undefined && (
            <label className="block text-sm font-semibold text-slate-700">Amount in rupees
              <input type="number" required min={1} max={question.amount} value={amount} onChange={(e) => setAmount(e.target.value)} className={`${input} mt-1`} />
            </label>
          )}
          {question.reason !== false && (
            <label className="block text-sm font-semibold text-slate-700">Reason{question.reason === 'optional' && ' (optional)'}
              <textarea required={question.reason !== 'optional'} minLength={5} maxLength={500} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} className={`${input} mt-1`} />
            </label>
          )}
          <Alert>{error}</Alert>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className={secondary}>Back</button>
            <button disabled={busy} className={question.isDanger ? danger : primary}>{question.button}</button>
          </div>
        </form>
      )}
    </dialog>
  );
}
