'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Bot, Loader2, Send, X } from 'lucide-react';
import { postToApi } from '@/lib/api';
import { useT } from '@/lib/i18n';
import { currentUser } from '@/lib/session';

type Message = { role: 'user' | 'assistant'; content: string; failed?: boolean };

/** Shows the model's **bold** and "* " list markers as text formatting; everything else stays plain text (no HTML). */
function Formatted({ text }: { text: string }) {
  const lines = text.replace(/^\s*[*-]\s+/gm, '• ').split(/(\*\*[^*]+\*\*)/);
  return <>{lines.map((part, i) => (/^\*\*[^*]+\*\*$/.test(part) ? <strong key={i}>{part.slice(2, -2)}</strong> : part))}</>;
}

/** The AI assistant, on every page for signed-in customers and mechanics. The key and the model stay on the server. */
export function AssistantWidget() {
  const t = useT();
  const pathname = usePathname() || '';
  const [role, setRole] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  // The session can start or end on any page
  useEffect(() => {
    setRole(currentUser()?.role ?? null);
  }, [pathname]);
  // Newer browsers return a promise from scrollIntoView, which React must not take for a clean-up function
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [messages, busy]);

  if (!role || role === 'ADMIN' || pathname.startsWith('/admin')) return null;

  const suggestions =
    role === 'MECHANIC'
      ? ['How do I become a verified mechanic?', 'Where is my request?']
      : ['Where is my request?', 'My car does not start', 'meri gari start nahi ho rahi'];

  const ask = async (question: string) => {
    const content = question.trim();
    if (!content || busy) return;
    const history = [...messages.filter((m) => !m.failed), { role: 'user' as const, content }];
    setMessages(history);
    setText('');
    setBusy(true);
    try {
      const { reply } = await postToApi<{ reply: string }>('/assistant', { messages: history.slice(-10), page: pathname });
      setMessages([...history, { role: 'assistant', content: reply }]);
    } catch (err: any) {
      setMessages([...history, { role: 'assistant', content: t(err.message), failed: true }]);
    }
    setBusy(false);
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={t('Open the assistant')}
          className="fixed bottom-5 end-5 z-[60] w-14 h-14 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg flex items-center justify-center"
        >
          <Bot className="w-7 h-7" />
        </button>
      )}
      {open && (
        <section
          aria-label={t('AutoAssist assistant')}
          className="fixed z-[60] bottom-0 end-0 sm:bottom-5 sm:end-5 w-full sm:w-[380px] h-[75vh] sm:h-[560px] bg-white sm:rounded-2xl border border-slate-200 shadow-2xl flex flex-col"
        >
          <header className="flex items-center gap-2 px-4 py-3 border-b border-slate-200">
            <span className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center"><Bot className="w-5 h-5" /></span>
            <span className="font-bold text-slate-900">{t('AutoAssist assistant')}</span>
            <button type="button" onClick={() => setOpen(false)} aria-label={t('Close the assistant')} className="ms-auto p-1.5 text-slate-500 hover:text-slate-900">
              <X className="w-5 h-5" />
            </button>
          </header>
          <div className="flex-1 overflow-y-auto p-4 space-y-3 text-sm">
            {messages.length === 0 && (
              <div className="space-y-3">
                <p className="text-slate-600">{t('Ask about repairs, your requests or how the app works. English, اردو or Roman Urdu.')}</p>
                <div className="flex flex-wrap gap-2">
                  {suggestions.map((s) => (
                    <button key={s} type="button" onClick={() => ask(t(s))} className="px-3 py-1.5 rounded-full border border-emerald-200 bg-emerald-50 text-emerald-800 text-xs font-semibold">
                      {t(s)}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-400">{t('The assistant gives general advice. For anything risky, book a mechanic.')}</p>
              </div>
            )}
            {messages.map((m, i) => (
              <p
                key={i}
                dir="auto"
                translate="no"
                className={`whitespace-pre-wrap rounded-2xl px-3 py-2 max-w-[85%] ${
                  m.role === 'user'
                    ? 'ms-auto bg-emerald-600 text-white'
                    : m.failed
                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                      : 'bg-slate-100 text-slate-800'
                }`}
              >
                {m.role === 'assistant' ? <Formatted text={m.content} /> : m.content}
              </p>
            ))}
            {busy && (
              <p className="flex items-center gap-2 text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> {t('Thinking…')}</p>
            )}
            <div ref={end} />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(text);
            }}
            className="flex items-center gap-2 p-3 border-t border-slate-200"
          >
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={1500}
              dir="auto"
              placeholder={t('Type your question…')}
              aria-label={t('Type your question…')}
              className="flex-1 px-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
            <button type="submit" disabled={busy || !text.trim()} aria-label={t('Send')} className="p-2.5 rounded-xl bg-emerald-600 text-white disabled:opacity-50">
              <Send className="w-5 h-5 rtl:-scale-x-100" />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
