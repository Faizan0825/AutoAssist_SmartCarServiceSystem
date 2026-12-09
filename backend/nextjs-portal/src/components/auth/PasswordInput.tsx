'use client';

import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { authInput } from './AuthShell';

export function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [visible, setVisible] = useState(false);
  return (
    <span className="relative block">
      <input required {...props} type={visible ? 'text' : 'password'} className={`${authInput} pr-11`} />
      <button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Hide password' : 'Show password'} className="absolute right-1 top-1 p-2.5 text-slate-500">
        {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </span>
  );
}
