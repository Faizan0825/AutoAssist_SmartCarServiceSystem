'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { StatCard } from '@/components/StatCard';
import {
  Clock,
  AlertCircle,
  PlayCircle,
  CheckCircle2,
  Car,
  ClipboardList,
  Stethoscope,
  MapPin,
  CalendarPlus,
  Wrench,
} from 'lucide-react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

export default function UserDashboardPage() {
  const [bookings, setBookings] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [nearbyWorkshops, setNearbyWorkshops] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<{ name?: string; role?: string } | null>(null);

  useEffect(() => {
    const token = localStorage.getItem('autoassist_token');
    try {
      const u = localStorage.getItem('autoassist_user');
      if (u) setUser(JSON.parse(u));
    } catch {}

    if (!token) {
      setLoading(false);
      return;
    }

    const headers = { Authorization: `Bearer ${token}` };
    Promise.all([
      fetch(`${API}/services`, { headers }).then((r) => r.json()).catch(() => ({ data: [] })),
      fetch(`${API}/requests`, { headers }).then((r) => r.json()).catch(() => ({ data: { requests: [] } })),
      fetch(`${API}/vehicles`, { headers }).then((r) => r.json()).catch(() => ({ data: [] })),
      fetch(`${API}/requests/nearby`, { headers }).then((r) => r.json()).catch(() => ({ data: { mechanics: [] } })),
    ]).then(([bRes, rRes, vRes, nRes]) => {
      setBookings(bRes.data || []);
      setRequests(rRes.data?.requests || []);
      setVehicles(vRes.data || []);
      setNearbyWorkshops(nRes.data?.mechanics || []);
      setLoading(false);
    });
  }, []);

  const activeJobs =
    bookings.filter((b) => b.status === 'IN_PROGRESS').length +
    requests.filter((r) => r.status === 'IN_PROGRESS').length;
  const openRequests = requests.filter((r) => ['OPEN', 'BIDDING'].includes(r.status)).length;
  const completedCount =
    bookings.filter((b) => b.status === 'COMPLETED').length +
    requests.filter((r) => r.status === 'COMPLETED').length;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">
            {user?.name ? `Welcome back, ${user.name}` : 'User Dashboard'}
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Manage your vehicles, book services, track repairs, and view maintenance recommendations.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard/diagnosis"
            className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-50 transition"
          >
            <Stethoscope className="w-4 h-4 text-emerald-600" /> Smart Diagnosis
          </Link>
          <Link
            href="/services#booking"
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-semibold hover:bg-emerald-700 transition"
          >
            <CalendarPlus className="w-4 h-4" /> Book a Service
          </Link>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          title="My Vehicles"
          value={loading ? '…' : String(vehicles.length)}
          subtitle="Registered in My Garage"
          badge="Active"
          badgeType="info"
        />
        <StatCard
          title="Open Appointments"
          value={loading ? '…' : String(openRequests + bookings.filter((b) => b.status === 'PENDING').length)}
          subtitle="Awaiting confirmation or bids"
          badge={openRequests > 0 ? 'Pending' : 'Up to date'}
          badgeType={openRequests > 0 ? 'warning' : 'success'}
        />
        <StatCard
          title="In-Progress Services"
          value={loading ? '…' : String(activeJobs)}
          subtitle="Currently in workshop bay"
          badge="Live status"
          badgeType="info"
        />
        <StatCard
          title="Completed Services"
          value={loading ? '…' : String(completedCount)}
          subtitle="Saved to Service History"
          badge="Verified"
          badgeType="success"
        />
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link href="/dashboard/vehicles" className="bg-white rounded-xl border border-slate-200 p-4 hover:border-emerald-300 transition flex items-center gap-3">
          <div className="bg-emerald-50 p-2.5 rounded-lg text-emerald-600"><Car className="w-5 h-5" /></div>
          <div>
            <p className="font-semibold text-sm text-slate-800">My Garage</p>
            <p className="text-xs text-slate-500">Select, add, or update vehicles</p>
          </div>
        </Link>
        <Link href="/dashboard/diagnosis" className="bg-white rounded-xl border border-slate-200 p-4 hover:border-emerald-300 transition flex items-center gap-3">
          <div className="bg-amber-50 p-2.5 rounded-lg text-amber-600"><Stethoscope className="w-5 h-5" /></div>
          <div>
            <p className="font-semibold text-sm text-slate-800">Service Recommendations</p>
            <p className="text-xs text-slate-500">Run symptom check &amp; view advice</p>
          </div>
        </Link>
        <Link href="/dashboard/requests" className="bg-white rounded-xl border border-slate-200 p-4 hover:border-emerald-300 transition flex items-center gap-3">
          <div className="bg-sky-50 p-2.5 rounded-lg text-sky-600"><ClipboardList className="w-5 h-5" /></div>
          <div>
            <p className="font-semibold text-sm text-slate-800">My Appointments &amp; Bids</p>
            <p className="text-xs text-slate-500">Track status &amp; compare quotes</p>
          </div>
        </Link>
      </div>

      {/* Maintenance Reminders & Nearby Workshops */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-3">
          <h3 className="font-semibold text-slate-800">Maintenance Reminders</h3>
          {vehicles.length === 0 ? (
            <p className="text-xs text-slate-400">Add a vehicle in My Garage to receive tailored maintenance reminders.</p>
          ) : (
            <div className="space-y-2.5">
              {vehicles.map((v) => (
                <div key={v._id || v.id} className="p-3 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-slate-800">{v.year} {v.make} {v.model}</p>
                    <p className="text-xs text-slate-500">
                      {(v.mileage || 0) >= 40000
                        ? 'Recommended: Major 40k km brake, spark plug & fluid inspection'
                        : 'Recommended: Periodic 5,000 km synthetic oil & filter service'}
                    </p>
                  </div>
                  <Link href={`/dashboard/requests/new?vehicleId=${v._id || v.id}`} className="text-xs font-semibold text-emerald-700 hover:underline shrink-0 ml-2">
                    Schedule
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-3">
          <h3 className="font-semibold text-slate-800 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-emerald-600" /> Nearby Verified Workshops ({nearbyWorkshops.length})
          </h3>
          {nearbyWorkshops.length === 0 ? (
            <p className="text-xs text-slate-400">No approved workshops available right now.</p>
          ) : (
            <div className="space-y-2.5">
              {nearbyWorkshops.slice(0, 3).map((m) => (
                <div key={m._id || m.id} className="p-3 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
                      <Wrench className="w-3.5 h-3.5 text-emerald-600" /> {m.name}
                    </p>
                    <p className="text-xs text-slate-500">{m.address || 'Verified Partner Workshop'}</p>
                  </div>
                  <span className="text-xs px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">Available</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Service Requests & Appointments */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center">
          <div>
            <h3 className="font-semibold text-slate-800">My Service Requests &amp; Appointments</h3>
            <p className="text-xs text-slate-400">Real-time status tracking</p>
          </div>
          <Link href="/dashboard/requests/new" className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-medium hover:bg-emerald-700 transition">
            + New Request
          </Link>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2].map((i) => <div key={i} className="h-12 bg-slate-100 rounded animate-pulse" />)}
          </div>
        ) : requests.length === 0 && bookings.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No appointments or service requests yet. Click &ldquo;Book a Service&rdquo; or &ldquo;+ New Request&rdquo; to get started.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="px-6 py-3">Category</th>
                  <th className="px-6 py-3">Vehicle</th>
                  <th className="px-6 py-3">Description</th>
                  <th className="px-6 py-3">Assigned Mechanic</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {requests.slice(0, 6).map((r) => (
                  <tr key={r._id} className="hover:bg-slate-50/70 transition">
                    <td className="px-6 py-4 font-medium text-slate-700">
                      {r.serviceCategory?.replace(/_/g, ' ')}
                    </td>
                    <td className="px-6 py-4 text-slate-600">
                      {r.vehicleId ? `${r.vehicleId.year} ${r.vehicleId.make} ${r.vehicleId.model}` : '—'}
                    </td>
                    <td className="px-6 py-4 text-slate-500 max-w-xs truncate">{r.description}</td>
                    <td className="px-6 py-4 text-slate-600">{r.assignedMechanicId?.name || 'Pending'}</td>
                    <td className="px-6 py-4">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                        {r.status === 'IN_PROGRESS' && <PlayCircle className="w-3 h-3 text-sky-600" />}
                        {r.status === 'COMPLETED' && <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
                        {r.status === 'BIDDING' && <Clock className="w-3 h-3 text-amber-600" />}
                        {r.status === 'OPEN' && <AlertCircle className="w-3 h-3 text-blue-600" />}
                        {r.status}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <Link href={`/dashboard/requests/${r._id}`} className="text-xs font-medium text-emerald-700 hover:underline">
                        Track / View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
