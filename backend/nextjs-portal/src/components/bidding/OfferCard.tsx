'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { BadgeCheck, Clock, MapPin, MessageSquare, Star } from 'lucide-react';
import { TrustBadges } from '@/components/trust/TrustBadges';
import { chatHref, rupees } from '@/lib/bidding';

interface OfferCardProps {
  bid: any;
  requestId: string;
  offeredBudget?: number;
  busy: boolean;
  onAccept: () => void;
  onDecline: () => void;
  onCounter: (amount: number) => Promise<void>;
}

/** One mechanic's bid, as the customer sees it. */
export function OfferCard({ bid, requestId, offeredBudget, busy, onAccept, onDecline, onCounter }: OfferCardProps) {
  const [counter, setCounter] = useState<string | null>(null);
  const mechanic = bid.mechanicId || {};
  const difference = offeredBudget ? bid.totalCost - offeredBudget : 0;

  return (
    <article className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-11 h-11 rounded-full bg-slate-900 text-emerald-400 font-bold flex items-center justify-center shrink-0">
            {mechanic.name?.[0] || 'M'}
          </div>
          <div className="min-w-0">
            <Link href={`/dashboard/mechanics/${mechanic._id}`} className="font-bold text-slate-900 hover:underline">
              {mechanic.name || 'Mechanic'}
            </Link>
            {mechanic.verificationStatus === 'VERIFIED' && !mechanic.badges && (
              <span className="ml-1.5 text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-0.5">
                <BadgeCheck className="w-3.5 h-3.5" /> Verified
              </span>
            )}
            {mechanic.workshopName && <p className="text-xs text-slate-500 truncate">{mechanic.workshopName}</p>}
            {mechanic.badges?.length > 0 && (
              <div className="mt-1">
                <TrustBadges badges={mechanic.badges} />
              </div>
            )}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 mt-1">
              <span className="flex items-center gap-1 font-semibold">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                {mechanic.totalReviews ? `${mechanic.avgRating.toFixed(1)} (${mechanic.totalReviews})` : 'New'}
              </span>
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-400" /> Arrives in {bid.estimatedArrivalMinutes} min
              </span>
              {bid.distanceKm != null && (
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" /> {bid.distanceKm} km
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="text-right shrink-0">
          <p className="text-xl font-extrabold text-slate-900">{rupees(bid.totalCost)}</p>
          {offeredBudget ? (
            <p className={`text-[11px] font-semibold ${difference > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
              {difference === 0 ? 'Your price' : `${rupees(Math.abs(difference))} ${difference > 0 ? 'more' : 'less'}`}
            </p>
          ) : null}
        </div>
      </div>

      <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1">
        {mechanic.experienceYears > 0 && <span>{mechanic.experienceYears} years experience ·</span>}
        <span>
          {mechanic.completedJobs || 0} job{mechanic.completedJobs === 1 ? '' : 's'} done
        </span>
        {mechanic.specializations?.length > 0 && <span>· {mechanic.specializations.slice(0, 3).join(', ')}</span>}
        <Link href={`/dashboard/mechanics/${mechanic._id}`} className="font-semibold text-emerald-700 hover:underline">
          View profile
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
        {bid.recommendationLabel && (
          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">{bid.recommendationLabel}</span>
        )}
        {!bid.acceptedCustomerBudget && (
          <span>
            Labour {rupees(bid.laborCost)} · Parts {rupees(bid.partsCost)}
            {bid.inspectionFee ? ` · Inspection ${rupees(bid.inspectionFee)}` : ''}
          </span>
        )}
        <span>{bid.partsIncluded === false ? 'Parts not included' : 'Parts included'}</span>
        <span>Repair about {bid.estimatedCompletionMinutes || 60} min</span>
      </div>

      {bid.note && <p className="text-sm text-slate-600 bg-slate-50 px-3 py-2 rounded-xl">{bid.note}</p>}

      {bid.counterAmount ? (
        <p className="text-sm text-sky-800 bg-sky-50 border border-sky-200 px-3 py-2 rounded-xl">
          You suggested <strong>{rupees(bid.counterAmount)}</strong>. Waiting for {mechanic.name || 'the mechanic'} to answer.
        </p>
      ) : counter !== null ? (
        <form
          className="flex items-center gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            await onCounter(Number(counter));
            setCounter(null);
          }}
        >
          <input
            type="number"
            required
            autoFocus
            min={1}
            step={1}
            aria-label="Your price in rupees"
            value={counter}
            onChange={(e) => setCounter(e.target.value)}
            className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold"
          />
          <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-bold disabled:opacity-50">
            Send price
          </button>
          <button type="button" onClick={() => setCounter(null)} className="px-2 py-2 text-sm text-slate-600">
            Cancel
          </button>
        </form>
      ) : (
        <button type="button" onClick={() => setCounter(String(offeredBudget || bid.totalCost))} className="text-sm font-semibold text-emerald-700 hover:underline">
          Suggest another price
        </button>
      )}

      <div className="flex items-center gap-2">
        <Link href={chatHref(requestId, mechanic._id)} aria-label={`Chat with ${mechanic.name}`} className="p-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50">
          <MessageSquare className="w-4 h-4" />
        </Link>
        <button type="button" disabled={busy} onClick={onDecline} className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold disabled:opacity-50">
          Decline
        </button>
        <button type="button" disabled={busy} onClick={onAccept} className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold disabled:opacity-50">
          Accept
        </button>
      </div>
    </article>
  );
}
