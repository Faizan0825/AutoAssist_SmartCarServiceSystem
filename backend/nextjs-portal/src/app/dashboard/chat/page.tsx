'use client';

import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { io, Socket } from 'socket.io-client';
import { MessageSquare, Send, User } from 'lucide-react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';
const SOCKET_URL = API.replace('/api/v1', '');

export default function ChatPage() {
  const searchParams = useSearchParams();
  const initialConv = searchParams.get('conversationId') || '';
  const initialReceiver = searchParams.get('receiverId') || '';

  const [conversations, setConversations] = useState<any[]>([]);
  const [activeConv, setActiveConv] = useState(initialConv);
  const [receiverId, setReceiverId] = useState(initialReceiver);
  const [messages, setMessages] = useState<any[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [userId, setUserId] = useState('');
  const socketRef = useRef<Socket | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const token = typeof window !== 'undefined' ? localStorage.getItem('autoassist_token') : '';

  useEffect(() => {
    try {
      const u = JSON.parse(localStorage.getItem('autoassist_user') || '{}');
      setUserId(u.id || u._id || '');
    } catch {}
  }, []);

  const fetchConversations = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API}/chat/conversations`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      setConversations(data.data || []);
    } catch {}
  }, [token]);

  const fetchMessages = useCallback(async (convId: string) => {
    if (!token || !convId) return;
    try {
      const res = await fetch(`${API}/chat/${convId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      setMessages(data.data || []);
    } catch {}
  }, [token]);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  useEffect(() => {
    if (activeConv) {
      fetchMessages(activeConv);
    }
  }, [activeConv, fetchMessages]);

  useEffect(() => {
    if (!token) return;
    const socket = io(SOCKET_URL, { auth: { token } });
    socketRef.current = socket;

    if (activeConv) {
      socket.emit('join_chat', activeConv);
    }

    socket.on('new_message', (msg: any) => {
      if (msg?.conversationId === activeConv) {
        setMessages((prev) => (prev.some((m) => m._id === msg._id) ? prev : [...prev, msg]));
      }
      fetchConversations();
    });

    return () => {
      socket.disconnect();
    };
  }, [token, activeConv, fetchConversations]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || !activeConv || !receiverId) return;
    setSending(true);
    try {
      const res = await fetch(`${API}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ conversationId: activeConv, receiverId, text }),
      });
      const data = await res.json();
      if (res.ok && data.data) {
        setMessages((prev) => [...prev, data.data]);
        socketRef.current?.emit('send_message', { conversationId: activeConv, message: data.data });
        setText('');
        fetchConversations();
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
          <MessageSquare className="w-6 h-6 text-sky-600" /> Messages
        </h2>
        <p className="text-sm text-slate-500 mt-1">Real-time chat with mechanics & customers via Socket.IO</p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm grid grid-cols-1 md:grid-cols-3 h-[560px] overflow-hidden">
        {/* Conversations list */}
        <div className="border-r border-slate-200 overflow-y-auto">
          <div className="px-4 py-3 border-b border-slate-100 text-xs font-semibold text-slate-500 uppercase">
            Conversations
          </div>
          {conversations.length === 0 && !activeConv ? (
            <p className="p-6 text-sm text-slate-400 text-center">
              No conversations yet. Open a service request to chat with the assigned mechanic.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {conversations.map((c) => {
                const other = c.senderId?._id === userId ? c.receiverId : c.senderId;
                return (
                  <button
                    key={c.conversationId}
                    onClick={() => {
                      setActiveConv(c.conversationId);
                      setReceiverId(other?._id || '');
                    }}
                    className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition ${
                      activeConv === c.conversationId ? 'bg-sky-50 border-l-4 border-sky-600' : ''
                    }`}
                  >
                    <p className="font-medium text-sm text-slate-800 flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-slate-400" /> {other?.name || 'Participant'}
                    </p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">{c.text}</p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Message thread */}
        <div className="md:col-span-2 flex flex-col h-full">
          {!activeConv ? (
            <div className="flex-1 flex items-center justify-center text-sm text-slate-400">
              Select a conversation to view messages
            </div>
          ) : (
            <>
              <div className="px-4 py-3 border-b border-slate-100 text-xs text-slate-500 font-mono">
                Conversation: {activeConv}
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/50">
                {messages.map((m) => {
                  const isMine = (m.senderId?._id || m.senderId) === userId;
                  return (
                    <div key={m._id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[75%] rounded-xl px-4 py-2.5 text-sm ${
                        isMine ? 'bg-sky-600 text-white' : 'bg-white border border-slate-200 text-slate-800'
                      }`}>
                        {!isMine && <p className="text-[11px] font-semibold text-sky-600 mb-0.5">{m.senderId?.name}</p>}
                        <p>{m.text}</p>
                        <p className={`text-[10px] mt-1 ${isMine ? 'text-sky-100' : 'text-slate-400'}`}>
                          {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>
              <form onSubmit={handleSend} className="p-3 border-t border-slate-200 flex gap-2 bg-white">
                <input
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Type a message..."
                  className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
                <button
                  type="submit"
                  disabled={sending || !text.trim() || !receiverId}
                  className="px-4 py-2 bg-sky-600 text-white rounded-lg text-sm font-medium hover:bg-sky-700 disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Send className="w-4 h-4" /> Send
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
