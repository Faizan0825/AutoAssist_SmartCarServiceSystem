'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ClipboardList, Plus } from 'lucide-react';
import { StatusBadge } from '@/components/StatusBadge';
import { fetchFromApi } from '@/lib/api';
import { ACTIVE_STATUSES, carLabel, categoryLabel, isBiddingOpen, rupees } from '@/lib/bidding';
import { currentUser } from '@/lib/session';

const NEW_REQUEST = '/dashboard/user?request=new';

export default function RequestsPage() {
  const [requests, setRequests] = useState<any[] | null>(null);
  const [showPast, setShowPast] = useState(false);
  const [error, setError] = useState('');
  const isCustomer = currentUser()?.role === 'CUSTOMER';

  useEffect(() => {
    fetchFromApi<{ requests: any[] }>('/requests?limit=100')
      .then((data) => setRequests(data.requests.filter((r) => isCustomer || !isBiddingOpen(r.status))))
      .catch((err) => setError(err.message));
  }, [isCustomer]);

  const visible = (requests || []).filter((r) => ACTIVE_STATUSES.includes(r.status) !== showPast);

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-bold text-slate-900">{isCustomer ? 'My requests' : 'My jobs'}</h2>
        {isCustomer && (
          <Link href={NEW_REQUEST} className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 text-white rounded-xl text-sm font-bold hover:bg-emerald-700">
            <Plus className="w-4 h-4" /> New request
          </Link>
        )}
      </div>

      <div className="flex gap-2" role="group" aria-label="Show">
        {[false, true].map((past) => (
          <button
            key={String(past)}
            type="button"
            aria-pressed={showPast === past}
            onClick={() => setShowPast(past)}
            className={`px-4 py-2 rounded-full border text-sm font-semibold ${showPast === past ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white border-slate-200 text-slate-600'}`}
          >
            {past ? 'Past' : 'Active'}
          </button>
        ))}
      </div>

      {error ? (
        <p role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</p>
      ) : !requests ? (
        <div className="space-y-3">{[1, 2, 3].map((i) => <div key={i} className="h-24 bg-slate-100 rounded-2xl animate-pulse" />)}</div>
      ) : visible.length === 0 ? (
        <div className="text-center py-14 bg-white rounded-2xl border border-dashed border-slate-300">
          <ClipboardList className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-600">{showPast ? 'Nothing here yet' : isCustomer ? 'You have no active request' : 'You have no active job'}</p>
        </div>
      ) : (
        visible.map((r) => (
          <Link key={r._id} href={`/dashboard/requests/${r._id}`} className="flex items-start justify-between gap-4 bg-white rounded-2xl border border-slate-200 p-4 hover:border-emerald-400">
            <span className="min-w-0">
              <span className="block font-bold text-slate-900">{carLabel(r)}</span>
              <span className="block text-sm text-slate-600 truncate">{categoryLabel(r.serviceCategory)}: {r.description}</span>
              <span className="block text-xs text-slate-500 mt-1">
                {r.requestNumber} · {new Date(r.createdAt).toLocaleDateString('en-PK')}
                {isCustomer && isBiddingOpen(r.status) && ` · ${r.offersCount} offer${r.offersCount === 1 ? '' : 's'}`}
              </span>
            </span>
            <span className="text-right shrink-0 space-y-1">
              <StatusBadge status={r.status} />
              {(r.agreedPrice || r.offeredBudget) && <span className="block font-bold text-slate-900">{rupees(r.agreedPrice || r.offeredBudget)}</span>}
            </span>
          </Link>
        ))
      )}
    </div>
  );
}
