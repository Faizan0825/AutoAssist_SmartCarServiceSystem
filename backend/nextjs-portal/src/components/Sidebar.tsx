import React from 'react';
import Link from 'next/navigation';
import { 
  Wrench, 
  LayoutDashboard, 
  CalendarClock, 
  Car, 
  Users, 
  Settings 
} from 'lucide-react';

export function Sidebar() {
  const navItems = [
    { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
    { label: 'Appointments', href: '/dashboard#appointments', icon: CalendarClock },
    { label: 'Vehicles & Garage', href: '/dashboard#vehicles', icon: Car },
    { label: 'Mechanics / Staff', href: '/dashboard#staff', icon: Users },
    { label: 'Settings', href: '/dashboard#settings', icon: Settings },
  ];

  return (
    <aside className="w-64 bg-slate-900 text-white min-h-screen p-5 flex flex-col justify-between">
      <div>
        <div className="flex items-center gap-3 px-2 py-4 border-b border-slate-800">
          <div className="bg-sky-500 p-2 rounded-lg text-white">
            <Wrench className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-bold text-lg leading-tight">AutoAssist</h1>
            <p className="text-xs text-slate-400">Smart Service Hub</p>
          </div>
        </div>

        <nav className="mt-6 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <a
                key={item.label}
                href={item.href}
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-slate-300 hover:text-white hover:bg-slate-800 transition"
              >
                <Icon className="w-5 h-5 text-slate-400" />
                <span>{item.label}</span>
              </a>
            );
          })}
        </nav>
      </div>

      <div className="p-3 bg-slate-800 rounded-lg text-xs text-slate-400">
        <p className="font-semibold text-slate-200">Express API Gateway</p>
        <p className="mt-1">Connected to port 5000</p>
      </div>
    </aside>
  );
}
