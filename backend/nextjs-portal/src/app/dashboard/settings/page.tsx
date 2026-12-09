'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { PasswordInput } from '@/components/auth/PasswordInput';
import { Field } from '@/components/auth/AuthShell';
import { PrivateFile } from '@/components/PrivateFile';
import { fetchFromApi, postToApi, uploadFile } from '@/lib/api';
import { useConfig } from '@/lib/config';

const card = 'bg-white rounded-2xl border border-slate-200 p-5 space-y-4';
const input = 'w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm';
const button = 'px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold disabled:opacity-50';
const MUTABLE = [['NEW_REQUEST', 'New jobs', true], ['CHAT_MESSAGE', 'Chat messages', false], ['ANNOUNCEMENT', 'News from AutoAssist', false]] as const;

export default function SettingsPage() {
  const config = useConfig();
  const [profile, setProfile] = useState<any>(null);
  const [form, setForm] = useState<any>({});
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' });
  const [deletePassword, setDeletePassword] = useState('');
  const [code, setCode] = useState<{ channel: string; value: string; devCode?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    const me = await fetchFromApi<any>('/auth/profile');
    setProfile(me);
    setForm({ name: me.name, phone: me.phone, address: me.address || '', bio: me.bio || '', workshopName: me.workshopName || '', serviceRadiusKm: me.serviceRadiusKm || 25, serviceCategories: me.serviceCategories || [] });
    localStorage.setItem('autoassist_user', JSON.stringify(me));
  }, []);
  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, [load]);

  const run = async (action: () => Promise<unknown>, message: string) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
      setNotice(message);
      await load();
    } catch (err: any) {
      setError(err.message);
      window.scrollTo({ top: 0 });
    }
    setBusy(false);
  };
  const save = (data: Record<string, unknown>, message = 'Saved') => run(() => postToApi('/auth/profile', data, 'PATCH'), message);
  const set = (field: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f: any) => ({ ...f, [field]: e.target.value }));

  if (!profile) return error ? <p role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</p> : <div className="h-64 bg-slate-100 rounded-2xl animate-pulse" />;
  const isMechanic = profile.role === 'MECHANIC';
  const muted: string[] = profile.mutedNotifications || [];

  return (
    <div className="max-w-2xl space-y-5">
      <h2 className="text-2xl font-bold text-slate-900">Settings</h2>
      {error && <p role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</p>}
      {notice && <p role="status" className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">{notice}</p>}

      <form
        className={card}
        onSubmit={(e) => {
          e.preventDefault();
          const { name, phone, address, ...work } = form;
          save({ name, phone, address, ...(isMechanic && { ...work, serviceRadiusKm: Number(work.serviceRadiusKm) }) });
        }}
      >
        <h3 className="font-bold text-slate-900">Profile</h3>
        <div className="flex items-center gap-4">
          {profile.avatarId ? <PrivateFile key={profile.avatarId} id={profile.avatarId} label="Your photo" className="w-16 h-16" /> : <span className="w-16 h-16 rounded-xl bg-slate-100" />}
          <label className="text-sm font-semibold text-emerald-700 underline cursor-pointer">
            Change photo
            <input
              type="file"
              accept="image/jpeg,image/png"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) run(async () => postToApi('/auth/profile', { avatarId: await uploadFile(file, 'AVATAR') }, 'PATCH'), 'Photo changed');
              }}
            />
          </label>
        </div>
        <Field label="Name"><input required minLength={2} value={form.name} onChange={set('name')} className={input} /></Field>
        <Field label="Mobile number"><input required type="tel" value={form.phone} onChange={set('phone')} className={input} /></Field>
        <Field label="Address"><input maxLength={250} value={form.address} onChange={set('address')} className={input} /></Field>
        {isMechanic && (
          <>
            <Field label="Workshop name"><input maxLength={100} value={form.workshopName} onChange={set('workshopName')} className={input} /></Field>
            <Field label="Distance you travel (km)"><input type="number" min={1} max={100} value={form.serviceRadiusKm} onChange={set('serviceRadiusKm')} className={input} /></Field>
            <Field label="About you"><textarea rows={2} maxLength={500} value={form.bio} onChange={set('bio')} className={input} /></Field>
            <div className="flex flex-wrap gap-2">
              {config?.categories.map((c) => {
                const on = form.serviceCategories.includes(c.key);
                return (
                  <button key={c.key} type="button" aria-pressed={on} onClick={() => setForm((f: any) => ({ ...f, serviceCategories: on ? f.serviceCategories.filter((k: string) => k !== c.key) : [...f.serviceCategories, c.key] }))} className={`px-3 py-1.5 rounded-full border text-sm ${on ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-slate-300 text-slate-700'}`}>
                    {c.name}
                  </button>
                );
              })}
            </div>
          </>
        )}
        <button disabled={busy} className={button}>Save</button>
      </form>

      <section className={card}>
        <h3 className="font-bold text-slate-900">Confirm your contact details</h3>
        {([['EMAIL', profile.email, profile.emailVerified, config?.emailCodes], ['SMS', profile.phone, profile.phoneVerified, config?.smsCodes]] as const).map(([channel, value, verified, ready]) => (
          <div key={channel} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-slate-700">{value}</span>
            {verified ? (
              <span className="font-semibold text-emerald-700">Confirmed</span>
            ) : ready ? (
              <button type="button" disabled={busy} onClick={() => run(async () => { const sent = await postToApi('/auth/verification-code', { channel }); setCode({ channel, value: '', devCode: sent?.devCode }); }, 'We have sent you a code')} className="font-semibold text-emerald-700 underline">
                Send code
              </button>
            ) : (
              <span className="text-slate-500">Codes are not available yet</span>
            )}
          </div>
        ))}
        {code && (
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run(async () => { await postToApi('/auth/verify', { channel: code.channel, code: code.value }); setCode(null); }, 'Confirmed'); }}>
            <input required inputMode="numeric" pattern="\d{6}" maxLength={6} value={code.value} onChange={(e) => setCode({ ...code, value: e.target.value })} aria-label="Code" placeholder={code.devCode ? `Test code: ${code.devCode}` : '6 digits'} className={input} />
            <button disabled={busy} className={button}>Confirm</button>
          </form>
        )}
      </section>

      <section className={card}>
        <h3 className="font-bold text-slate-900">Notifications</h3>
        {MUTABLE.filter(([, , mechanicOnly]) => isMechanic || !mechanicOnly).map(([key, label]) => (
          <label key={key} className="flex items-center justify-between text-sm text-slate-700">
            {label}
            <input type="checkbox" checked={!muted.includes(key)} disabled={busy} onChange={(e) => save({ mutedNotifications: e.target.checked ? muted.filter((m) => m !== key) : [...muted, key] })} className="w-5 h-5" />
          </label>
        ))}
        <p className="text-xs text-slate-500">You always get messages about your bookings, payments and account.</p>
      </section>

      <form className={card} onSubmit={(e) => { e.preventDefault(); run(async () => { await postToApi('/auth/change-password', passwords); setPasswords({ currentPassword: '', newPassword: '' }); }, 'Your password was changed. Other devices are signed out.'); }}>
        <h3 className="font-bold text-slate-900">Password</h3>
        <Field label="Current password"><PasswordInput required={false} autoComplete="current-password" value={passwords.currentPassword} onChange={(e) => setPasswords((p) => ({ ...p, currentPassword: e.target.value }))} /></Field>
        <Field label="New password, at least 8 characters"><PasswordInput minLength={8} autoComplete="new-password" value={passwords.newPassword} onChange={(e) => setPasswords((p) => ({ ...p, newPassword: e.target.value }))} /></Field>
        <button disabled={busy} className={button}>Change password</button>
      </form>

      <section className={card}>
        <h3 className="font-bold text-slate-900">Delete account</h3>
        {profile.deletionRequestedAt ? (
          <>
            <p className="text-sm text-slate-700">We received your request. Our team will delete your personal data soon.</p>
            <button type="button" disabled={busy} onClick={() => run(() => fetchFromApi('/auth/deletion', { method: 'DELETE' }), 'Your account stays')} className={button}>Keep my account</button>
          </>
        ) : (
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (confirm('Ask us to delete your account and personal data?')) run(() => postToApi('/auth/deletion', { password: deletePassword }), 'We have received your request'); }}>
            <Field label="Your password"><PasswordInput required={false} autoComplete="current-password" value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} /></Field>
            <button disabled={busy} className="px-5 py-2.5 rounded-xl border border-rose-300 text-rose-700 text-sm font-bold">Delete my account</button>
          </form>
        )}
      </section>
    </div>
  );
}
