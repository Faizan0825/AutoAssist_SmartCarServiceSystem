'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Role, RoleChoice, TermsChoice } from '@/components/auth/AccountChoices';
import { authButton, authInput, AuthShell, Field } from '@/components/auth/AuthShell';
import { GoogleSignIn } from '@/components/auth/GoogleSignIn';
import { PasswordInput } from '@/components/auth/PasswordInput';
import { postToApi } from '@/lib/api';
import { saveSession } from '@/lib/session';

export default function SignUpPage() {
  const router = useRouter();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', repeat: '' });
  const [role, setRole] = useState<Role>('CUSTOMER');
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const register = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.password !== form.repeat) return setError('The two passwords are not the same.');
    setBusy(true);
    setError('');
    try {
      const { repeat: _, ...account } = form;
      saveSession(await postToApi('/auth/register', { ...account, role, acceptedTerms: terms }));
      router.push(role === 'MECHANIC' ? '/dashboard/mechanic/verification' : '/dashboard/user');
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Create an account">
      <form onSubmit={register} className="space-y-4">
        <RoleChoice value={role} onChange={setRole} />
        <Field label="Full name"><input required minLength={2} autoComplete="name" value={form.name} onChange={set('name')} className={authInput} /></Field>
        <Field label="Email"><input required type="email" autoComplete="email" value={form.email} onChange={set('email')} className={authInput} /></Field>
        <Field label="Mobile number"><input required type="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} placeholder="0300 1234567" className={authInput} /></Field>
        <Field label="Password, at least 8 characters"><PasswordInput minLength={8} autoComplete="new-password" value={form.password} onChange={set('password')} /></Field>
        <Field label="Repeat the password"><PasswordInput minLength={8} autoComplete="new-password" value={form.repeat} onChange={set('repeat')} /></Field>
        <TermsChoice checked={terms} onChange={setTerms} />
        {error && <p role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</p>}
        <button disabled={busy} className={authButton}>{busy ? 'Creating…' : 'Create account'}</button>
      </form>
      <GoogleSignIn />
      <p className="text-sm text-slate-600 text-center">
        Already registered? <Link href="/signin" className="font-bold text-emerald-700 hover:underline">Sign in</Link>
      </p>
    </AuthShell>
  );
}
