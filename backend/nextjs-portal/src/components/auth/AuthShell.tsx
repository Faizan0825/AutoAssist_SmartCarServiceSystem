import React from 'react';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';

export const authInput = 'w-full px-3.5 py-3 rounded-xl border border-slate-300 bg-white text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none';
export const authButton = 'w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold disabled:opacity-50';

export function AuthShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col min-h-screen bg-slate-50">
      <Navbar />
      <main className="flex-1 flex items-center justify-center py-12 px-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-5">
          <h1 className="text-2xl font-extrabold text-slate-900">{title}</h1>
          {children}
        </div>
      </main>
      <Footer />
    </div>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-semibold text-slate-700 block mb-1">{label}</span>
      {children}
    </label>
  );
}
