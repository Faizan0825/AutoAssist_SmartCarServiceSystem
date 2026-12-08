'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Car, CheckCircle2, Clock, MapPin, MessageSquare, Navigation, PhoneCall, RefreshCw, Send, User } from 'lucide-react';
import { CarStartsBadge } from '@/components/bidding/CarStartsBadge';
import { GoogleMapView } from '@/components/GoogleMapView';
import { fetchFromApi } from '@/lib/api';
import { CATEGORIES, carLabel, categoryLabel, chatHref, connectSocket, isBiddingOpen, rupees } from '@/lib/bidding';

const EMPTY_BID = { laborCost: '', partsCost: '', inspectionFee: '', note: '' };
const inputClass = 'w-full px-3 py-2 border border-slate-300 rounded-xl text-sm';
const labelClass = 'text-xs font-semibold text-slate-600 block mb-1';

const BID_STATUS: Record<string, { label: string; style: string }> = {
  PENDING: { label: 'Waiting', style: 'bg-amber-100 text-amber-800' },
  ACCEPTED: { label: 'Won', style: 'bg-emerald-100 text-emerald-800' },
  REJECTED: { label: 'Not chosen', style: 'bg-slate-200 text-slate-600' },
};

export default function MechanicJobsPage() {
  const [requests, setRequests] = useState<any[]>([]);
  const [myBids, setMyBids] = useState<any[]>([]);
  const [myId, setMyId] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [category, setCategory] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const detailsRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [eta, setEta] = useState('25');
  const [repairTime, setRepairTime] = useState('60');
  const [bidForm, setBidForm] = useState(EMPTY_BID);

  const loadData = useCallback(async () => {
    try {
      const [list, bids] = await Promise.all([
        fetchFromApi<{ requests: any[] }>('/requests?limit=50'),
        fetchFromApi<any[]>('/bids/my'),
      ]);
      setRequests(list.requests);
      setMyBids(bids);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    try {
      const u = JSON.parse(localStorage.getItem('autoassist_user') || '{}');
      setMyId(u.id || u._id || '');
    } catch {}

    loadData();
    const socket = connectSocket();
    for (const event of ['connect', 'new_bidding_request', 'request_updated', 'notification']) socket.on(event, loadData);
    // Clears requests whose bidding time has run out
    const timer = setInterval(loadData, 30000);
    return () => {
      socket.disconnect();
      clearInterval(timer);
    };
  }, [loadData]);

  const openRequests = requests.filter((r) => isBiddingOpen(r.status));
  const visibleRequests = openRequests.filter((r) => !category || r.serviceCategory === category);
  if (sortBy === 'price') visibleRequests.sort((a, b) => (b.offeredBudget || 0) - (a.offeredBudget || 0));
  const selected = visibleRequests.find((r) => r._id === selectedId) || visibleRequests[0];
  const liveBidFor = (requestId: string) =>
    myBids.find((b) => b.requestId?._id === requestId && b.status !== 'REJECTED');

  const total = Number(bidForm.laborCost) + Number(bidForm.partsCost) + Number(bidForm.inspectionFee);

  const selectRequest = (id: string) => {
    setSelectedId(id);
    setBidForm(EMPTY_BID);
    setError('');
    setNotice('');
    // On phones the job details sit below the list
    if (window.innerWidth < 1024) detailsRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const sendBid = async (body: Record<string, unknown>, message: string) => {
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      await fetchFromApi('/bids', {
        method: 'POST',
        body: JSON.stringify({
          requestId: selected._id,
          estimatedArrivalMinutes: Number(eta) || 25,
          estimatedCompletionMinutes: Number(repairTime) || 60,
          ...body,
        }),
      });
      setNotice(message);
      setBidForm(EMPTY_BID);
      await loadData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const acceptPrice = () =>
    sendBid(
      { laborCost: selected.offeredBudget, acceptCustomerBudget: true },
      `You accepted ${rupees(selected.offeredBudget)}. The customer will now choose a mechanic.`
    );

  const sendCounterBid = (e: React.FormEvent) => {
    e.preventDefault();
    sendBid(
      {
        laborCost: Number(bidForm.laborCost),
        partsCost: Number(bidForm.partsCost),
        inspectionFee: Number(bidForm.inspectionFee),
        totalCost: total,
        note: bidForm.note.trim() || undefined,
      },
      `Your offer of ${rupees(total)} was sent to the customer.`
    );
  };

  const updateBid = (field: keyof typeof bidForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setBidForm((f) => ({ ...f, [field]: e.target.value }));

  const coords = selected?.location?.coordinates;
  const hasCoords = coords?.length === 2;
  const place = hasCoords ? `${coords[1]},${coords[0]}` : selected?.address || '';
  const phone = selected?.contactPhone || selected?.customerId?.phone;
  const myLiveBid = selected && liveBidFor(selected._id);

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Find repair jobs</h2>
          <p className="text-sm text-slate-500 mt-1">Pick any job, then accept the customer&apos;s price or send your own offer.</p>
        </div>
        <button onClick={loadData} className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {error && <p role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</p>}
      {notice && <p role="status" className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">{notice}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <section className="space-y-3 min-w-0">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="font-bold text-slate-900">Open jobs ({visibleRequests.length})</h3>
            <div className="flex gap-2 text-xs">
              <select aria-label="Problem type" value={category} onChange={(e) => setCategory(e.target.value)} className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700">
                <option value="">All problems</option>
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
              <select aria-label="Sort jobs" value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700">
                <option value="newest">Newest first</option>
                <option value="price">Highest price</option>
              </select>
            </div>
          </div>
          {loading ? (
            <div className="h-40 bg-slate-100 rounded-2xl animate-pulse" />
          ) : visibleRequests.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500 border border-dashed border-slate-300 rounded-2xl">
              {category ? 'No open jobs of this type right now.' : 'No open jobs right now.'} New ones appear here automatically.
            </div>
          ) : (
            visibleRequests.map((r) => (
              <button
                key={r._id}
                type="button"
                aria-pressed={selected?._id === r._id}
                onClick={() => selectRequest(r._id)}
                className={`w-full text-left bg-white rounded-2xl border p-4 space-y-2 transition ${
                  selected?._id === r._id ? 'border-emerald-500 ring-1 ring-emerald-500' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <span className="flex items-start justify-between gap-3">
                  <span>
                    <span className="font-bold text-slate-900 flex items-center gap-1.5">
                      <Car className="w-4 h-4 text-emerald-600" /> {carLabel(r)}
                    </span>
                    <span className="block text-xs font-semibold text-slate-600 mt-0.5">
                      {r.isEmergency && <span className="text-rose-600">Emergency · </span>}
                      {categoryLabel(r.serviceCategory)}
                    </span>
                  </span>
                  <span className="text-right shrink-0">
                    {r.offeredBudget && <span className="block text-lg font-extrabold text-emerald-700">{rupees(r.offeredBudget)}</span>}
                    {liveBidFor(r._id) && <span className="text-[11px] font-bold text-sky-700">Offer sent</span>}
                  </span>
                </span>
                <span className="block text-sm text-slate-600 line-clamp-2">{r.description}</span>
                <CarStartsBadge value={r.carStarts} />
                <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
                  <span className="flex items-center gap-1"><User className="w-3.5 h-3.5" /> {r.customerId?.name || 'Customer'}</span>
                  {r.address && <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {r.address}</span>}
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> {new Date(r.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </span>
              </button>
            ))
          )}
        </section>

        <div ref={detailsRef} className="space-y-5 min-w-0 scroll-mt-4">
          {selected && (
            <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">{carLabel(selected)}</h3>
                {selected.vehicleId && (
                  <p className="text-xs text-slate-500">
                    {selected.vehicleId.licensePlate} · {selected.vehicleId.fuelType?.toLowerCase()} ·{' '}
                    {Number(selected.vehicleId.mileage || 0).toLocaleString()} km
                  </p>
                )}
                <p className="text-sm text-slate-700 mt-2">
                  <span className="font-semibold">{categoryLabel(selected.serviceCategory)}:</span> {selected.description}
                </p>
                <CarStartsBadge value={selected.carStarts} />
              </div>

              {selected.mediaUrls?.length > 0 && (
                <div className="flex gap-2">
                  {selected.mediaUrls.map((src: string, i: number) => (
                    <img key={i} src={src} alt={`Problem photo ${i + 1}`} className="w-24 h-24 rounded-xl object-cover border border-slate-200" />
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2 flex-wrap text-xs font-semibold">
                <span className="flex items-center gap-1 text-slate-700 mr-auto">
                  <User className="w-4 h-4 text-slate-400" /> {selected.customerId?.name}
                </span>
                {phone && (
                  <a href={`tel:${phone}`} className="px-3 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 flex items-center gap-1">
                    <PhoneCall className="w-3.5 h-3.5" /> Call
                  </a>
                )}
                {selected.customerId && myId && (
                  <Link href={chatHref(selected._id, myId, selected.customerId._id)} className="px-3 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 flex items-center gap-1">
                    <MessageSquare className="w-3.5 h-3.5" /> Chat
                  </Link>
                )}
                {place && (
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 flex items-center gap-1"
                  >
                    <Navigation className="w-3.5 h-3.5" /> Directions
                  </a>
                )}
              </div>

              {myLiveBid ? (
                <p className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-800 text-sm">
                  Your offer of <strong>{rupees(myLiveBid.totalCost)}</strong> was sent. Waiting for the customer to choose.
                </p>
              ) : (
                <form onSubmit={sendCounterBid} className="space-y-4 pt-4 border-t border-slate-100">
                  <div className="grid grid-cols-2 gap-3">
                    <label>
                      <span className={labelClass}>I can arrive in (min)</span>
                      <input required type="number" min={1} value={eta} onChange={(e) => setEta(e.target.value)} className={inputClass} />
                    </label>
                    <label>
                      <span className={labelClass}>Repair takes (min)</span>
                      <input required type="number" min={10} value={repairTime} onChange={(e) => setRepairTime(e.target.value)} className={inputClass} />
                    </label>
                  </div>

                  {selected.offeredBudget && (
                    <>
                      <button type="button" disabled={submitting} onClick={acceptPrice} className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center justify-center gap-2 disabled:opacity-60">
                        <CheckCircle2 className="w-4 h-4" /> Accept {rupees(selected.offeredBudget)}
                      </button>
                      <p className="text-center text-xs text-slate-500">or send your own price</p>
                    </>
                  )}

                  <div className="grid grid-cols-3 gap-3">
                    <label>
                      <span className={labelClass}>Labour (Rs.) *</span>
                      <input required type="number" min={1} value={bidForm.laborCost} onChange={updateBid('laborCost')} className={inputClass} />
                    </label>
                    <label>
                      <span className={labelClass}>Parts (Rs.)</span>
                      <input type="number" min={0} value={bidForm.partsCost} onChange={updateBid('partsCost')} className={inputClass} />
                    </label>
                    <label>
                      <span className={labelClass}>Inspection (Rs.)</span>
                      <input type="number" min={0} value={bidForm.inspectionFee} onChange={updateBid('inspectionFee')} className={inputClass} />
                    </label>
                  </div>
                  <label className="block">
                    <span className={labelClass}>Message to customer</span>
                    <textarea rows={2} maxLength={500} value={bidForm.note} onChange={updateBid('note')} placeholder="Genuine parts included" className={`${inputClass} resize-none`} />
                  </label>
                  <button type="submit" disabled={submitting} className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold flex items-center justify-center gap-2 disabled:opacity-60">
                    <Send className="w-4 h-4" /> {submitting ? 'Sending…' : total > 0 ? `Send offer of ${rupees(total)}` : 'Send offer'}
                  </button>
                </form>
              )}

              <GoogleMapView
                lat={hasCoords ? coords[1] : 31.5204}
                lng={hasCoords ? coords[0] : 74.3587}
                queryText={place || undefined}
                heightClass="h-48"
              />
            </section>
          )}

          <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
            <h3 className="font-bold text-slate-900">My offers ({myBids.length})</h3>
            {myBids.length === 0 ? (
              <p className="text-sm text-slate-500">You have not sent any offers yet.</p>
            ) : (
              myBids.slice(0, 10).map((b) => (
                <div key={b._id} className="flex items-center justify-between gap-3 text-sm">
                  <div>
                    <p className="font-semibold text-slate-800">{categoryLabel(b.requestId?.serviceCategory)}</p>
                    <p className="text-xs text-slate-500">{rupees(b.totalCost)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {b.status === 'ACCEPTED' && b.requestId && (
                      <Link href={`/dashboard/requests/${b.requestId._id}`} className="text-xs font-semibold text-emerald-700 hover:underline">
                        Open job
                      </Link>
                    )}
                    <span className={`text-[11px] px-2 py-0.5 rounded-full font-bold ${BID_STATUS[b.status]?.style}`}>{BID_STATUS[b.status]?.label}</span>
                  </div>
                </div>
              ))
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
