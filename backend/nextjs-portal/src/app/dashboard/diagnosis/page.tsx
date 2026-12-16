'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { PhotoCheck } from '@/components/ai/PhotoCheck';
import { appendSpoken, VoiceButton } from '@/components/ai/VoiceButton';
import { Stethoscope, AlertTriangle, AlertCircle, Info, CheckCircle, ArrowRight, History, Car } from 'lucide-react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

const SYMPTOM_OPTIONS = [
  "Engine won't start",
  'Brakes squeaking',
  'Engine overheating',
  'Battery draining fast',
  'AC not cooling',
  'Check engine light on',
  'Rough idle / misfiring',
  'Oil leak visible',
  'Strange knocking noise',
  'Steering pulling to one side',
  'Excessive vibration',
  'Smoke from engine',
];

const SEVERITY_CONFIG: Record<string, { color: string; bg: string; icon: React.ComponentType<any>; label: string }> = {
  CRITICAL: { color: 'text-red-700', bg: 'bg-red-50 border-red-200', icon: AlertTriangle, label: 'CRITICAL' },
  HIGH: { color: 'text-orange-700', bg: 'bg-orange-50 border-orange-200', icon: AlertCircle, label: 'HIGH' },
  MEDIUM: { color: 'text-amber-700', bg: 'bg-amber-50 border-amber-200', icon: Info, label: 'MEDIUM' },
  LOW: { color: 'text-green-700', bg: 'bg-green-50 border-green-200', icon: CheckCircle, label: 'LOW' },
};

interface DiagnosisResult {
  matched: boolean;
  sessionId?: string;
  severity?: string;
  possibleCauses?: string[];
  recommendedAction?: string;
  serviceCategory?: string;
  results?: { rule: any; matchCount: number }[];
}

interface Vehicle { _id: string; make: string; model: string; year: number; }

