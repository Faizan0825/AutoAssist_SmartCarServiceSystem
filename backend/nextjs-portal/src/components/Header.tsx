'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck, Menu, UserCircle } from 'lucide-react';
import { fetchFromApi, postToApi } from '@/lib/api';
import { chatHref, connectSocket } from '@/lib/bidding';
import { currentUser } from '@/lib/session';
import { LanguageSwitcher } from '@/lib/i18n';

/** Where a notification leads. */
function target(n: any, role?: string): string {
  const { requestId, conversationId, ticketId } = n.data || {};
  if (conversationId) {
    const [, request, mechanic] = conversationId.split('_');
    return chatHref(request, mechanic);
  }
  if (ticketId) return '/dashboard/support';
  if (n.type === 'REMINDER') return '/dashboard/vehicles';
  if (requestId) return role === 'MECHANIC' && ['NEW_REQUEST', 'EMERGENCY_DISPATCH', 'COUNTER_OFFER'].includes(n.type) ? `/dashboard/mechanic?job=${requestId}` : `/dashboard/requests/${requestId}`;
  return role === 'MECHANIC' ? '/dashboard/mechanic' : '/dashboard/user';
}

export function Header({ onMenuClick }: { onMenuClick: () => void }) {
  const router = useRouter();
  const [user] = useState(currentUser);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [open, setOpen] = useState(false);

  const load = useCallback(() => {
    fetchFromApi<any[]>('/notifications').then(setNotifications).catch(() => {});
  }, []);

  useEffect(() => {
    load();
    const socket = connectSocket();
    socket.on('notification', load);
    return () => {
      socket.disconnect();
    };
  }, [load]);

  const unread = notifications.filter((n) => !n.isRead).length;
  const readAll = () => postToApi('/notifications/read-all', {}, 'PATCH').then(load).catch(() => {});
  const follow = (n: any) => {
    setOpen(false);
    if (!n.isRead) postToApi(`/notifications/${n._id}/read`, {}, 'PATCH').then(load).catch(() => {});
    router.push(target(n, user?.role));
  };

  return (
    <header className="h-16 bg-white border-b border-slate-200 px-4 md:px-8 flex items-center justify-between relative z-30">
      <button onClick={onMenuClick} className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100" aria-label="Open menu">
        <Menu className="w-5 h-5" />
      </button>
      <div className="ms-auto flex items-center gap-4">
        <LanguageSwitcher />
        <div className="relative">
          <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`Notifications, ${unread} unread`} className="p-2 text-slate-600 hover:bg-slate-100 rounded-full relative">
            <Bell className="w-5 h-5" />
            {unread > 0 && <span className="absolute -top-0.5 -end-0.5 text-[10px] font-bold bg-rose-600 text-white rounded-full min-w-[18px] h-[18px] flex items-center justify-center">{unread}</span>}
          </button>
          {open && (
            <div className="absolute end-0 mt-2 w-80 max-w-[90vw] bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900">Notifications</span>
                {unread > 0 && (
                  <button onClick={readAll} className="text-xs text-emerald-700 font-semibold flex items-center gap-1 hover:underline">
                    <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                  </button>
                )}
              </div>
              <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
                {notifications.length === 0 && <p className="p-4 text-sm text-slate-500 text-center">No notifications yet</p>}
                {notifications.map((n) => (
                  <button key={n._id} onClick={() => follow(n)} className={`block w-full text-start p-3 text-sm hover:bg-slate-50 ${n.isRead ? '' : 'bg-emerald-50'}`}>
                    <span className="block font-semibold text-slate-900">{n.title}</span>
                    <span className="block text-slate-600">{n.body}</span>
                    <span className="block text-xs text-slate-500">{new Date(n.createdAt).toLocaleString('en-PK')}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <span className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <UserCircle className="w-7 h-7 text-slate-400" /> <span className="hidden sm:block">{user?.name}</span>
        </span>
      </div>
    </header>
  );
}
