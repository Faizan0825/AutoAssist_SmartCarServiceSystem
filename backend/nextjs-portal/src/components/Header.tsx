'use client';

import React, { useEffect, useState } from 'react';
import { Bell, Menu, UserCircle, CheckCheck } from 'lucide-react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

interface HeaderProps {
  onMenuClick?: () => void;
}

export function Header({ onMenuClick }: HeaderProps) {
  const [user, setUser] = useState<{ name?: string; role?: string } | null>(null);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [showNotifs, setShowNotifs] = useState(false);

  useEffect(() => {
    try {
      const u = localStorage.getItem('autoassist_user');
      if (u) setUser(JSON.parse(u));
    } catch {}

    const token = localStorage.getItem('autoassist_token');
    if (token) {
      fetch(`${API}/notifications`, { headers: { Authorization: `Bearer ${token}` } })
        .then((r) => r.json())
        .then((d) => setNotifications(d.data || []))
        .catch(() => {});
    }
  }, []);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const markAllRead = async () => {
    const token = localStorage.getItem('autoassist_token');
    if (!token) return;
    await fetch(`${API}/notifications/read-all`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {});
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const roleLabel =
    user?.role === 'ADMIN'
      ? 'System Administrator'
      : user?.role === 'MECHANIC'
      ? 'Certified Mechanic'
      : 'Vehicle Owner';

  return (
    <header className="h-16 bg-white border-b border-slate-200 px-4 md:px-8 flex items-center justify-between relative z-30">
      <div className="flex items-center gap-3">
        {onMenuClick && (
          <button
            onClick={onMenuClick}
            className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}
        <div className="hidden sm:block">
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
            {user?.role ? `${user.role} Workspace` : 'Workspace'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-4">
        <div className="relative">
          <button
            onClick={() => setShowNotifs(!showNotifs)}
            className="p-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-full relative"
            aria-label="Notifications"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="w-2.5 h-2.5 bg-rose-500 rounded-full absolute top-1.5 right-1.5" />
            )}
          </button>

          {showNotifs && (
            <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden z-50">
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">Notifications ({unreadCount} unread)</span>
                {unreadCount > 0 && (
                  <button onClick={markAllRead} className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1 hover:underline">
                    <CheckCheck className="w-3.5 h-3.5" /> Mark read
                  </button>
                )}
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {notifications.length === 0 ? (
                  <p className="p-4 text-xs text-slate-400 text-center">No notifications yet.</p>
                ) : (
                  notifications.slice(0, 10).map((n) => (
                    <div key={n._id || n.id} className={`p-3 text-xs ${n.isRead ? 'bg-white' : 'bg-emerald-50/50'}`}>
                      <p className="font-semibold text-slate-800">{n.title}</p>
                      <p className="text-slate-500 mt-0.5">{n.body}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 pl-4 border-l border-slate-200">
          <UserCircle className="w-8 h-8 text-slate-400" />
          <div className="text-left">
            <p className="text-xs font-semibold text-slate-800">{user?.name || 'AutoAssist User'}</p>
            <p className="text-[10px] text-slate-500">{roleLabel}</p>
          </div>
        </div>
      </div>
    </header>
  );
}
