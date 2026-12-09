'use client';

import React from 'react';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { useConfig } from '@/lib/config';

export default function AboutPage() {
  const config = useConfig();
  return (
    <div className="flex flex-col min-h-screen bg-slate-50">
      <Navbar />
      <main className="flex-1 max-w-3xl mx-auto px-4 py-12 space-y-5 text-slate-700">
        <h1 className="text-3xl font-extrabold text-slate-900">About AutoAssist</h1>
        <p>AutoAssist connects car owners in Pakistan with independent mechanics. You describe the problem once, several mechanics send an offer, and you decide who repairs your car.</p>
        <p>Every mechanic sends us a CNIC and other documents before they can work here. Prices are agreed in writing, and extra costs need your approval.</p>
        {config && config.areas.length > 0 && (
          <p><strong className="text-slate-900">Where we work:</strong> {Array.from(new Set(config.areas.map((area) => area.city))).join(', ')}</p>
        )}
      </main>
      <Footer />
    </div>
  );
}
