'use client';

import React from 'react';
import Link from 'next/link';
import { useConfig } from '@/lib/config';

export function Footer() {
  const config = useConfig();
  return (
    <footer className="bg-slate-900 text-slate-300 text-sm">
      <div className="max-w-6xl mx-auto px-4 py-10 flex flex-wrap justify-between gap-6">
        <div className="space-y-1">
          <p className="font-bold text-white">AutoAssist</p>
          <p>Car repairs in Pakistan, at a price you agree to.</p>
          {config?.supportPhone && <p><a href={`tel:${config.supportPhone}`} className="hover:text-white">{config.supportPhone}</a></p>}
          {config?.supportEmail && <p><a href={`mailto:${config.supportEmail}`} className="hover:text-white">{config.supportEmail}</a></p>}
        </div>
        <nav className="flex flex-wrap gap-x-6 gap-y-2 content-start">
          {[['Repairs', '/services'], ['Spare parts', '/marketplace'], ['About', '/about'], ['Terms', '/terms'], ['Privacy', '/privacy']].map(([label, href]) => (
            <Link key={href} href={href} className="hover:text-white">{label}</Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
