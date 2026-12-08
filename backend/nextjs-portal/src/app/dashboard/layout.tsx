'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Sidebar } from '@/components/Sidebar';
import { Header } from '@/components/Header';
import { ensureFreshSession } from '@/lib/api';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [authorized, setAuthorized] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem('autoassist_token');
    const rawUser = localStorage.getItem('autoassist_user');

    if (!token || !rawUser) {
      router.replace('/signin');
      return;
    }

    let role = 'CUSTOMER';
    try {
      role = JSON.parse(rawUser)?.role || 'CUSTOMER';
    } catch {
      router.replace('/signin');
      return;
    }

    const homeForRole =
      role === 'ADMIN'
        ? '/dashboard/admin'
        : role === 'MECHANIC'
        ? '/dashboard/mechanic'
        : '/dashboard/user';

    // Redirect generic /dashboard to role-specific dashboard
    if (pathname === '/dashboard') {
      router.replace(homeForRole);
      return;
    }

    // Public mechanic profiles live under /dashboard/mechanics/, which every role may open
    const inMechanicArea = pathname === '/dashboard/mechanic' || pathname.startsWith('/dashboard/mechanic/');

    // Strict role-based route protection
    if (role === 'CUSTOMER') {
      if (pathname.startsWith('/dashboard/admin') || inMechanicArea) {
        router.replace('/dashboard/user');
        return;
      }
    } else if (role === 'MECHANIC') {
      if (
        pathname.startsWith('/dashboard/admin') ||
        pathname.startsWith('/dashboard/user') ||
        pathname.startsWith('/dashboard/overview') ||
        pathname.startsWith('/dashboard/vehicles') ||
        pathname.startsWith('/dashboard/diagnosis') ||
        pathname.startsWith('/dashboard/support')
      ) {
        router.replace('/dashboard/mechanic');
        return;
      }
    } else if (role === 'ADMIN') {
      if (
        pathname.startsWith('/dashboard/user') ||
        pathname.startsWith('/dashboard/overview') ||
        inMechanicArea ||
        pathname.startsWith('/dashboard/vehicles') ||
        pathname.startsWith('/dashboard/diagnosis') ||
        pathname.startsWith('/dashboard/support')
      ) {
        router.replace('/dashboard/admin');
        return;
      }
    }

    // Access tokens last 15 minutes: renew before the page loads its data
    let active = true;
    ensureFreshSession().then(() => {
      if (active) setAuthorized(true);
    });
    return () => {
      active = false;
    };
  }, [pathname, router]);

  useEffect(() => {
    const timer = setInterval(ensureFreshSession, 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  if (!authorized) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm text-slate-500 animate-pulse">Verifying workspace access…</div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-slate-50 w-full">
      <Sidebar mobileOpen={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} />
      <div className="flex-1 flex flex-col min-w-0">
        <Header onMenuClick={() => setMobileMenuOpen(true)} />
        <main className="flex-1 p-4 md:p-8 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
