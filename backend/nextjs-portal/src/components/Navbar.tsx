'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, Wrench, X } from 'lucide-react';
import { currentUser, homeFor, SessionUser, signOut } from '@/lib/session';
import { LanguageSwitcher } from '@/lib/i18n';

const LINKS = [
  { label: 'Home', href: '/' },
  { label: 'Repairs', href: '/services' },
  { label: 'Spare parts', href: '/marketplace' },
  { label: 'About', href: '/about' },
];

export function Navbar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState<SessionUser | null>(null);

  useEffect(() => {
    setUser(currentUser());
    setOpen(false);
  }, [pathname]);

  const links = LINKS.map(({ label, href }) => {
    const active = href === '/' ? pathname === '/' : pathname.startsWith(href);
    return (
      <Link key={href} href={href} aria-current={active ? 'page' : undefined} className={`px-3 py-2.5 rounded-lg text-sm font-semibold ${active ? 'text-emerald-800 bg-emerald-50' : 'text-slate-600 hover:bg-slate-100'}`}>
        {label}
      </Link>
    );
  });
  const account = user ? (
    <>
      <Link href={homeFor(user.role)} className="px-4 py-2.5 rounded-xl text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 text-center">My account</Link>
      <button type="button" onClick={() => signOut('/')} className="px-3 py-2.5 text-sm font-semibold text-slate-600 hover:text-slate-900">Sign out</button>
    </>
  ) : (
    <>
      <Link href="/signin" className="px-3 py-2.5 text-sm font-semibold text-slate-700 text-center">Sign in</Link>
      <Link href="/signup" className="px-4 py-2.5 rounded-xl text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 text-center">Create account</Link>
    </>
  );

  return (
    <header className="sticky top-0 z-50 bg-white border-b border-slate-200">
      <div className="max-w-6xl mx-auto px-4 flex items-center justify-between h-16">
        <Link href="/" className="flex items-center gap-2 font-extrabold text-slate-900">
          <span className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center"><Wrench className="w-5 h-5" /></span>
          AutoAssist
        </Link>
        <nav className="hidden md:flex items-center gap-1">{links}</nav>
        <div className="hidden md:flex items-center gap-1">{account}<LanguageSwitcher className="ms-2" /></div>
        <LanguageSwitcher className="md:hidden ms-auto me-2" />
        <button type="button" onClick={() => setOpen(!open)} aria-label="Menu" aria-expanded={open} className="md:hidden p-2.5 text-slate-700">
          {open ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>
      {open && <nav className="md:hidden border-t border-slate-200 p-4 flex flex-col gap-1">{links}{account}</nav>}
    </header>
  );
}
