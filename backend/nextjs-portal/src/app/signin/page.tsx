'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { authButton, authInput, AuthShell, Field } from '@/components/auth/AuthShell';
import { GoogleSignIn } from '@/components/auth/GoogleSignIn';
import { PasswordInput } from '@/components/auth/PasswordInput';
import { postToApi } from '@/lib/api';
import { homeFor, saveSession } from '@/lib/session';

export default function SignInPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await postToApi('/auth/login', { email: email.trim(), password, remember });
      saveSession(data);
      router.push(homeFor(data.user.role));
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Sign in">
      <form onSubmit={signIn} className="space-y-4">
        <Field label="Email">
          <input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={authInput} />
        </Field>
        <Field label="Password">
          <PasswordInput autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <div className="flex items-center justify-between text-sm">
          <label className="flex items-center gap-2 text-slate-600">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="w-4 h-4" /> Stay signed in
          </label>
          <Link href="/forgot-password" className="font-semibold text-emerald-700 hover:underline">Forgot password?</Link>
        </div>
        {error && <p role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</p>}
        <button disabled={busy} className={authButton}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <GoogleSignIn />
      <p className="text-sm text-slate-600 text-center">
        New here? <Link href="/signup" className="font-bold text-emerald-700 hover:underline">Create an account</Link>
      </p>
    </AuthShell>
  );
}
