'use client';

import React, { useEffect, useState } from 'react';
import { History, Wrench, TrendingUp, TrendingDown, Minus, Car } from 'lucide-react';
import { fetchFromApi } from '@/lib/api';
import { rupees } from '@/lib/bidding';

interface RepairRecord {
  _id: string;
  serviceCategory: string;
  description: string;
  partsUsed?: { name: string; cost: number }[];
  laborCost: number;
  totalCost: number;
  serviceDate: string;
  confirmedFault?: string;
  marketAvg?: number | null;
  vsMarket?: 'above' | 'below' | 'normal';
  vehicleId?: { make: string; model: string; year: number; licensePlate: string };
  mechanicId?: { name: string; phone: string };
}

export default function HistoryPage() {
  const [records, setRecords] = useState<RepairRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchFromApi<RepairRecord[]>('/repair-history')
      .then(setRecords)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const totalSpent = records.reduce((s, r) => s + (r.totalCost || 0), 0);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-800">Repair History</h2>
        <p className="text-sm text-slate-500 mt-1">Your complete vehicle service and repair records</p>
      </div>

      {/* Summary */}
      {records.length > 0 && (
        <div className="grid grid-cols-3 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500 uppercase tracking-wide">Total Services</p>
            <p className="text-2xl font-bold text-slate-800 mt-1">{records.length}</p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500 uppercase tracking-wide">Total Spent</p>
            <p className="text-2xl font-bold text-slate-800 mt-1">{rupees(totalSpent)}</p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500 uppercase tracking-wide">Avg Cost</p>
            <p className="text-2xl font-bold text-slate-800 mt-1">{rupees(Math.round(totalSpent / records.length))}</p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="h-28 bg-slate-100 rounded-xl animate-pulse" />)}</div>
      ) : error ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>
      ) : records.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border border-dashed border-slate-300">
          <History className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 font-medium">No repair history yet</p>
          <p className="text-sm text-slate-400 mt-1">Completed service records will appear here</p>
        </div>
      ) : (
        <div className="space-y-3">
          {records.map((r) => (
            <div key={r._id} className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-4 flex-1 min-w-0">
                  <div className="bg-sky-50 p-2.5 rounded-xl flex-shrink-0">
                    <Wrench className="w-5 h-5 text-sky-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="text-sm font-semibold text-slate-800">{r.serviceCategory?.replace(/_/g, ' ')}</span>
                      {r.vehicleId && (
                        <span className="text-xs text-slate-400 flex items-center gap-1">
                          <Car className="w-3 h-3" /> {r.vehicleId.year} {r.vehicleId.make} {r.vehicleId.model}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-slate-600 line-clamp-2 mb-2">{r.description}</p>
                    {r.confirmedFault && <p className="text-sm text-slate-700 mt-1">Fault found: {r.confirmedFault}</p>}
                    {r.partsUsed && r.partsUsed.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mb-2">
                        {r.partsUsed.map((p, i) => (
                          <span key={i} className="text-xs px-2 py-0.5 bg-slate-100 text-slate-600 rounded-full">{p.name} · {rupees(p.cost)}</span>
                        ))}
                      </div>
                    )}
                    <div className="flex items-center gap-4 text-xs text-slate-400">
                      {r.mechanicId && <span>🔧 {r.mechanicId.name}</span>}
                      <span>{new Date(r.serviceDate).toLocaleDateString()}</span>
                    </div>
                  </div>
                </div>

                <div className="text-right flex-shrink-0">
                  <p className="text-lg font-bold text-slate-800">{rupees(r.totalCost)}</p>
                  <p className="text-xs text-slate-400">Labour: {rupees(r.laborCost)}</p>

                  {/* Market comparison */}
                  {r.marketAvg !== null && r.marketAvg !== undefined && (
                    <div className="mt-2">
                      {r.vsMarket === 'above' && (
                        <div className="flex items-center gap-1 text-xs text-orange-600 bg-orange-50 rounded-lg px-2 py-1">
                          <TrendingUp className="w-3 h-3" /> Unusually high, usual is about ({rupees(r.marketAvg)})
                        </div>
                      )}
                      {r.vsMarket === 'below' && (
                        <div className="flex items-center gap-1 text-xs text-green-600 bg-green-50 rounded-lg px-2 py-1">
                          <TrendingDown className="w-3 h-3" /> Unusually low, usual is about ({rupees(r.marketAvg)})
                        </div>
                      )}
                      {r.vsMarket === 'normal' && (
                        <div className="flex items-center gap-1 text-xs text-slate-500 bg-slate-50 rounded-lg px-2 py-1">
                          <Minus className="w-3 h-3" /> Usual price, about ({rupees(r.marketAvg)})
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
