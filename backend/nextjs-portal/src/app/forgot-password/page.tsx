'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { authButton, authInput, AuthShell, Field } from '@/components/auth/AuthShell';
import { PasswordInput } from '@/components/auth/PasswordInput';
import { postToApi } from '@/lib/api';

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [devCode, setDevCode] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (!sent) {
        const result = await postToApi('/auth/forgot-password', { email: email.trim() });
        setDevCode(result?.devCode || '');
        setSent(true);
      } else {
        await postToApi('/auth/reset-password', { email: email.trim(), token: code, newPassword: password });
        router.push('/signin');
      }
    } catch (err: any) {
      setError(err.message);
    }
    setBusy(false);
  };

  return (
    <AuthShell title="New password">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email"><input required type="email" readOnly={sent} value={email} onChange={(e) => setEmail(e.target.value)} className={authInput} /></Field>
        {sent && (
          <>
            <p className="text-sm text-slate-600">If this account exists, we have sent a code with six digits to its email address.</p>
            {devCode && <p className="text-sm text-amber-800 bg-amber-50 p-3 rounded-xl">Test database only. Your code: {devCode}</p>}
            <Field label="Code"><input required inputMode="numeric" pattern="\d{6}" maxLength={6} autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} className={authInput} /></Field>
            <Field label="New password, at least 8 characters"><PasswordInput minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          </>
        )}
        {error && <p role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</p>}
        <button disabled={busy} className={authButton}>{sent ? 'Save new password' : 'Send code'}</button>
        {sent && <button type="button" onClick={() => setSent(false)} className="w-full text-sm font-semibold text-emerald-700">Use another email or send the code again</button>}
      </form>
    </AuthShell>
  );
}
