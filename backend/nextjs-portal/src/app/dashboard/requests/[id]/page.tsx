'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Star, Clock, DollarSign, User, AlertCircle, CheckCircle, Wrench, MessageSquare, PlayCircle, PhoneCall, Navigation } from 'lucide-react';
import { GoogleMapView } from '@/components/GoogleMapView';
import { CarStartsBadge } from '@/components/bidding/CarStartsBadge';
import { chatHref } from '@/lib/bidding';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

const STATUS_COLOR: Record<string, string> = {
  OPEN: 'bg-blue-50 text-blue-700 border-blue-200',
  BIDDING: 'bg-amber-50 text-amber-700 border-amber-200',
  ASSIGNED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  IN_PROGRESS: 'bg-sky-50 text-sky-700 border-sky-200',
  COMPLETED: 'bg-green-50 text-green-700 border-green-200',
  CANCELLED: 'bg-slate-100 text-slate-500 border-slate-200',
};

interface Bid {
  _id: string;
  laborCost: number;
  partsCost: number;
  totalCost: number;
  estimatedArrivalMinutes: number;
  note?: string;
  score: number;
  status: string;
  mechanicId: { _id: string; name: string; phone: string; avgRating: number; totalReviews: number; address?: string };
}

interface ServiceRequest {
  _id: string;
  serviceCategory: string;
  description: string;
  status: string;
  isEmergency: boolean;
  address?: string;
  contactPhone?: string;
  carStarts?: string;
  location?: { coordinates?: [number, number] };
  createdAt: string;
  vehicleId?: { make: string; model: string; year: number; licensePlate: string; fuelType: string };
  customerId?: { _id: string; name: string; email: string; phone?: string };
  assignedMechanicId?: { _id: string; name: string; phone: string; avgRating: number };
}

function StarRating({ rating }: { rating: number }) {
  return (
    <span className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((s) => (
        <Star key={s} className={`w-3.5 h-3.5 ${s <= Math.round(rating) ? 'fill-amber-400 text-amber-400' : 'text-slate-200'}`} />
      ))}
      <span className="ml-1 text-xs text-slate-500">{rating?.toFixed(1)}</span>
    </span>
  );
}

