'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { useLanguage } from '@/lib/i18n';

/** The browser's speech recognition; Chrome and Edge have it, Firefox does not. Speech goes to the browser's own service. */
const Recognition = (): any => (typeof window === 'undefined' ? null : (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null);

/**
 * A microphone button that turns speech into text, in Urdu or English (the page language). Each finished sentence is
 * handed to [onText]; the button is hidden where the browser cannot listen.
 */
export function VoiceButton({ onText, className = '' }: { onText: (text: string) => void; className?: string }) {
  const { language } = useLanguage();
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState('');
  const recognition = useRef<any>(null);
  const callback = useRef(onText);
  callback.current = onText;

  useEffect(() => {
    setSupported(!!Recognition());
    return () => recognition.current?.abort();
  }, []);

  if (!supported) return null;

  const toggle = () => {
    if (listening) {
      recognition.current?.stop();
      return;
    }
    const Speech = Recognition();
    const listener = new Speech();
    listener.lang = language === 'ur' ? 'ur-PK' : 'en-PK';
    listener.interimResults = false;
    listener.continuous = true;
    listener.onresult = (event: any) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) callback.current(event.results[i][0].transcript.trim());
      }
    };
    listener.onerror = (event: any) => setProblem(event.error === 'not-allowed' ? 'Allow the microphone to speak' : 'Could not hear you. Please try again.');
    listener.onend = () => setListening(false);
    recognition.current = listener;
    setProblem('');
    listener.start();
    setListening(true);
  };

  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <button
        type="button"
        onClick={toggle}
        aria-pressed={listening}
        aria-label={listening ? 'Stop speaking' : 'Speak instead of typing'}
        title={listening ? 'Stop speaking' : 'Speak instead of typing'}
        className={`p-2 rounded-full border ${listening ? 'bg-rose-600 border-rose-600 text-white animate-pulse' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`}
      >
        {listening ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
      </button>
      {listening && <span className="text-xs text-rose-700 font-medium">Listening…</span>}
      {problem && <span role="alert" className="text-xs text-rose-700">{problem}</span>}
    </span>
  );
}

/** Adds a spoken sentence to what was already typed. */
export const appendSpoken = (current: string, spoken: string) => (current.trim() ? `${current.trim()} ${spoken}` : spoken);
