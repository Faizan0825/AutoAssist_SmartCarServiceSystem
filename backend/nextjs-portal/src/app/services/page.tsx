'use client';

import React from 'react';
import Link from 'next/link';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { useConfig } from '@/lib/config';

export default function ServicesPage() {
  const config = useConfig();
  return (
    <div className="flex flex-col min-h-screen bg-slate-50">
      <Navbar />
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-12 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-900">What can we repair?</h1>
            <p className="text-slate-600 mt-1">You name a price, and mechanics answer with their offers.</p>
          </div>
          <Link id="booking" href="/dashboard/user?request=new" className="px-6 py-3 rounded-xl bg-emerald-600 text-white font-bold hover:bg-emerald-700">Send a request</Link>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {!config && [1, 2, 3, 4, 5, 6].map((i) => <div key={i} className="h-28 rounded-2xl bg-slate-200 animate-pulse" />)}
          {config?.categories.map((c) => (
            <Link
              key={c.key}
              id={c.isEmergency ? 'sos' : undefined}
              href={c.isEmergency ? '/dashboard/emergency' : '/dashboard/user?request=new'}
              className={`rounded-2xl border bg-white p-5 hover:border-emerald-500 ${c.isEmergency ? 'border-rose-300' : 'border-slate-200'}`}
            >
              <h2 className={`font-bold ${c.isEmergency ? 'text-rose-700' : 'text-slate-900'}`}>{c.name}</h2>
              <p className="text-sm text-slate-600 mt-1">{c.symptoms.map((s) => s.en).join(', ')}</p>
            </Link>
          ))}
        </div>
      </main>
      <Footer />
    </div>
  );
}
