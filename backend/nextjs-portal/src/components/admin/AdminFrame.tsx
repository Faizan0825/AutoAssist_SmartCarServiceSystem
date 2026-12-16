'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3, Bell, ClipboardList, FileClock, Grid2x2, LayoutDashboard, LifeBuoy, LogOut, MapPin, MapPinned, Menu, PanelLeft, Search, Settings, ShieldCheck, Star, UserCog, Users,
  Wallet, Wrench,
} from 'lucide-react';
import { LanguageSwitcher } from '@/lib/i18n';
import { AdminContext, AdminMe, ROLE_NAMES } from '@/lib/admin';
import { ensureFreshSession, fetchFromApi } from '@/lib/api';
import { connectSocket } from '@/lib/bidding';
import { currentUser, signOut } from '@/lib/session';
import { input } from './ui';

const NAV: [string, string, React.ElementType, string][] = [
  ['Overview', '/admin', LayoutDashboard, 'overview.read'],
  ['Analytics', '/admin/analytics', BarChart3, 'overview.read'],
  ['Live operations', '/admin/live', MapPinned, 'requests.read'],
  ['Requests and offers', '/admin/requests', ClipboardList, 'requests.read'],
  ['Customers', '/admin/customers', Users, 'customers.read'],
  ['Mechanics', '/admin/mechanics', Wrench, 'mechanics.read'],
  ['Money', '/admin/finance', Wallet, 'finance.read'],
  ['Tickets', '/admin/tickets', LifeBuoy, 'tickets.read'],
  ['Reviews', '/admin/reviews', Star, 'reviews.manage'],
  ['Warranty', '/admin/warranty', ShieldCheck, 'requests.read'],
  ['Repair types', '/admin/categories', Grid2x2, 'catalog.manage'],
  ['Areas', '/admin/areas', MapPin, 'catalog.manage'],
  ['Settings', '/admin/settings', Settings, 'settings.manage'],
  ['Staff', '/admin/staff', UserCog, 'staff.manage'],
  ['Audit log', '/admin/logs', FileClock, 'audit.read'],
];

