'use client';

import React, { useState } from 'react';
import { postToApi } from '@/lib/api';
import { rupees } from '@/lib/bidding';
import { OfferCard } from './OfferCard';

const SORTS: Record<string, { label: string; compare: (a: any, b: any) => number }> = {
  best: { label: 'Best match', compare: (a, b) => (b.score || 0) - (a.score || 0) },
  price: { label: 'Lowest price', compare: (a, b) => a.totalCost - b.totalCost },
  rating: { label: 'Highest rating', compare: (a, b) => (b.mechanicId?.avgRating || 0) - (a.mechanicId?.avgRating || 0) },
  distance: { label: 'Nearest', compare: (a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity) || 0 },
  arrival: { label: 'Fastest arrival', compare: (a, b) => a.estimatedArrivalMinutes - b.estimatedArrivalMinutes },
};

interface OfferListProps {
  request: any;
  bids: any[];
  /** Loads the request and the offers again. */
  onChanged: () => Promise<unknown>;
}

/** All open offers for a request. The customer compares them and makes the choice. */
export function OfferList({ request, bids, onChanged }: OfferListProps) {
  const [sortBy, setSortBy] = useState('best');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const offers = bids.filter((bid) => bid.status === 'PENDING').sort(SORTS[sortBy].compare);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (err: any) {
      setError(err.message);
    }
    await onChanged().catch(() => {});
    setBusy(false);
  };

  const accept = (bid: any) => {
    const name = bid.mechanicId?.name || 'this mechanic';
    if (!confirm(`Book ${name} for ${rupees(bid.totalCost)}? The other offers will be closed.`)) return;
    run(() => postToApi('/bids/accept', { bidId: bid._id, expectedTotal: bid.totalCost }));
  };

  return (
    <section className="space-y-3" aria-live="polite">
      <h3 className="font-bold text-slate-900">
        {offers.length === 0 ? 'Waiting for offers…' : `${offers.length} mechanic${offers.length === 1 ? '' : 's'} sent an offer`}
      </h3>
      {offers.length > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Sort offers">
          {Object.entries(SORTS).map(([key, { label }]) => (
            <button
              key={key}
              type="button"
              aria-pressed={sortBy === key}
              onClick={() => setSortBy(key)}
              className={`px-3 py-1.5 rounded-full border text-xs font-semibold transition ${
                sortBy === key ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {error && <p role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</p>}
      {offers.length === 0 && (
        <div className="py-10 px-6 text-center text-sm text-slate-500 border border-dashed border-slate-300 rounded-2xl">
          Each mechanic can accept your price or send their own. You can raise your price at any time.
        </div>
      )}
      {offers.map((bid) => (
        <OfferCard
          key={bid._id}
          bid={bid}
          requestId={request._id}
          offeredBudget={request.offeredBudget}
          busy={busy}
          onAccept={() => accept(bid)}
          onDecline={() => run(() => postToApi(`/bids/${bid._id}/reject`, {}, 'PATCH'))}
          onCounter={(amount) => run(() => postToApi(`/bids/${bid._id}/counter`, { amount }))}
        />
      ))}
    </section>
  );
}
