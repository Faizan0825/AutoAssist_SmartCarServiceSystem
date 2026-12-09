'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Mail, PhoneCall } from 'lucide-react';
import { Field } from '@/components/auth/AuthShell';
import { fetchFromApi, postToApi } from '@/lib/api';
import { useConfig } from '@/lib/config';

const input = 'w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm';
const STATUS: Record<string, string> = { OPEN: 'Received', IN_REVIEW: 'We are working on it', RESOLVED: 'Solved', DISMISSED: 'Closed' };
const EMPTY = { subject: '', category: 'OTHER', description: '' };

export default function SupportPage() {
  const config = useConfig();
  const [tickets, setTickets] = useState<any[] | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const load = useCallback(() => fetchFromApi<any[]>('/complaints/my').then(setTickets).catch((err) => setError(err.message)), []);
  useEffect(() => {
    load();
  }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const ticket = await postToApi('/complaints', form);
      setForm(EMPTY);
      setNotice(`We have received your message. Your number is ${ticket.ticketNumber}.`);
      await load();
    } catch (err: any) {
      setError(err.message);
    }
    setBusy(false);
  };
  const set = (field: keyof typeof form) => (e: React.ChangeEvent<any>) => setForm((f) => ({ ...f, [field]: e.target.value }));

  return (
    <div className="max-w-2xl space-y-5">
      <h2 className="text-2xl font-bold text-slate-900">Help and support</h2>
      {(config?.supportPhone || config?.supportEmail) && (
        <div className="flex flex-wrap gap-3 text-sm font-semibold">
          {config.supportPhone && <a href={`tel:${config.supportPhone}`} className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white"><PhoneCall className="w-4 h-4 text-emerald-600" /> {config.supportPhone}</a>}
          {config.supportEmail && <a href={`mailto:${config.supportEmail}`} className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white"><Mail className="w-4 h-4 text-emerald-600" /> {config.supportEmail}</a>}
        </div>
      )}
      {error && <p role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</p>}
      {notice && <p role="status" className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">{notice}</p>}
      <form onSubmit={submit} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <h3 className="font-bold text-slate-900">Write to us</h3>
        <p className="text-sm text-slate-600">For a problem with a booking, open the booking and choose &ldquo;Report a problem&rdquo;.</p>
        <Field label="Title"><input required minLength={3} maxLength={150} value={form.subject} onChange={set('subject')} className={input} /></Field>
        <Field label="Topic">
          <select value={form.category} onChange={set('category')} className={input}>
            <option value="OTHER">Something else</option>
            <option value="PRICING">Price or payment</option>
            <option value="BEHAVIOR">Behaviour</option>
            <option value="SERVICE_QUALITY">Quality of a repair</option>
            <option value="ORDER_ISSUE">Spare part order</option>
          </select>
        </Field>
        <Field label="Message"><textarea required rows={4} minLength={5} maxLength={2000} value={form.description} onChange={set('description')} className={input} /></Field>
        <button disabled={busy} className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold disabled:opacity-50">Send</button>
      </form>
      {tickets && tickets.length > 0 && (
        <section className="space-y-3">
          <h3 className="font-bold text-slate-900">Your messages</h3>
          {tickets.map((t) => (
            <div key={t._id} className="bg-white rounded-2xl border border-slate-200 p-4 text-sm">
              <p className="flex justify-between gap-3"><strong className="text-slate-900">{t.subject}</strong><span className="text-slate-600 shrink-0">{STATUS[t.status] || t.status}</span></p>
              <p className="text-slate-600 mt-1">{t.description}</p>
              {t.adminNote && <p className="mt-2 p-3 rounded-xl bg-emerald-50 text-emerald-900">Our answer: {t.adminNote}</p>}
              <p className="text-xs text-slate-500 mt-2">{t.ticketNumber} · {new Date(t.createdAt).toLocaleDateString('en-PK')}</p>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
