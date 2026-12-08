'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Wrench,
  LayoutDashboard,
  Car,
  Stethoscope,
  ClipboardList,
  History,
  ShoppingBag,
  Settings,
  LogOut,
  ChevronRight,
  ShieldCheck,
  MessageSquare,
  HelpCircle,
  CalendarPlus,
  X,
  Users,
} from 'lucide-react';

const customerNav = [
  { label: 'Find a Mechanic', href: '/dashboard/user', icon: Users },
  { label: 'Overview', href: '/dashboard/overview', icon: LayoutDashboard },
  { label: 'Book a Service', href: '/services#booking', icon: CalendarPlus },
  { label: 'My Garage', href: '/dashboard/vehicles', icon: Car },
  { label: 'Smart Diagnosis', href: '/dashboard/diagnosis', icon: Stethoscope },
  { label: 'My Appointments', href: '/dashboard/requests', icon: ClipboardList },
  { label: 'Spare Parts Bazaar', href: '/marketplace', icon: ShoppingBag },
  { label: 'Service History', href: '/dashboard/history', icon: History },
  { label: 'Messages', href: '/dashboard/chat', icon: MessageSquare },
  { label: 'Help & Support', href: '/dashboard/support', icon: HelpCircle },
  { label: 'Settings', href: '/dashboard/settings', icon: Settings },
];

const mechanicNav = [
  { label: 'Find Jobs', href: '/dashboard/mechanic', icon: Wrench },
  { label: 'Overview', href: '/dashboard/mechanic/overview', icon: LayoutDashboard },
  { label: 'Jobs & Requests', href: '/dashboard/requests', icon: ClipboardList },
  { label: 'Service History', href: '/dashboard/history', icon: History },
  { label: 'Messages', href: '/dashboard/chat', icon: MessageSquare },
  { label: 'Profile & Settings', href: '/dashboard/settings', icon: Settings },
];

const adminNav = [
  { label: 'Admin Overview', href: '/dashboard/admin', icon: ShieldCheck },
  { label: 'All Service Requests', href: '/dashboard/requests', icon: ClipboardList },
  { label: 'Spare Parts Market', href: '/marketplace', icon: ShoppingBag },
  { label: 'System Settings', href: '/dashboard/settings', icon: Settings },
];

interface SidebarProps {
  mobileOpen?: boolean;
  onClose?: () => void;
}

export function Sidebar({ mobileOpen = false, onClose }: SidebarProps) {
  const pathname = usePathname();
  const [user, setUser] = useState<{ name: string; email: string; role: string } | null>(null);

  useEffect(() => {
    try {
      const stored = localStorage.getItem('autoassist_user');
      if (stored) setUser(JSON.parse(stored));
    } catch {}
  }, []);

  async function handleLogout() {
    localStorage.removeItem('autoassist_token');
    localStorage.removeItem('autoassist_refresh');
    localStorage.removeItem('autoassist_user');
    try {
      await fetch('/api/auth/session', { method: 'DELETE' });
    } catch {}
    window.location.href = '/signin';
  }

  const navItems =
    user?.role === 'ADMIN'
      ? adminNav
      : user?.role === 'MECHANIC'
      ? mechanicNav
      : customerNav;

  const isActive = (href: string) => {
    if (href.includes('#')) return false;
    if (href === '/dashboard/user' || href === '/dashboard/mechanic' || href === '/dashboard/admin') {
      return pathname === href;
    }
    return pathname.startsWith(href);
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-slate-950/50 z-40 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 w-64 bg-slate-900 text-white min-h-screen flex flex-col transform transition-transform duration-200 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Logo */}
        <div className="flex items-center justify-between gap-3 px-5 py-5 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-500 p-2 rounded-lg text-slate-950">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold text-sm leading-tight">AUTO ASSIST</h1>
              <p className="text-[10px] text-emerald-400 uppercase tracking-wider">Smart Car Service</p>
            </div>
          </div>
          {onClose && (
            <button onClick={onClose} className="lg:hidden p-1 text-slate-400 hover:text-white">
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Role Label */}
        <div className="px-5 pt-4 pb-1">
          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
            {user?.role === 'ADMIN'
              ? 'Admin Portal'
              : user?.role === 'MECHANIC'
              ? 'Mechanic Portal'
              : 'User Portal'}
          </span>
        </div>

        {/* Nav */}
        <nav className="flex-1 mt-1 px-3 space-y-0.5 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all group ${
                  active
                    ? 'bg-emerald-600 text-white font-medium'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Icon className={`w-5 h-5 flex-shrink-0 ${active ? 'text-white' : 'text-slate-400 group-hover:text-emerald-400'}`} />
                <span className="flex-1">{item.label}</span>
                {active && <ChevronRight className="w-4 h-4 opacity-70" />}
              </Link>
            );
          })}
        </nav>

        {/* User info + Logout */}
        <div className="p-3 border-t border-slate-800">
          {user && (
            <div className="bg-slate-800 rounded-lg p-3">
              <div className="flex items-start justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{user.name}</p>
                  <p className="text-xs text-slate-400 truncate">{user.email}</p>
                  <span className={`inline-block mt-1 text-xs px-1.5 py-0.5 rounded font-medium ${
                    user.role === 'ADMIN' ? 'bg-purple-500/20 text-purple-300' :
                    user.role === 'MECHANIC' ? 'bg-amber-500/20 text-amber-300' :
                    'bg-emerald-500/20 text-emerald-300'
                  }`}>
                    {user.role}
                  </span>
                </div>
                <button
                  onClick={handleLogout}
                  className="p-1.5 rounded hover:bg-slate-700 text-slate-400 hover:text-red-400 transition"
                  title="Sign out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
