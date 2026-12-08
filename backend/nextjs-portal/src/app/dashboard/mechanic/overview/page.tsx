'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { Wrench, Star, ClipboardList, CheckCircle2, PlayCircle, Clock, Phone, Car, XCircle } from 'lucide-react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

export default function MechanicPortalPage() {
  const [user, setUser] = useState<any>(null);
  const [isAvailable, setIsAvailable] = useState(true);
  const [requests, setRequests] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [myBids, setMyBids] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const token = typeof window !== 'undefined' ? localStorage.getItem('autoassist_token') : '';

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [reqRes, bidRes, bookRes] = await Promise.all([
        fetch(`${API}/requests`, { headers }),
        fetch(`${API}/bids/my`, { headers }),
        fetch(`${API}/services`, { headers }),
      ]);
      const reqData = await reqRes.json();
      const bidData = await bidRes.json();
      const bookData = await bookRes.json();

      if (!reqRes.ok) {
        setError(reqData.message || 'Unable to load mechanic requests');
      } else {
        setRequests(reqData.data?.requests || []);
      }
      setMyBids(bidData.data || []);
      setBookings(bookData.data || []);
    } catch {
      setError('Failed to connect to API');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    try {
      const u = JSON.parse(localStorage.getItem('autoassist_user') || '{}');
      setUser(u);
      if (typeof u.isAvailable === 'boolean') setIsAvailable(u.isAvailable);
    } catch {}
    if (token) fetchData();
    else setLoading(false);
  }, [token, fetchData]);

  const toggleAvailability = async () => {
    const next = !isAvailable;
    setIsAvailable(next);
    await fetch(`${API}/auth/availability`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ isAvailable: next }),
    }).catch(() => {});
  };

  const updateJobStatus = async (requestId: string, status: 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED') => {
    if (status === 'CANCELLED' && !confirm('Mark this job as cancelled?')) return;
    await fetch(`${API}/requests/${requestId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status }),
    });
    fetchData();
  };

  const openJobs = requests.filter((r) => ['OPEN', 'BIDDING'].includes(r.status));
  const assignedJobs = requests.filter((r) => ['ASSIGNED', 'IN_PROGRESS'].includes(r.status));
  const completedJobs = requests.filter((r) => r.status === 'COMPLETED');

  return (
    <div className="space-y-8">
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-amber-600">Mechanic Workspace</span>
          <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2 mt-0.5">
            <Wrench className="w-6 h-6 text-amber-600" />
            {user?.name ? `${user.name} — Dashboard` : 'Mechanic Dashboard'}
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Manage assigned jobs, view customer &amp; vehicle details, update repair progress, and control availability.
          </p>
        </div>

        {/* Availability Management */}
        <button
          onClick={toggleAvailability}
          className={`px-4 py-2 rounded-xl text-xs font-bold border transition flex items-center gap-2 ${
            isAvailable
              ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
              : 'bg-slate-100 border-slate-300 text-slate-600'
          }`}
        >
          <span className={`w-2.5 h-2.5 rounded-full ${isAvailable ? 'bg-emerald-500' : 'bg-slate-400'}`} />
          {isAvailable ? 'Available for New Jobs' : 'Currently Unavailable'}
        </button>
      </div>

      {error && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800">
          {error}
        </div>
      )}

      {/* Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">Assigned Active Jobs</p>
          <p className="text-2xl font-bold text-slate-800 mt-1">{assignedJobs.length}</p>
          <p className="text-xs text-emerald-600 mt-0.5">In progress / assigned</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">New Service Requests</p>
          <p className="text-2xl font-bold text-slate-800 mt-1">{openJobs.length}</p>
          <p className="text-xs text-sky-600 mt-0.5">Open for quotes</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">Completed Jobs</p>
          <p className="text-2xl font-bold text-slate-800 mt-1">{completedJobs.length}</p>
          <p className="text-xs text-slate-400 mt-0.5">{myBids.length} total bids sent</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">Mechanic Rating</p>
          <p className="text-2xl font-bold text-slate-800 mt-1 flex items-center gap-1">
            {user?.avgRating ? Number(user.avgRating).toFixed(1) : '0.0'} <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
          </p>
          <p className="text-xs text-slate-400 mt-0.5">{user?.isApproved === false ? 'Pending Approval' : 'Verified Mechanic'}</p>
        </div>
      </div>

      {/* Assigned Jobs with Customer & Vehicle Info */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="font-semibold text-slate-800">Assigned Jobs &amp; Work Progress ({assignedJobs.length})</h3>
        </div>
        {loading ? (
          <div className="p-6 h-24 bg-slate-50 animate-pulse" />
        ) : assignedJobs.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">No active assigned jobs right now.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {assignedJobs.map((job) => (
              <div key={job._id} className="p-5 flex items-start justify-between gap-4 flex-wrap">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold px-2 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200">{job.status}</span>
                    <span className="font-semibold text-slate-800 text-sm">{job.serviceCategory?.replace(/_/g, ' ')}</span>
                  </div>
                  <p className="text-sm text-slate-600">{job.description}</p>
                  <div className="flex flex-wrap gap-4 text-xs text-slate-500 pt-1">
                    {job.customerId && (
                      <span className="flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5 text-slate-400" /> {job.customerId.name} ({job.customerId.phone || 'N/A'})
                      </span>
                    )}
                    {job.vehicleId && (
                      <span className="flex items-center gap-1">
                        <Car className="w-3.5 h-3.5 text-slate-400" /> {job.vehicleId.year} {job.vehicleId.make} {job.vehicleId.model} ({job.vehicleId.licensePlate})
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {job.status === 'ASSIGNED' && (
                    <button
                      onClick={() => updateJobStatus(job._id, 'IN_PROGRESS')}
                      className="flex items-center gap-1 px-3 py-1.5 bg-sky-600 text-white rounded-lg text-xs font-medium hover:bg-sky-700"
                    >
                      <PlayCircle className="w-3.5 h-3.5" /> Start Work
                    </button>
                  )}
                  <button
                    onClick={() => updateJobStatus(job._id, 'COMPLETED')}
                    className="flex items-center gap-1 px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-medium hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Complete
                  </button>
                  <button
                    onClick={() => updateJobStatus(job._id, 'CANCELLED')}
                    className="flex items-center gap-1 px-3 py-1.5 border border-rose-200 text-rose-600 rounded-lg text-xs font-medium hover:bg-rose-50"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Cancel
                  </button>
                  <Link href={`/dashboard/requests/${job._id}`} className="px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50">
                    Job Details
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* New Service Requests */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="font-semibold text-slate-800 flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-sky-600" /> New Service Requests ({openJobs.length})
          </h3>
        </div>
        {openJobs.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">No open service requests available.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {openJobs.map((req) => (
              <div key={req._id} className="p-5 flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">{req.status}</span>
                    <span className="font-semibold text-slate-800 text-sm">{req.serviceCategory?.replace(/_/g, ' ')}</span>
                  </div>
                  <p className="text-sm text-slate-600 mt-1">{req.description}</p>
                  <p className="text-xs text-slate-400 mt-1 flex items-center gap-2">
                    <Clock className="w-3 h-3" /> {new Date(req.createdAt).toLocaleString()}
                    {req.address ? ` · ${req.address}` : ''}
                  </p>
                </div>
                <Link
                  href={`/dashboard/requests/${req._id}`}
                  className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-emerald-600 transition"
                >
                  View &amp; Submit Bid
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Upcoming Workshop Appointments */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="font-semibold text-slate-800">Upcoming Workshop Appointments ({bookings.length})</h3>
        </div>
        {bookings.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">No upcoming scheduled appointments.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {bookings.slice(0, 5).map((b) => (
              <div key={b._id || b.id} className="px-6 py-3.5 flex items-center justify-between text-sm">
                <div>
                  <p className="font-medium text-slate-800">{b.serviceType?.replace(/_/g, ' ')}</p>
                  <p className="text-xs text-slate-500">
                    Bay {b.bayNumber || 1} · {new Date(b.scheduledDate).toLocaleString()}
                  </p>
                </div>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium">{b.status}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