export function AdminFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isLogin = pathname === '/admin/login';
  const [me, setMe] = useState<AdminMe | null>(null);
  const [error, setError] = useState('');
  const [narrow, setNarrow] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (isLogin) return setMe(null);
    if (currentUser()?.role !== 'ADMIN') return router.replace('/admin/login');
    setNarrow(localStorage.getItem('admin_narrow') === '1');
    ensureFreshSession()
      .then(() => fetchFromApi<AdminMe>('/admin/me'))
      .then(setMe)
      .catch((err) => (/session has ended/.test(err.message) ? router.replace('/admin/login') : setError(err.message)));
    const timer = setInterval(ensureFreshSession, 60_000);
    return () => clearInterval(timer);
  }, [isLogin, router]);

  useEffect(() => setOpen(false), [pathname]);

  if (isLogin) return <>{children}</>;
  if (!me) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 text-slate-600">
        <p>{error || 'Loading…'}</p>
        {error && <button type="button" onClick={() => location.reload()} className="font-semibold text-emerald-700 underline">Try again</button>}
      </div>
    );
  }

  const items = NAV.filter(([, , , permission]) => me.permissions.includes(permission));
  return (
    <AdminContext.Provider value={me}>
      <div className="flex min-h-screen bg-slate-100">
        {open && <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden" />}
        <aside className={`fixed lg:sticky top-0 start-0 h-screen z-40 bg-slate-900 text-slate-300 flex flex-col transition-all ${narrow ? 'lg:w-16' : 'lg:w-60'} w-60 ${open ? '' : '-translate-x-full rtl:translate-x-full lg:translate-x-0 lg:rtl:translate-x-0'}`}>
          <p className="h-14 px-5 flex items-center gap-2 font-extrabold text-white"><Wrench className="w-5 h-5 text-emerald-400 shrink-0" /><span className={narrow ? 'lg:sr-only' : ''}>AutoAssist</span></p>
          <nav className="flex-1 overflow-y-auto px-2 space-y-0.5">
            {items.map(([label, href, Icon]) => {
              const active = href === '/admin' ? pathname === href : pathname.startsWith(href);
              return (
                <Link key={href} href={href} title={label} aria-current={active ? 'page' : undefined} className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm ${active ? 'bg-emerald-700 text-white font-semibold' : 'hover:bg-slate-800 hover:text-white'}`}>
                  <Icon className="w-5 h-5 shrink-0" /><span className={narrow ? 'lg:sr-only' : ''}>{label}</span>
                </Link>
              );
            })}
          </nav>
          <button
            type="button"
            onClick={() => {
              localStorage.setItem('admin_narrow', narrow ? '' : '1');
              setNarrow(!narrow);
            }}
            className="hidden lg:flex items-center gap-3 px-5 py-4 text-sm hover:text-white"
          >
            <PanelLeft className="w-5 h-5 shrink-0" /><span className={narrow ? 'sr-only' : ''}>Make smaller</span>
          </button>
        </aside>

        <div className="flex-1 min-w-0">
          <header className="sticky top-0 z-20 h-14 bg-white border-b border-slate-200 px-4 flex items-center gap-3">
            <button type="button" onClick={() => setOpen(true)} aria-label="Open menu" className="lg:hidden p-1"><Menu className="w-5 h-5" /></button>
            <GlobalSearch />
            <span className="ms-auto" />
            <LanguageSwitcher />
            <Waiting me={me} />
            <span className="hidden sm:block text-end text-sm leading-tight">
              <span className="block font-semibold text-slate-900">{me.user.name}</span>
              <span className="block text-xs text-slate-500">{ROLE_NAMES[me.adminRole]}</span>
            </span>
            <button type="button" onClick={() => signOut('/admin/login')} aria-label="Sign out" title="Sign out" className="p-2 text-slate-500 hover:text-slate-900"><LogOut className="w-5 h-5" /></button>
          </header>
          <main className="p-4 md:p-6 max-w-[1400px] mx-auto">{children}</main>
        </div>
      </div>
    </AdminContext.Provider>
  );
}

const LINKS: Record<string, (id: string, title: string) => string> = {
  CUSTOMER: (id) => `/admin/people/${id}`,
  MECHANIC: (id) => `/admin/people/${id}`,
  REQUEST: (id) => `/admin/requests/${id}`,
  PAYMENT: (_, title) => `/admin/finance?q=${title}`,
  TICKET: (id) => `/admin/tickets/${id}`,
};

function GlobalSearch() {
  const router = useRouter();
  const [text, setText] = useState('');
  const [results, setResults] = useState<any[] | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (text.trim().length < 2) return setResults(null);
    let active = true;
    const timer = setTimeout(() => {
      fetchFromApi<any[]>(`/admin/search?q=${encodeURIComponent(text.trim())}`).then((found) => active && setResults(found)).catch(() => {});
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [text]);

  return (
    <div ref={box} className="relative w-full max-w-md" onBlur={(e) => !box.current?.contains(e.relatedTarget) && setResults(null)}>
      <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-500" />
      <input type="search" value={text} onChange={(e) => setText(e.target.value)} aria-label="Search everything" placeholder="Name, phone, AA-…, INV-…, TKT-…" className={`${input} pl-9`} />
      {results && (
        <div className="absolute mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden">
          {results.length === 0 && <p className="p-3 text-sm text-slate-500">Nothing found</p>}
          {results.map((r) => (
            <button key={r.kind + r.id} type="button" onClick={() => { setText(''); setResults(null); router.push(LINKS[r.kind](r.id, r.title)); }} className="block w-full text-left px-3 py-2 text-sm hover:bg-slate-50">
              <span className="font-semibold text-slate-900">{r.title}</span> <span className="text-slate-500">{r.detail}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Work that waits for a decision, as far as this person's role can see it. */
function Waiting({ me }: { me: AdminMe }) {
  const [now, setNow] = useState<any>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const load = () => fetchFromApi<any>('/admin/overview').then((data) => setNow(data.now)).catch(() => {});
    load();
    const timer = setInterval(load, 60_000);
    const socket = connectSocket();
    socket.on('request_updated', (event: any) => event.status === 'DISPUTED' && load());
    return () => {
      clearInterval(timer);
      socket.disconnect();
    };
  }, []);

  const items = (
    [
      [now?.pendingMechanics, 'mechanics wait for approval', '/admin/mechanics?status=PENDING', 'mechanics.read'],
      [now?.disputedJobs, 'bookings have a dispute', '/admin/requests?status=DISPUTED', 'requests.read'],
      [now?.openTickets, 'tickets are open', '/admin/tickets?status=UNRESOLVED', 'tickets.read'],
    ] as [number, string, string, string][]
  ).filter(([count, , , permission]) => count > 0 && me.permissions.includes(permission));
  const total = items.reduce((sum, [count]) => sum + count, 0);

  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`Notifications, ${total} open`} className="relative p-2 text-slate-600">
        <Bell className="w-5 h-5" />
        {total > 0 && <span className="absolute top-0 end-0 min-w-[18px] h-[18px] rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">{total}</span>}
      </button>
      {open && (
        <div className="absolute end-0 mt-1 w-64 bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden text-sm">
          {items.length === 0 && <p className="p-3 text-slate-500">Nothing is waiting</p>}
          {items.map(([count, label, href]) => <Link key={href} href={href} onClick={() => setOpen(false)} className="block px-3 py-2.5 hover:bg-slate-50"><strong>{count}</strong> {label}</Link>)}
        </div>
      )}
    </div>
  );
}
