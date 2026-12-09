'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, Camera, Check, CheckCheck, MessageSquare, Send } from 'lucide-react';
import { PrivateFile } from '@/components/PrivateFile';
import { fetchFromApi, postToApi, uploadFile } from '@/lib/api';
import { connectSocket } from '@/lib/bidding';
import { currentUser } from '@/lib/session';

const time = (date: string) => new Date(date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export default function ChatPage() {
  const [active, setActive] = useState(useSearchParams().get('conversationId') || '');
  const [conversations, setConversations] = useState<any[] | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [info, setInfo] = useState<any>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [me] = useState(() => currentUser()?.id);
  const bottom = useRef<HTMLDivElement>(null);

  const loadList = useCallback(
    () => fetchFromApi<any[]>('/chat/conversations').then(setConversations).catch((err) => setError(err.message)),
    []
  );

  // Loading the messages also marks them as read
  const loadMessages = useCallback(async () => {
    if (!active) return;
    try {
      const [list, details] = await Promise.all([fetchFromApi<any[]>(`/chat/${active}`), fetchFromApi(`/chat/${active}/info`)]);
      setMessages(list);
      setInfo(details);
      setError('');
    } catch (err: any) {
      setError(err.message);
    }
  }, [active]);

  useEffect(() => {
    setMessages([]);
    setInfo(null);
    loadMessages().then(loadList);
    const socket = connectSocket();
    const reload = (event: any) => (event.conversationId === active ? loadMessages().then(loadList) : loadList());
    socket.on('new_message', reload);
    socket.on('messages_read', (event: any) => event.conversationId === active && loadMessages());
    return () => {
      socket.disconnect();
    };
  }, [active, loadList, loadMessages]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'nearest' });
  }, [messages.length]);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await action();
      await loadMessages();
      loadList();
    } catch (err: any) {
      setError(err.message);
    }
    setBusy(false);
  };

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    run(async () => {
      await postToApi('/chat', { conversationId: active, text: text.trim() });
      setText('');
    });
  };
  const sendPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) run(async () => postToApi('/chat', { conversationId: active, text: '', fileId: await uploadFile(file, 'CHAT') }));
  };
  const report = () => {
    const description = prompt('What is wrong? Our support team will read your message.');
    if (!description) return;
    run(async () => {
      await postToApi('/complaints', { subject: 'Report about a chat', category: 'BEHAVIOR', description, requestId: info.request.id, aboutUserId: info.other._id });
      alert('Thank you. Our support team will look at this.');
    });
  };
  const block = () =>
    (info.isBlockedByMe || confirm(`Block ${info.other.name}? You will no longer get messages or offers from each other.`)) &&
    run(() => fetchFromApi(`/auth/blocks/${info.other._id}`, { method: info.isBlockedByMe ? 'DELETE' : 'PUT' }));

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
        <MessageSquare className="w-6 h-6 text-emerald-600" /> Messages
      </h2>
      {error && <p role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</p>}

      <div className="bg-white rounded-2xl border border-slate-200 grid md:grid-cols-3 h-[70vh] overflow-hidden">
        <div className={`border-r border-slate-200 overflow-y-auto ${active ? 'hidden md:block' : ''}`}>
          {!conversations ? (
            <div className="m-4 h-16 bg-slate-100 rounded-xl animate-pulse" />
          ) : conversations.length === 0 ? (
            <p className="p-6 text-sm text-slate-500 text-center">No messages yet. A chat opens when a mechanic sends an offer.</p>
          ) : (
            conversations.map((c) => {
              const other = c.senderId?._id === me ? c.receiverId : c.senderId;
              return (
                <button key={c.conversationId} onClick={() => setActive(c.conversationId)} className={`w-full text-left px-4 py-3 border-b border-slate-100 ${active === c.conversationId ? 'bg-emerald-50' : 'hover:bg-slate-50'}`}>
                  <span className="flex justify-between gap-2">
                    <span className="font-semibold text-sm text-slate-900">{other?.name || 'Deleted account'}</span>
                    {c.unread > 0 && <span className="text-xs font-bold bg-emerald-600 text-white rounded-full px-2">{c.unread}</span>}
                  </span>
                  <span className="block text-xs text-slate-500">{c.request?.carModelName}</span>
                  <span className="block text-sm text-slate-600 truncate">{c.text || 'Attachment'}</span>
                </button>
              );
            })
          )}
        </div>

        <div className={`md:col-span-2 flex-col min-h-0 ${active ? 'flex' : 'hidden md:flex'}`}>
          {!active ? (
            <p className="m-auto text-sm text-slate-500">Choose a conversation</p>
          ) : (
            <>
              <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-3">
                <button type="button" onClick={() => setActive('')} aria-label="Back" className="md:hidden p-1"><ArrowLeft className="w-5 h-5" /></button>
                <div className="mr-auto min-w-0">
                  <p className="font-bold text-slate-900 truncate">{info?.other?.name || '…'}</p>
                  {info && (
                    <Link href={`/dashboard/requests/${info.request.id}`} className="text-xs text-emerald-700 hover:underline">
                      {info.request.carModelName} ({info.request.requestNumber})
                    </Link>
                  )}
                </div>
                {info?.other && (
                  <>
                    <button type="button" onClick={report} className="text-xs font-semibold text-slate-600 hover:underline">Report</button>
                    <button type="button" onClick={block} className="text-xs font-semibold text-rose-700 hover:underline">{info.isBlockedByMe ? 'Unblock' : 'Block'}</button>
                  </>
                )}
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-2 bg-slate-50">
                {messages.map((m) => {
                  const mine = (m.senderId?._id || m.senderId) === me;
                  return (
                    <div key={m._id} className={`flex ${mine ? 'justify-end' : ''}`}>
                      <div className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm ${mine ? 'bg-emerald-700 text-white' : 'bg-white border border-slate-200 text-slate-800'}`}>
                        {m.fileId && <PrivateFile id={m.fileId} label="Photo" className="w-48 h-48" />}
                        {m.coordinates?.length === 2 && (
                          <a href={`https://www.google.com/maps/search/?api=1&query=${m.coordinates[1]},${m.coordinates[0]}`} target="_blank" rel="noopener noreferrer" className="underline">Open the shared position</a>
                        )}
                        <p className="whitespace-pre-wrap break-words">{m.text}</p>
                        <p className={`text-[11px] flex items-center gap-1 justify-end ${mine ? 'text-emerald-100' : 'text-slate-500'}`}>
                          {time(m.createdAt)}
                          {mine && (m.isRead ? <CheckCheck aria-label="Read" className="w-3.5 h-3.5" /> : <Check aria-label="Sent" className="w-3.5 h-3.5" />)}
                        </p>
                      </div>
                    </div>
                  );
                })}
                <div ref={bottom} />
              </div>
              {info && !info.canWrite ? (
                <p className="p-4 text-sm text-center text-slate-500 border-t border-slate-200">You can no longer write in this conversation.</p>
              ) : (
                <form onSubmit={send} className="p-3 border-t border-slate-200 flex gap-2">
                  {info?.isBooked && (
                    <label className="p-2.5 rounded-xl border border-slate-300 text-slate-600 cursor-pointer">
                      <Camera className="w-5 h-5" /><span className="sr-only">Send a photo</span>
                      <input type="file" accept="image/jpeg,image/png" disabled={busy} onChange={sendPhoto} className="sr-only" />
                    </label>
                  )}
                  <input value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} placeholder="Write a message" aria-label="Message" className="flex-1 min-w-0 px-3 py-2 border border-slate-300 rounded-xl text-sm" />
                  <button disabled={busy || !text.trim()} aria-label="Send" className="px-4 bg-emerald-600 text-white rounded-xl disabled:opacity-50"><Send className="w-4 h-4" /></button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
