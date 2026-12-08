'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { Plus, ClipboardList, AlertCircle, X } from 'lucide-react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

const STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  OPEN: { label: 'Open', color: 'bg-blue-50 text-blue-700 border-blue-200' },
  BIDDING: { label: 'Bidding', color: 'bg-amber-50 text-amber-700 border-amber-200' },
  ASSIGNED: { label: 'Assigned', color: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  IN_PROGRESS: { label: 'In Progress', color: 'bg-sky-50 text-sky-700 border-sky-200' },
  COMPLETED: { label: 'Completed', color: 'bg-green-50 text-green-700 border-green-200' },
  CANCELLED: { label: 'Cancelled', color: 'bg-slate-100 text-slate-500 border-slate-200' },
};

interface ServiceRequest {
  _id: string;
  serviceCategory: string;
  description: string;
  status: string;
  isEmergency: boolean;
  createdAt: string;
  vehicleId?: { make: string; model: string; year: number };
  customerId?: { name: string };
  assignedMechanicId?: { name: string };
}

export default function RequestsPage() {
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const token = typeof window !== 'undefined' ? localStorage.getItem('autoassist_token') : '';

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API}/requests`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      setRequests(data.data?.requests || []);
    } catch {
      setRequests([]);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { fetchRequests(); }, [fetchRequests]);

  const handleCancel = async (id: string) => {
    if (!confirm('Cancel this service request?')) return;
    setCancelling(id);
    try {
      await fetch(`${API}/requests/${id}/cancel`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      });
      fetchRequests();
    } catch {}
    finally { setCancelling(null); }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Service Requests</h2>
          <p className="text-sm text-slate-500 mt-1">Track your open and past service requests</p>
        </div>
        <Link href="/dashboard/requests/new"
          className="flex items-center gap-2 px-4 py-2 bg-sky-600 text-white rounded-lg text-sm font-medium hover:bg-sky-700 transition">
          <Plus className="w-4 h-4" /> New Request
        </Link>
      </div>

      {loading ? (
        <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="h-24 bg-slate-100 rounded-xl animate-pulse" />)}</div>
      ) : requests.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border border-dashed border-slate-300">
          <ClipboardList className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 font-medium">No service requests yet</p>
          <p className="text-sm text-slate-400 mt-1">Create a request to get mechanic bids</p>
          <Link href="/dashboard/requests/new"
            className="inline-block mt-4 px-5 py-2 bg-sky-600 text-white rounded-lg text-sm font-medium hover:bg-sky-700 transition">
            + Create Request
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {requests.map((req) => {
            const st = STATUS_CONFIG[req.status] || STATUS_CONFIG.OPEN;
            return (
              <div key={req._id} className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1.5">
                    <span className={`text-xs px-2 py-0.5 rounded border font-medium ${st.color}`}>{st.label}</span>
                    {req.isEmergency && (
                      <span className="text-xs px-2 py-0.5 rounded border font-medium bg-red-50 text-red-700 border-red-200 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3" /> Emergency
                      </span>
                    )}
                    <span className="text-xs text-slate-400 font-mono">{req.serviceCategory?.replace(/_/g, ' ')}</span>
                  </div>
                  <p className="text-sm text-slate-700 line-clamp-2">{req.description}</p>
                  <div className="flex items-center gap-3 mt-2 text-xs text-slate-400 flex-wrap">
                    {req.vehicleId && <span>🚗 {req.vehicleId.year} {req.vehicleId.make} {req.vehicleId.model}</span>}
                    {req.assignedMechanicId && <span>🔧 {req.assignedMechanicId.name}</span>}
                    <span>{new Date(req.createdAt).toLocaleDateString()}</span>
                  </div>
                </div>
                <div className="flex flex-col gap-2 flex-shrink-0">
                  <Link href={`/dashboard/requests/${req._id}`}
                    className="px-3 py-1.5 text-xs font-medium bg-sky-600 text-white rounded-lg hover:bg-sky-700 transition text-center">
                    {['OPEN','BIDDING'].includes(req.status) ? 'View Bids' : 'View Details'}
                  </Link>
                  {['OPEN','BIDDING'].includes(req.status) && (
                    <button onClick={() => handleCancel(req._id)} disabled={cancelling === req._id}
                      className="px-3 py-1.5 text-xs font-medium border border-red-200 text-red-600 rounded-lg hover:bg-red-50 transition disabled:opacity-40 flex items-center gap-1 justify-center">
                      <X className="w-3 h-3" /> Cancel
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
