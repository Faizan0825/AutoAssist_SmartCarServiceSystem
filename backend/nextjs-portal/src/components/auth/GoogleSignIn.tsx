'use client';

import React, { useEffect, useRef, useState } from 'react';
import { postToApi } from '@/lib/api';
import { useConfig } from '@/lib/config';
import { homeFor, saveSession } from '@/lib/session';
import { Role, RoleChoice, TermsChoice } from './AccountChoices';
import { authButton, authInput, Field } from './AuthShell';

const SCRIPT = 'https://accounts.google.com/gsi/client';

/** Google's own button. It appears only when a Google client ID is set up on the server. */
export function GoogleSignIn() {
  const clientId = useConfig()?.googleClientId;
  const button = useRef<HTMLDivElement>(null);
  const [idToken, setIdToken] = useState('');
  const [newAccount, setNewAccount] = useState<{ email: string } | null>(null);
  const [role, setRole] = useState<Role>('CUSTOMER');
  const [phone, setPhone] = useState('');
  const [terms, setTerms] = useState(false);
  const [error, setError] = useState('');

  const signIn = useRef(async (_body: Record<string, unknown>) => {});
  signIn.current = async (body) => {
    setError('');
    try {
      const data = await postToApi('/auth/google', body);
      if (data.needsProfile) return setNewAccount(data);
      saveSession(data);
      window.location.href = homeFor(data.user.role);
    } catch (err: any) {
      setError(err.message);
    }
  };

  useEffect(() => {
    if (!clientId) return;
    const show = () => {
      const google = (window as any).google;
      if (!google?.accounts || !button.current) return;
      google.accounts.id.initialize({
        client_id: clientId,
        callback: ({ credential }: { credential: string }) => {
          setIdToken(credential);
          signIn.current({ idToken: credential });
        },
      });
      google.accounts.id.renderButton(button.current, { theme: 'outline', size: 'large', width: 320, text: 'continue_with' });
    };
    if ((window as any).google?.accounts) return show();
    let script = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT}"]`);
    if (!script) {
      script = document.createElement('script');
      script.src = SCRIPT;
      script.async = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', show);
    return () => script?.removeEventListener('load', show);
  }, [clientId]);

  if (!clientId) return null;
  return (
    <div className="space-y-4">
      <div className={newAccount ? 'hidden' : 'space-y-4'}>
        <p className="text-center text-sm text-slate-500">or</p>
        <div ref={button} className="flex justify-center min-h-[44px]" />
      </div>
      {newAccount && (
        <form
          className="space-y-4 pt-4 border-t border-slate-200"
          onSubmit={(e) => {
            e.preventDefault();
            signIn.current({ idToken, role, phone, acceptedTerms: terms });
          }}
        >
          <p className="text-sm text-slate-600">Almost done. A new account for {newAccount.email}:</p>
          <RoleChoice value={role} onChange={setRole} />
          <Field label="Mobile number">
            <input required type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0300 1234567" className={authInput} />
          </Field>
          <TermsChoice checked={terms} onChange={setTerms} />
          <button className={authButton}>Create account</button>
        </form>
      )}
      {error && <p role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</p>}
    </div>
  );
}
