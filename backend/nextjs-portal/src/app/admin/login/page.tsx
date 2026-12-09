'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { authButton, authInput, Field } from '@/components/auth/AuthShell';
import { PasswordInput } from '@/components/auth/PasswordInput';
import { Alert } from '@/components/admin/ui';
import { postToApi } from '@/lib/api';
import { saveSession } from '@/lib/session';

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await postToApi('/auth/login', { email: email.trim(), password, remember: false });
      if (data.user.role !== 'ADMIN') throw new Error('This page is for AutoAssist staff. Please use the normal sign-in page.');
      saveSession(data);
      router.replace('/admin');
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
      <form onSubmit={signIn} className="w-full max-w-sm bg-white rounded-2xl p-7 space-y-4">
        <ShieldCheck className="w-9 h-9 text-emerald-600" />
        <h1 className="text-xl font-extrabold text-slate-900">AutoAssist staff</h1>
        <Field label="Email"><input required type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className={authInput} /></Field>
        <Field label="Password"><PasswordInput autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <Alert>{error}</Alert>
        <button disabled={busy} className={authButton}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </main>
  );
}