export default function DiagnosisPage() {
  const [step, setStep] = useState<'select' | 'result'>('select');
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [selectedVehicle, setSelectedVehicle] = useState('');
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [ownWords, setOwnWords] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DiagnosisResult | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);

  const token = typeof window !== 'undefined' ? localStorage.getItem('autoassist_token') : '';

  useEffect(() => {
    // Load vehicles
    fetch(`${API}/vehicles`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json())
      .then(d => setVehicles(d.data || []));

    // Load diagnosis history
    fetch(`${API}/diagnosis/history`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json())
      .then(d => { setHistory(d.data || []); setHistoryLoading(false); });
  }, [token]);

  const toggleSymptom = (s: string) => {
    setSelectedSymptoms(prev => prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s]);
  };

  const runDiagnosis = async () => {
    const symptoms = [...selectedSymptoms, ...(ownWords.trim() ? [ownWords.trim()] : [])];
    if (symptoms.length === 0) return;
    setLoading(true);
    try {
      const body: any = { symptoms };
      if (selectedVehicle) body.vehicleId = selectedVehicle;
      const res = await fetch(`${API}/diagnosis/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      setResult(data.data);
      setStep('result');
    } catch {
      alert('Failed to run diagnosis. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const reset = () => { setStep('select'); setResult(null); setSelectedSymptoms([]); setOwnWords(''); setSelectedVehicle(''); };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-2xl font-bold text-slate-800">Car Diagnosis</h2>
        <p className="text-sm text-slate-500 mt-1">Select your symptoms to get a rule-based diagnosis</p>
      </div>

      {step === 'select' && <PhotoCheck />}

      {step === 'select' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-5">
          {/* Vehicle selector */}
          <div>
            <label className="text-sm font-medium text-slate-700 block mb-2">Which vehicle? (optional)</label>
            <select value={selectedVehicle} onChange={e => setSelectedVehicle(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500">
              <option value="">Select a vehicle...</option>
              {vehicles.map(v => (
                <option key={v._id} value={v._id}>{v.year} {v.make} {v.model}</option>
              ))}
            </select>
          </div>

          {/* Symptom checkboxes */}
          <div>
            <label className="text-sm font-medium text-slate-700 block mb-3">
              Select all symptoms you're experiencing *
              {selectedSymptoms.length > 0 && (
                <span className="ml-2 text-sky-600">({selectedSymptoms.length} selected)</span>
              )}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {SYMPTOM_OPTIONS.map(s => (
                <label key={s} className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition ${
                  selectedSymptoms.includes(s)
                    ? 'bg-sky-50 border-sky-300 text-sky-800'
                    : 'border-slate-200 hover:border-slate-300 text-slate-700'
                }`}>
                  <input type="checkbox" checked={selectedSymptoms.includes(s)} onChange={() => toggleSymptom(s)}
                    className="mt-0.5 accent-sky-600 cursor-pointer" />
                  <span className="text-sm leading-tight">{s}</span>
                </label>
              ))}
            </div>
          </div>

          <label className="block">
            <span className="text-sm font-medium text-slate-700 mb-2 flex items-center justify-between gap-2">
              Or describe it in your own words
              <VoiceButton onText={(spoken) => setOwnWords((current) => appendSpoken(current, spoken).slice(0, 300))} />
            </span>
            <textarea rows={2} maxLength={300} value={ownWords} onChange={(e) => setOwnWords(e.target.value)} placeholder="For example: gari garam ho rahi hai aur dhuan nikal raha hai" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm resize-none" />
          </label>
          <button onClick={runDiagnosis} disabled={(selectedSymptoms.length === 0 && !ownWords.trim()) || loading}
            className="w-full flex items-center justify-center gap-2 py-3 bg-sky-600 text-white rounded-lg font-medium hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed transition">
            {loading ? (
              <><span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> Analysing…</>
            ) : (
              <><Stethoscope className="w-5 h-5" /> Run Diagnosis</>
            )}
          </button>
        </div>
      )}

      {step === 'result' && result && (
        <div className="space-y-4">
          {!result.matched ? (
            <div className="bg-slate-50 rounded-xl border border-slate-200 p-6 text-center">
              <Stethoscope className="w-10 h-10 text-slate-400 mx-auto mb-2" />
              <p className="font-medium text-slate-700">No matching diagnosis rules found</p>
              <p className="text-sm text-slate-500 mt-1">Try selecting different symptoms or consult a certified mechanic</p>
              <button onClick={reset} className="mt-4 px-4 py-2 bg-sky-600 text-white rounded-lg text-sm font-medium hover:bg-sky-700">
                Try Again
              </button>
            </div>
          ) : (
            <>
              {/* Overall result */}
              {result.severity && (() => {
                const cfg = SEVERITY_CONFIG[result.severity] || SEVERITY_CONFIG.LOW;
                const Icon = cfg.icon;
                return (
                  <div className={`rounded-xl border p-5 ${cfg.bg}`}>
                    <div className="flex items-center gap-2 mb-3">
                      <Icon className={`w-5 h-5 ${cfg.color}`} />
                      <span className={`text-sm font-bold uppercase tracking-wide ${cfg.color}`}>
                        Severity: {cfg.label}
                      </span>
                    </div>
                    {result.possibleCauses && result.possibleCauses.length > 0 && (
                      <div className="mb-3">
                        <p className="text-sm font-semibold text-slate-700 mb-1">Possible Causes:</p>
                        <ul className="space-y-1">
                          {result.possibleCauses.map((c, i) => (
                            <li key={i} className="text-sm text-slate-700 flex items-start gap-2">
                              <span className="text-slate-400 mt-0.5">•</span> {c}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {result.recommendedAction && (
                      <div className="bg-white/70 rounded-lg p-3 text-sm text-slate-700">
                        <p className="font-medium mb-0.5">Recommended Action:</p>
                        <p>{result.recommendedAction}</p>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Matched rules */}
              {result.results && result.results.length > 0 && (
                <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
                  <h3 className="font-semibold text-slate-800 mb-3">Matched Conditions ({result.results.length})</h3>
                  <div className="space-y-3">
                    {result.results.map((r, i) => {
                      const cfg = SEVERITY_CONFIG[r.rule.severity] || SEVERITY_CONFIG.LOW;
                      const Icon = cfg.icon;
                      return (
                        <div key={i} className="border border-slate-100 rounded-lg p-4">
                          <div className="flex items-center gap-2 mb-2">
                            <Icon className={`w-4 h-4 ${cfg.color}`} />
                            <span className={`text-xs font-bold ${cfg.color}`}>{r.rule.severity}</span>
                            <span className="text-xs text-slate-400">· {r.matchCount} symptom{r.matchCount !== 1 ? 's' : ''} matched</span>
                          </div>
                          <p className="text-sm font-medium text-slate-700">{r.rule.question}</p>
                          <ul className="mt-2 space-y-0.5">
                            {r.rule.possibleCauses?.map((c: string, j: number) => (
                              <li key={j} className="text-xs text-slate-500 flex gap-1.5"><span>•</span>{c}</li>
                            ))}
                          </ul>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Disclaimer */}
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-800">
                <p className="font-semibold mb-1">⚠️ Important Disclaimer</p>
                <p>These are <strong>possible causes</strong> based on reported symptoms only. This is <strong>not a professional mechanical diagnosis</strong>. Always consult a certified mechanic before making repair decisions. If your vehicle poses any risk to safety, contact emergency services immediately.</p>
              </div>

              {/* Actions */}
              <div className="flex gap-3">
                <button onClick={reset} className="flex-1 py-2.5 border border-slate-300 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50 transition">
                  Run Again
                </button>
                {result.sessionId && (
                  <Link
                    href={`/dashboard/requests/new?diagnosisId=${result.sessionId}&category=${result.serviceCategory || ''}`}
                    className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-sky-600 text-white rounded-lg text-sm font-medium hover:bg-sky-700 transition">
                    Create Service Request <ArrowRight className="w-4 h-4" />
                  </Link>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Diagnosis History */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
          <History className="w-4 h-4 text-slate-400" />
          <h3 className="font-semibold text-slate-800">Previous Diagnoses</h3>
        </div>
        <div className="p-5">
          {historyLoading ? (
            <div className="space-y-2">{[1,2].map(i => <div key={i} className="h-14 bg-slate-100 rounded-lg animate-pulse" />)}</div>
          ) : history.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-4">No diagnosis history yet</p>
          ) : (
            <div className="space-y-3">
              {history.map((h, i) => {
                const cfg = SEVERITY_CONFIG[h.severity] || SEVERITY_CONFIG.LOW;
                return (
                  <div key={i} className="flex items-start gap-3 p-3 rounded-lg border border-slate-100">
                    <div className={`w-2 h-2 mt-1.5 rounded-full flex-shrink-0 ${
                      h.severity === 'CRITICAL' ? 'bg-red-500' : h.severity === 'HIGH' ? 'bg-orange-500' : h.severity === 'MEDIUM' ? 'bg-amber-500' : 'bg-green-500'
                    }`} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-xs font-bold ${cfg.color}`}>{h.severity}</span>
                        {h.vehicleId && (
                          <span className="text-xs text-slate-400 flex items-center gap-1">
                            <Car className="w-3 h-3" />
                            {h.vehicleId.year} {h.vehicleId.make} {h.vehicleId.model}
                          </span>
                        )}
                        <span className="text-xs text-slate-400 ml-auto">
                          {new Date(h.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1 truncate">
                        Symptoms: {h.symptoms?.join(', ')}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{h.recommendedAction}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
