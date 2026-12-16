'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Clock, Plus } from 'lucide-react';
import { BookingPanel } from '@/components/booking/BookingPanel';
import { GoogleMapView } from '@/components/GoogleMapView';
import { CarStartsBadge } from '@/components/bidding/CarStartsBadge';
import { OfferList } from '@/components/bidding/OfferList';
import { RequestForm } from '@/components/bidding/RequestForm';
import { fetchFromApi } from '@/lib/api';
import {
  ACTIVE_STATUSES,
  carLabel,
  categoryLabel,
  connectSocket,
  isBiddingOpen,
  rupees,
} from '@/lib/bidding';

const DEFAULT_PLACE = 'Lahore, Pakistan';
const NEW_REQUEST = 'new';

function useSecondsLeft(expiresAt?: string) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!expiresAt) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);
  return expiresAt ? Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now) / 1000)) : null;
}

export default function UserBiddingPage() {
  const params = useSearchParams();
  const wanted = params.get('request');
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [bids, setBids] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [newOffer, setNewOffer] = useState('');
  const [draftPlace, setDraftPlace] = useState<{ address: string; coords: [number, number] | null }>({
    address: '',
    coords: null,
  });

  const loadRequests = useCallback(async () => {
    const data = await fetchFromApi<{ requests: any[] }>('/requests?limit=50');
    setRequests(data.requests);
    return data.requests;
  }, []);

  const loadBids = useCallback(async (requestId: string) => {
    setBids(await fetchFromApi<any[]>(`/bids/request/${requestId}`));
  }, []);

  useEffect(() => {
    Promise.all([fetchFromApi<any[]>('/vehicles'), loadRequests()])
      .then(([cars, list]) => {
        setVehicles(cars);
        const start = list.find((r) => r._id === wanted) || list.find((r) => ACTIVE_STATUSES.includes(r.status));
        setSelectedId(wanted === NEW_REQUEST ? NEW_REQUEST : start?._id || NEW_REQUEST);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [loadRequests, wanted]);

  // Follow the selected request live: new bids, acceptance and repair progress
  useEffect(() => {
    setBids([]);
    setNewOffer('');
    if (!selectedId || selectedId === NEW_REQUEST) return;

    let active = true;
    const reload = () => {
      Promise.all([loadBids(selectedId), loadRequests()]).catch((err) => active && setError(err.message));
    };

    const socket = connectSocket();
    socket.on('connect', () => {
      socket.emit('join_request', selectedId);
      reload(); // also catches anything missed while disconnected
    });
    for (const event of ['bid_received', 'bid_updated', 'bid_accepted', 'request_updated']) socket.on(event, reload);
    reload();

    return () => {
      active = false;
      socket.disconnect();
    };
  }, [selectedId, loadBids, loadRequests]);

  const request = requests.find((r) => r._id === selectedId);
  const secondsLeft = useSecondsLeft(isBiddingOpen(request?.status) ? request?.expiresAt : undefined);
  const expired = secondsLeft === 0 || request?.status === 'EXPIRED';
  const tabs = requests.filter((r) => ACTIVE_STATUSES.includes(r.status) || r._id === selectedId);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await action();
      if (request) await Promise.all([loadRequests(), loadBids(request._id)]);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const reachedMessage = (count: number) =>
    count > 0
      ? `Your request was sent to ${count} mechanic${count === 1 ? '' : 's'}. Their offers will appear here.`
      : 'No mechanic is available near you right now. Your request stays open in case one comes online.';

  const handleCreated = async (created: any) => {
    setError('');
    setNotice(reachedMessage(created.eligibleMechanicsCount));
    setRequests((list) => [created, ...list]);
    setSelectedId(created._id);
    fetchFromApi<any[]>('/vehicles').then(setVehicles).catch(() => {});
  };

  const sendNewOffer = () =>
    run(async () => {
      const updated = await fetchFromApi<any>(`/requests/${request._id}/offer`, {
        method: 'PATCH',
        body: JSON.stringify({ offeredBudget: Number(newOffer || request.offeredBudget) || undefined, expiresInMinutes: 30 }),
      });
      setNewOffer('');
      setNotice(reachedMessage(updated.eligibleMechanicsCount));
    });

  const cancelRequest = () => {
    if (!confirm('Cancel this request? All offers will be lost.')) return;
    run(async () => {
      await fetchFromApi(`/requests/${request._id}/cancel`, { method: 'PATCH', body: '{}' });
      setNotice('');
      setSelectedId(NEW_REQUEST);
    });
  };

  const selectTab = (id: string) => {
    setNotice('');
    setError('');
    setDraftPlace({ address: '', coords: null });
    setSelectedId(id);
  };

  const coords = request ? request.location?.coordinates : draftPlace.coords;
  const hasCoords = coords?.length === 2;
  const placeText = hasCoords ? `${coords[1]},${coords[0]}` : (request ? request.address : draftPlace.address) || DEFAULT_PLACE;

  if (loading) return <div className="h-96 bg-slate-100 rounded-2xl animate-pulse" />;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Get your car fixed at your price</h2>
        <p className="text-sm text-slate-500 mt-1">
          Tell us about your car and the problem. Compare offers from several mechanics and choose one.
        </p>
      </div>

      {tabs.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {tabs.map((r) => (
            <button
              key={r._id}
              type="button"
              aria-pressed={r._id === selectedId}
              onClick={() => selectTab(r._id)}
              className={`shrink-0 px-3.5 py-2 rounded-full border text-xs font-semibold transition ${
                r._id === selectedId
                  ? 'bg-slate-900 border-slate-900 text-white'
                  : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
              }`}
            >
              {categoryLabel(r.serviceCategory)} · {carLabel(r)}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={selectedId === NEW_REQUEST}
            onClick={() => selectTab(NEW_REQUEST)}
            className={`shrink-0 px-3.5 py-2 rounded-full border text-xs font-semibold flex items-center gap-1 transition ${
              selectedId === NEW_REQUEST
                ? 'bg-slate-900 border-slate-900 text-white'
                : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
            }`}
          >
            <Plus className="w-3.5 h-3.5" /> New request
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          {notice}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <div className="space-y-4 min-w-0">
          {!request ? (
            <RequestForm vehicles={vehicles} onCreated={handleCreated} onLocationChange={setDraftPlace} initialVehicleId={params.get('vehicle') || undefined} initialCategory={params.get('category') || undefined} />
          ) : (
            <>
              <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-bold text-slate-900">{carLabel(request)}</h3>
                    <p className="text-sm text-slate-600 mt-0.5">
                      <span className="font-semibold">{categoryLabel(request.serviceCategory)}:</span> {request.description}
                    </p>
                    <CarStartsBadge value={request.carStarts} />
                    {request.address && <p className="text-xs text-slate-500 mt-1">{request.address}</p>}
                  </div>
                  {request.offeredBudget && (
                    <div className="text-right shrink-0">
                      <p className="text-[11px] text-slate-500">Your price</p>
                      <p className="font-extrabold text-emerald-700">{rupees(request.offeredBudget)}</p>
                    </div>
                  )}
                </div>

                {(isBiddingOpen(request.status) || expired) && (
                  <div className="pt-3 border-t border-slate-100 space-y-3">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold text-slate-700 flex items-center gap-2">
                        {!expired && <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />}
                        {expired ? 'Time for offers is over' : 'Open for offers'}
                      </span>
                      {secondsLeft !== null && !expired && (
                        <span className="text-xs font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full flex items-center gap-1 tabular-nums">
                          <Clock className="w-3 h-3" /> {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        aria-label="New price in rupees"
                        value={newOffer || request.offeredBudget || ''}
                        onChange={(e) => setNewOffer(e.target.value)}
                        className="w-28 px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold text-center"
                      />
                      <button
                        type="button"
                        onClick={() => setNewOffer((o) => String(Number(o || request.offeredBudget || 0) + 500))}
                        className="px-3 py-2 rounded-xl border border-slate-300 text-sm font-bold text-slate-700 hover:bg-slate-50"
                      >
                        +500
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={sendNewOffer}
                        className="flex-1 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold disabled:opacity-40"
                      >
                        {expired ? 'Send again' : newOffer && Number(newOffer) !== request.offeredBudget ? 'Send new price' : 'Give 30 more minutes'}
                      </button>
                    </div>
                    {request.status !== 'EXPIRED' && (
                      <button type="button" disabled={busy} onClick={cancelRequest} className="text-xs font-semibold text-rose-600 hover:underline">
                        Cancel request
                      </button>
                    )}
                  </div>
                )}
              </section>

              {isBiddingOpen(request.status) && (
                <OfferList request={request} bids={bids} onChanged={() => Promise.all([loadRequests(), loadBids(request._id)])} />
              )}
              {request.assignedMechanicId && <BookingPanel requestId={request._id} onChanged={loadRequests} />}
            </>
          )}
        </div>

        <div className="lg:sticky lg:top-4">
          <GoogleMapView
            lat={hasCoords ? coords[1] : 31.5204}
            lng={hasCoords ? coords[0] : 74.3587}
            queryText={placeText}
            heightClass="h-64 lg:h-[560px]"
          />
        </div>
      </div>
    </div>
  );
}
