import React from 'react';
import Link from 'next/link';

export type Role = 'CUSTOMER' | 'MECHANIC';

export function RoleChoice({ value, onChange }: { value: Role; onChange: (role: Role) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Account type">
      {([['CUSTOMER', 'I need a mechanic'], ['MECHANIC', 'I am a mechanic']] as const).map(([role, label]) => (
        <button
          key={role}
          type="button"
          role="radio"
          aria-checked={value === role}
          onClick={() => onChange(role)}
          className={`py-3 rounded-xl border text-sm font-bold ${value === role ? 'border-emerald-600 bg-emerald-50 text-emerald-800' : 'border-slate-300 text-slate-600'}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

export function TermsChoice({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex items-start gap-2 text-sm text-slate-600">
      <input type="checkbox" required checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 w-4 h-4" />
      <span>
        I accept the <Link href="/terms" target="_blank" className="font-semibold text-emerald-700 underline">terms</Link> and the{' '}
        <Link href="/privacy" target="_blank" className="font-semibold text-emerald-700 underline">privacy policy</Link>
      </span>
    </label>
  );
}
