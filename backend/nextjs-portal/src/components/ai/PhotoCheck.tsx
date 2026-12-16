'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Camera, CheckCircle2, Info, Sparkles } from 'lucide-react';
import { PrivateFile } from '@/components/PrivateFile';
import { postToApi, uploadFile } from '@/lib/api';
import { categoryLabel } from '@/lib/bidding';
import { useConfig } from '@/lib/config';
import { useLanguage } from '@/lib/i18n';
import { appendSpoken, VoiceButton } from './VoiceButton';

const DRIVING: Record<string, { text: string; style: string; icon: React.ElementType }> = {
  YES: { text: 'You can drive to a workshop', style: 'bg-emerald-50 border-emerald-200 text-emerald-800', icon: CheckCircle2 },
  CAREFUL: { text: 'Drive carefully and get it checked soon', style: 'bg-amber-50 border-amber-200 text-amber-800', icon: Info },
  NO: { text: 'Do not drive. Ask a mechanic to come to you.', style: 'bg-rose-50 border-rose-200 text-rose-800', icon: AlertTriangle },
};
const SEVERITY_STYLE: Record<string, string> = { HIGH: 'text-rose-700', MEDIUM: 'text-amber-700', LOW: 'text-emerald-700' };

/** The customer takes a photo of the problem (a warning light, a leak, a tyre) and the AI says what it may be. */
export function PhotoCheck() {
  const config = useConfig();
  const { language } = useLanguage();
  const [photo, setPhoto] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<any>(null);

  const choose = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setResult(null);
    setBusy(true);
    try {
      setPhoto(await uploadFile(file, 'REQUEST'));
    } catch (err: any) {
      setError(err.message);
    }
    setBusy(false);
  };

  const check = async () => {
    if (!photo) return;
    setBusy(true);
    setError('');
    try {
      // The page language; Roman Urdu when the customer wrote their note in Latin letters while the page is in Urdu
      const answerIn = language === 'ur' ? (note && /^[\x00-\x7F]+$/.test(note) ? 'roman' : 'ur') : 'en';
      setResult(await postToApi('/assistant/photo', { fileId: photo, language: answerIn, note: note.trim() || undefined }));
    } catch (err: any) {
      setError(err.message);
    }
    setBusy(false);
  };

  const drive = result && DRIVING[result.safeToDrive];
  const categoryName = (key: string) => config?.categories.find((c) => c.key === key)?.name || categoryLabel(key);

  return (
    <section className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
      <div>
        <h3 className="font-semibold text-slate-800 flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-violet-600" aria-hidden /> Check with a photo
        </h3>
        <p className="text-sm text-slate-500 mt-1">Take a photo of the warning light, leak, tyre or damage. The AI says what it may be.</p>
      </div>

      <div className="flex flex-wrap items-start gap-3">
        {photo && <PrivateFile id={photo} label="Your photo" className="w-28 h-28" />}
        <label className={`w-28 h-28 rounded-xl border border-dashed border-slate-300 flex flex-col items-center justify-center gap-1 text-xs text-slate-500 cursor-pointer hover:border-violet-500 ${busy ? 'opacity-50' : ''}`}>
          <Camera className="w-6 h-6" /> {photo ? 'Another photo' : 'Add a photo'}
          <input type="file" accept="image/jpeg,image/png" capture="environment" disabled={busy} onChange={choose} className="sr-only" />
        </label>
      </div>

      <label className="block text-sm">
        <span className="flex items-center justify-between gap-2 font-medium text-slate-700 mb-1">
          Anything to add? (optional)
          <VoiceButton onText={(spoken) => setNote((current) => appendSpoken(current, spoken).slice(0, 500))} />
        </span>
        <textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example: the light came on after rain" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm resize-none" />
      </label>

      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      <button type="button" onClick={check} disabled={!photo || busy} className="w-full flex items-center justify-center gap-2 py-3 bg-violet-600 text-white rounded-lg font-medium hover:bg-violet-700 disabled:opacity-50">
        {busy ? <><span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Checking…</> : <><Sparkles className="w-5 h-5" /> Check the photo</>}
      </button>

      {result && (
        <div className="space-y-3" aria-live="polite">
          {result.seen && <p className="text-sm text-slate-700" translate="no">{result.seen}</p>}
          {drive && (
            <p className={`flex items-center gap-2 p-3 rounded-lg border text-sm font-semibold ${drive.style}`}>
              <drive.icon className="w-5 h-5 shrink-0" aria-hidden /> {drive.text}
            </p>
          )}
          {result.problems.length > 0 && (
            <ul className="space-y-2">
              {result.problems.map((problem: any, i: number) => (
                <li key={i} className="border border-slate-100 rounded-lg p-3">
                  <p className="text-sm font-semibold text-slate-800" translate="no">
                    {problem.title} <span className={`text-xs font-bold ${SEVERITY_STYLE[problem.severity]}`}>· {problem.severity}</span>
                  </p>
                  <p className="text-sm text-slate-600" translate="no">{problem.explanation}</p>
                </li>
              ))}
            </ul>
          )}
          {result.advice && <p className="text-sm text-slate-700 bg-slate-50 rounded-lg p-3" translate="no">{result.advice}</p>}
          <p className="text-xs text-slate-500">This is a guess from one photo, not a mechanic&apos;s check.</p>
          {result.category && (
            <Link href={`/dashboard/user?request=new&category=${result.category}`} className="block text-center py-2.5 bg-sky-600 text-white rounded-lg text-sm font-medium hover:bg-sky-700">
              {`Book a mechanic for ${categoryName(result.category)}`}
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
