'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Wrench,
  PhoneCall,
  ShieldCheck,
  Menu,
  X,
  ArrowRight,
  LayoutDashboard,
  LogIn,
  UserPlus,
  UserCheck,
  LogOut
} from 'lucide-react';

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('autoassist_user');
      if (stored) {
        try {
          setCurrentUser(JSON.parse(stored));
        } catch (e) {
          // ignore corrupted json
        }
      }
    }
  }, [pathname]);

  const handleLogout = () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('autoassist_token');
      localStorage.removeItem('autoassist_user');
      setCurrentUser(null);
      router.push('/');
    }
  };

  const navLinks = [
    { label: 'Home', href: '/' },
    { label: 'Services', href: '/services' },
    { label: 'Spare Parts', href: '/marketplace' },
    { label: 'User', href: '/dashboard/user' },
    { label: 'Mechanic', href: '/dashboard/mechanic' },
    { label: 'Admin', href: '/dashboard/admin' },
    { label: 'About', href: '/about' },
  ];

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    return pathname.startsWith(href);
  };

  return (
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-sm transition-all">
      {/* Main navigation */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-4 h-20">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2.5 group shrink-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-sky-500 flex items-center justify-center text-white shadow-md shadow-emerald-500/20 group-hover:scale-105 transition transform shrink-0">
              <Wrench className="w-5 h-5" />
            </div>
            <div className="whitespace-nowrap">
              <div className="flex items-center gap-1.5">
                <span className="text-lg font-extrabold tracking-tight text-slate-900">
                  AUTO <span className="text-emerald-600">ASSIST</span>
                </span>
                <span className="bg-emerald-100 text-emerald-700 text-[10px] font-bold px-1.5 py-0.5 rounded tracking-wide uppercase">
                  PK
                </span>
              </div>
              <p className="text-[10px] text-slate-500 font-semibold -mt-0.5 uppercase tracking-wide">
                Smart Car Service System
              </p>
            </div>
          </Link>

          {/* Desktop Nav Links */}
          <nav className="hidden lg:flex items-center gap-0.5">
            {navLinks.map((link) => {
              const active = isActive(link.href);
              return (
                <Link
                  key={link.label}
                  href={link.href}
                  className={`px-3 py-2 rounded-lg text-[13px] font-semibold whitespace-nowrap transition-colors ${active
                      ? 'text-emerald-700 bg-emerald-50'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
                    }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          {/* Desktop Auth & CTAs */}
          <div className="hidden lg:flex items-center gap-2 shrink-0">
            {currentUser ? (
              <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl whitespace-nowrap">
                <UserCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <div className="text-left text-xs">
                  <span className="font-bold text-slate-800 block leading-tight">{currentUser.name}</span>
                  <span className="text-[10px] text-slate-500 capitalize">{currentUser.role?.toLowerCase()}</span>
                </div>
                <button
                  onClick={handleLogout}
                  title="Sign Out"
                  className="p-1 hover:bg-slate-200 text-slate-500 hover:text-rose-600 rounded-lg transition ml-1"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <Link
                href="/signin"
                className="px-4 py-2 rounded-xl text-[13px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition flex items-center gap-1.5 whitespace-nowrap"
              >
                <LogIn className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Sign In</span>
              </Link>
            )}

            <Link
              href="/services#booking"
              className="px-4 py-2 rounded-xl text-[13px] font-semibold text-white bg-slate-900 hover:bg-emerald-600 transition shadow-sm flex items-center gap-1.5 group whitespace-nowrap shrink-0"
            >
              <span>Book Service</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </Link>
          </div>

          {/* Mobile Menu Toggle Button */}
          <div className="flex lg:hidden items-center gap-2">
            <Link
              href="/signin"
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 border border-slate-200 rounded-lg"
            >
              Sign In
            </Link>
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle navigation"
              className="p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu Flyout */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-slate-200 bg-white px-4 pt-3 pb-6 space-y-3 animate-in slide-in-from-top-2 duration-200 shadow-xl">
          <div className="space-y-1">
            {navLinks.map((link) => {
              const active = isActive(link.href);
              return (
                <Link
                  key={link.label}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`block px-3 py-2.5 rounded-lg text-base font-medium ${active
                      ? 'text-sky-600 bg-sky-50 font-semibold'
                      : 'text-slate-700 hover:bg-slate-50'
                    }`}
                >
                  {link.label}
                </Link>
              );
            })}
            <Link
              href="/services#sos"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center justify-between px-3 py-2.5 rounded-lg text-base font-semibold text-rose-600 bg-rose-50 border border-rose-200"
            >
              <span>Emergency Roadside SOS</span>
              <PhoneCall className="w-4 h-4" />
            </Link>
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-col gap-2.5">
            {currentUser ? (
              <div className="p-3 bg-slate-50 rounded-xl flex items-center justify-between">
                <div>
                  <p className="font-bold text-slate-900 text-sm">{currentUser.name}</p>
                  <p className="text-xs text-slate-500">{currentUser.email}</p>
                </div>
                <button
                  onClick={handleLogout}
                  className="px-3 py-1.5 text-xs text-rose-600 font-bold bg-white border border-rose-200 rounded-lg"
                >
                  Logout
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/signin"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-center py-2.5 border border-slate-200 text-slate-700 font-semibold rounded-xl text-sm"
                >
                  Sign In
                </Link>
                <Link
                  href="/signup"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-center py-2.5 bg-sky-50 border border-sky-200 text-sky-700 font-semibold rounded-xl text-sm"
                >
                  Sign Up
                </Link>
              </div>
            )}

            <Link
              href="/services#booking"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full text-center py-3 bg-sky-600 hover:bg-sky-700 text-white font-semibold rounded-xl text-sm shadow-md"
            >
              Book a Service Appointment
            </Link>
            <Link
              href="/dashboard"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full text-center py-2.5 border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold rounded-xl text-sm flex items-center justify-center gap-2"
            >
              <LayoutDashboard className="w-4 h-4 text-slate-500" />
              <span>Workshop Manager Portal</span>
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