export default function RequestDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [request, setRequest] = useState<ServiceRequest | null>(null);
  const [bids, setBids] = useState<Bid[]>([]);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [user, setUser] = useState<{ id: string; role: string } | null>(null);

  // Mechanic bid form
  const [showBidForm, setShowBidForm] = useState(false);
  const [bidForm, setBidForm] = useState({ laborCost: '', partsCost: '', totalCost: '', estimatedArrivalMinutes: '', note: '' });
  const [submittingBid, setSubmittingBid] = useState(false);
  const [bidError, setBidError] = useState('');
  const [bidSuccess, setBidSuccess] = useState(false);

  // Customer review form
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewMsg, setReviewMsg] = useState('');

  const token = typeof window !== 'undefined' ? localStorage.getItem('autoassist_token') : '';

  useEffect(() => {
    try {
      const u = JSON.parse(localStorage.getItem('autoassist_user') || '{}');
      setUser({ id: u.id || u._id, role: u.role });
    } catch {}
  }, []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [reqRes, bidsRes] = await Promise.all([
        fetch(`${API}/requests/${id}`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${API}/bids/request/${id}`, { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      const reqData = await reqRes.json();
      const bidsData = await bidsRes.json();
      setRequest(reqData.data);
      setBids(bidsData.data || []);
    } catch {}
    finally { setLoading(false); }
  }, [id, token]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleAcceptBid = async (bidId: string) => {
    if (!confirm('Accept this bid? Other bids will be rejected.')) return;
    setAccepting(bidId);
    try {
      const res = await fetch(`${API}/bids/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ bidId }),
      });
      if (res.ok) fetchData();
      else { const d = await res.json(); alert(d.message); }
    } catch {}
    finally { setAccepting(null); }
  };

  const handleUpdateStatus = async (status: 'IN_PROGRESS' | 'COMPLETED') => {
    setUpdatingStatus(true);
    try {
      const res = await fetch(`${API}/requests/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status }),
      });
      if (res.ok) fetchData();
      else { const d = await res.json(); alert(d.message); }
    } finally { setUpdatingStatus(false); }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!request?.assignedMechanicId?._id) return;
    setSubmittingReview(true);
    setReviewMsg('');
    try {
      const res = await fetch(`${API}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          requestId: id,
          mechanicId: request.assignedMechanicId._id,
          rating,
          comment: comment || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setReviewMsg('Thank you! Your review has been submitted.');
    } catch (err: any) {
      setReviewMsg(err.message || 'Failed to submit review');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleSubmitBid = async (e: React.FormEvent) => {
    e.preventDefault();
    setBidError('');
    setSubmittingBid(true);
    try {
      const res = await fetch(`${API}/bids`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          requestId: id,
          laborCost: Number(bidForm.laborCost),
          partsCost: Number(bidForm.partsCost) || 0,
          totalCost: Number(bidForm.totalCost),
          estimatedArrivalMinutes: Number(bidForm.estimatedArrivalMinutes),
          note: bidForm.note || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setBidSuccess(true);
      setShowBidForm(false);
      fetchData();
    } catch (err: any) {
      setBidError(err.message);
    } finally {
      setSubmittingBid(false);
    }
  };

  if (loading) return (
    <div className="space-y-4">
      {[1, 2, 3].map((i) => <div key={i} className="h-24 bg-slate-100 rounded-xl animate-pulse" />)}
    </div>
  );

  if (!request) return (
    <div className="text-center py-16">
      <AlertCircle className="w-10 h-10 text-slate-300 mx-auto mb-2" />
      <p className="text-slate-500">Request not found</p>
    </div>
  );

  const isCustomer = user?.role === 'CUSTOMER';
  const isMechanic = user?.role === 'MECHANIC';
  const isAssignedMechanic = isMechanic && request.assignedMechanicId?._id === user?.id;
  const canAccept = isCustomer && ['BIDDING', 'OPEN'].includes(request.status);
  const canBid = isMechanic && ['OPEN', 'BIDDING'].includes(request.status);
  const st = STATUS_COLOR[request.status] || STATUS_COLOR.OPEN;

  const chatReceiverId = isCustomer ? request.assignedMechanicId?._id : request.customerId?._id;
  const callPhone = isCustomer ? request.assignedMechanicId?.phone : request.contactPhone || request.customerId?.phone;
  const navLat = request.location?.coordinates?.[1] || 31.5204;
  const navLng = request.location?.coordinates?.[0] || 74.3587;
  const googleMapsDirUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    request.location?.coordinates?.length === 2 ? `${navLat},${navLng}` : request.address || `${navLat},${navLng}`
  )}`;

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <button onClick={() => router.back()} className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-2xl font-bold text-slate-800">Request Details</h2>
            <p className="text-sm text-slate-500">ID: {request._id}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {callPhone && (
            <a
              href={`tel:${callPhone}`}
              className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-semibold hover:bg-emerald-700 transition"
            >
              <PhoneCall className="w-4 h-4" /> Call {isCustomer ? 'Mechanic' : 'Customer'}
            </a>
          )}
          {isMechanic && (
            <a
              href={googleMapsDirUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-4 py-2 bg-sky-600 text-white rounded-lg text-sm font-semibold hover:bg-sky-700 transition"
            >
              <Navigation className="w-4 h-4" /> Navigate via Google Maps
            </a>
          )}
          {chatReceiverId && (
            <Link
              href={chatHref(request._id, (isMechanic ? user?.id : request.assignedMechanicId?._id) || '', chatReceiverId)}
              className="flex items-center gap-1.5 px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50 transition"
            >
              <MessageSquare className="w-4 h-4 text-sky-600" /> Open Chat
            </Link>
          )}
          {isAssignedMechanic && request.status === 'ASSIGNED' && (
            <button
              onClick={() => handleUpdateStatus('IN_PROGRESS')}
              disabled={updatingStatus}
              className="flex items-center gap-1.5 px-4 py-2 bg-sky-600 text-white rounded-lg text-sm font-medium hover:bg-sky-700 disabled:opacity-60"
            >
              <PlayCircle className="w-4 h-4" /> Start Repair
            </button>
          )}
          {isAssignedMechanic && ['ASSIGNED', 'IN_PROGRESS'].includes(request.status) && (
            <button
              onClick={() => handleUpdateStatus('COMPLETED')}
              disabled={updatingStatus}
              className="flex items-center gap-1.5 px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-60"
            >
              <CheckCircle className="w-4 h-4" /> Mark Completed
            </button>
          )}
        </div>
      </div>

      {/* Request details card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
        <div className="flex items-start justify-between flex-wrap gap-3 mb-4">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`text-xs px-2.5 py-1 rounded border font-medium ${st}`}>{request.status}</span>
            {request.isEmergency && (
              <span className="text-xs px-2.5 py-1 rounded border font-medium bg-red-50 text-red-700 border-red-200 flex items-center gap-1">
                <AlertCircle className="w-3 h-3" /> Emergency
              </span>
            )}
            <span className="text-sm font-medium text-slate-600">{request.serviceCategory?.replace(/_/g, ' ')}</span>
            <CarStartsBadge value={request.carStarts} />
          </div>
          <span className="text-xs text-slate-400">{new Date(request.createdAt).toLocaleString()}</span>
        </div>

        <p className="text-slate-700 mb-4">{request.description}</p>

        <div className="grid grid-cols-2 gap-4 text-sm">
          {request.vehicleId && (
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-0.5">Vehicle</p>
              <p className="text-slate-700 font-medium">{request.vehicleId.year} {request.vehicleId.make} {request.vehicleId.model}</p>
              <p className="text-xs text-slate-400">{request.vehicleId.licensePlate} · {request.vehicleId.fuelType}</p>
            </div>
          )}
          {request.address && (
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-0.5">Location</p>
              <p className="text-slate-700">{request.address}</p>
            </div>
          )}
          {request.assignedMechanicId && (
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-0.5">Assigned Mechanic</p>
              <p className="text-slate-700 font-medium flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 text-sky-500" /> {request.assignedMechanicId.name}
              </p>
              <p className="text-xs text-slate-400">{request.assignedMechanicId.phone}</p>
            </div>
          )}
        </div>

        {(request.address || request.location?.coordinates?.length === 2) && (
          <div className="mt-5">
            <GoogleMapView
              lat={request.location?.coordinates?.[1] || 31.5204}
              lng={request.location?.coordinates?.[0] || 74.3587}
              queryText={request.address || undefined}
              heightClass="h-52"
            />
          </div>
        )}
      </div>

      {/* Customer Review Form (when COMPLETED) */}
      {isCustomer && request.status === 'COMPLETED' && request.assignedMechanicId && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
          <h3 className="font-semibold text-slate-800 mb-3">Rate & Review {request.assignedMechanicId.name}</h3>
          {reviewMsg ? (
            <div className="p-3 rounded-lg bg-sky-50 text-sky-800 text-sm">{reviewMsg}</div>
          ) : (
            <form onSubmit={handleSubmitReview} className="space-y-4">
              <div>
                <label className="text-xs font-medium text-slate-600 block mb-1.5">Rating (1–5 Stars)</label>
                <div className="flex gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      type="button"
                      key={n}
                      onClick={() => setRating(n)}
                      className="p-1.5 rounded-lg hover:bg-amber-50 transition"
                    >
                      <Star className={`w-6 h-6 ${n <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 block mb-1">Written Review (optional)</label>
                <textarea
                  rows={2}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Share your experience with this mechanic..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 resize-none"
                />
              </div>
              <button
                type="submit"
                disabled={submittingReview}
                className="px-5 py-2 bg-sky-600 text-white rounded-lg text-sm font-medium hover:bg-sky-700 disabled:opacity-60"
              >
                {submittingReview ? 'Submitting…' : 'Submit Review'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* Bids section */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-semibold text-slate-800">Bids Received ({bids.length})</h3>
          {bids.length > 0 && (
            <p className="text-xs text-slate-400">Sorted by score (price 40%, rating 35%, ETA 25%)</p>
          )}
        </div>

        {bids.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            No bids received yet. {isCustomer && 'Mechanics will be notified of your request.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {bids.map((bid, idx) => (
              <div key={bid._id} className={`p-5 ${bid.status === 'ACCEPTED' ? 'bg-green-50/50' : bid.status === 'REJECTED' ? 'opacity-50' : ''}`}>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      {idx === 0 && bid.status === 'PENDING' && (
                        <span className="text-xs px-2 py-0.5 bg-sky-100 text-sky-700 rounded font-medium">Top Score</span>
                      )}
                      {bid.status === 'ACCEPTED' && (
                        <span className="text-xs px-2 py-0.5 bg-green-100 text-green-700 rounded font-medium flex items-center gap-1">
                          <CheckCircle className="w-3 h-3" /> Accepted
                        </span>
                      )}
                      {bid.status === 'REJECTED' && (
                        <span className="text-xs px-2 py-0.5 bg-slate-100 text-slate-500 rounded font-medium">Rejected</span>
                      )}
                      <p className="font-semibold text-slate-800 flex items-center gap-1.5">
                        <User className="w-4 h-4 text-slate-400" />
                        {bid.mechanicId?.name}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 mb-2">
                      <StarRating rating={bid.mechanicId?.avgRating || 0} />
                      <span className="text-xs text-slate-400 ml-1">({bid.mechanicId?.totalReviews} reviews)</span>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                      <div className="flex items-center gap-1.5 text-slate-600">
                        <DollarSign className="w-4 h-4 text-slate-400" />
                        <div>
                          <p className="text-xs text-slate-400">Total</p>
                          <p className="font-semibold text-slate-800">${bid.totalCost}</p>
                        </div>
                      </div>
                      <div>
                        <p className="text-xs text-slate-400">Labour</p>
                        <p className="text-sm font-medium">${bid.laborCost}</p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-400">Parts</p>
                        <p className="text-sm font-medium">${bid.partsCost || 0}</p>
                      </div>
                      <div className="flex items-center gap-1.5 text-slate-600">
                        <Clock className="w-4 h-4 text-slate-400" />
                        <div>
                          <p className="text-xs text-slate-400">ETA</p>
                          <p className="text-sm font-medium">{bid.estimatedArrivalMinutes} min</p>
                        </div>
                      </div>
                    </div>
                    {bid.note && <p className="mt-2 text-xs text-slate-500 italic">&ldquo;{bid.note}&rdquo;</p>}
                    <p className="mt-1 text-xs text-slate-400">Score: <span className="font-mono font-medium text-sky-600">{bid.score}</span></p>
                  </div>

                  {canAccept && bid.status === 'PENDING' && (
                    <button onClick={() => handleAcceptBid(bid._id)} disabled={accepting === bid._id}
                      className="flex-shrink-0 px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-60 transition">
                      {accepting === bid._id ? 'Accepting…' : 'Accept Bid'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Mechanic: submit bid */}
      {canBid && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-slate-800">Submit Your Bid</h3>
            {!showBidForm && !bidSuccess && (
              <button onClick={() => setShowBidForm(true)} className="px-4 py-2 bg-sky-600 text-white rounded-lg text-sm font-medium hover:bg-sky-700 transition">
                Place Bid
              </button>
            )}
          </div>

          {bidSuccess && (
            <div className="flex items-center gap-2 text-green-700 bg-green-50 rounded-lg px-4 py-3 text-sm">
              <CheckCircle className="w-4 h-4" /> Bid submitted successfully!
            </div>
          )}

          {showBidForm && (
            <form onSubmit={handleSubmitBid} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1">Labour Cost ($) *</label>
                  <input required type="number" min={0} value={bidForm.laborCost}
                    onChange={(e) => setBidForm((f) => ({ ...f, laborCost: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500" />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1">Parts Cost ($)</label>
                  <input type="number" min={0} value={bidForm.partsCost}
                    onChange={(e) => setBidForm((f) => ({ ...f, partsCost: e.target.value }))}
                    placeholder="0"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500" />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1">Total Cost ($) *</label>
                  <input required type="number" min={0} value={bidForm.totalCost}
                    onChange={(e) => setBidForm((f) => ({ ...f, totalCost: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500" />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 block mb-1">ETA (minutes) *</label>
                  <input required type="number" min={1} value={bidForm.estimatedArrivalMinutes}
                    onChange={(e) => setBidForm((f) => ({ ...f, estimatedArrivalMinutes: e.target.value }))}
                    placeholder="30"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500" />
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600 block mb-1">Note (optional)</label>
                <textarea rows={2} value={bidForm.note}
                  onChange={(e) => setBidForm((f) => ({ ...f, note: e.target.value }))}
                  placeholder="Any additional info for the customer..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 resize-none" />
              </div>
              {bidError && (
                <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" /> {bidError}
                </div>
              )}
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setShowBidForm(false)} className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800">Cancel</button>
                <button type="submit" disabled={submittingBid}
                  className="px-5 py-2 bg-sky-600 text-white rounded-lg text-sm font-medium hover:bg-sky-700 disabled:opacity-60 transition">
                  {submittingBid ? 'Submitting…' : 'Submit Bid'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
