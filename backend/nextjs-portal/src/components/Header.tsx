import React from 'react';
import { Bell, Search, UserCircle } from 'lucide-react';

export function Header() {
  return (
    <header className="h-16 bg-white border-b border-slate-200 px-8 flex items-center justify-between">
      <div className="relative w-96">
        <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
        <input
          type="text"
          placeholder="Search by VIN, Plate, or Customer..."
          className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-4 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
        />
      </div>

      <div className="flex items-center gap-4">
        <button className="p-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-full relative">
          <Bell className="w-5 h-5" />
          <span className="w-2 h-2 bg-red-500 rounded-full absolute top-1.5 right-1.5"></span>
        </button>
        <div className="flex items-center gap-2 pl-4 border-l border-slate-200">
          <UserCircle className="w-8 h-8 text-slate-400" />
          <div className="text-left">
            <p className="text-xs font-semibold text-slate-800">Workshop Admin</p>
            <p className="text-[10px] text-slate-500">Service Manager</p>
          </div>
        </div>
      </div>
    </header>
  );
}
