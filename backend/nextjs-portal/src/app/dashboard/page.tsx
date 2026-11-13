import React from 'react';
import { StatCard } from '@/components/StatCard';
import { Clock, CheckCircle2, AlertCircle, PlayCircle } from 'lucide-react';

export default function DashboardPage() {
  const sampleBookings = [
    {
      id: 'BK-101',
      customer: 'John Doe',
      vehicle: '2023 Toyota RAV4 (ABC-4589)',
      service: 'Routine Maintenance & Oil Filter',
      mechanic: 'Alex Ramirez',
      status: 'IN_PROGRESS',
      stage: 'Engine Diagnostics & Multi-Point Inspection',
      time: '10:30 AM',
    },
    {
      id: 'BK-102',
      customer: 'Sarah Connor',
      vehicle: '2021 Tesla Model 3 (XYZ-9821)',
      service: 'Brake Pad Replacement & Rotor Lathe',
      mechanic: 'David Miller',
      status: 'AWAITING_PARTS',
      stage: 'Waiting for Ceramic Brake Pads Delivery',
      time: '11:15 AM',
    },
    {
      id: 'BK-103',
      customer: 'Michael Vance',
      vehicle: '2020 Honda Civic (MKL-3310)',
      service: 'Battery Replacement & Electrical Check',
      mechanic: 'Pending Assignment',
      status: 'PENDING',
      stage: 'Checked In at Bay 2',
      time: '01:00 PM',
    },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-slate-800">Workshop Overview</h2>
        <p className="text-sm text-slate-500 mt-1">
          Real-time service bays, appointments, and diagnostic progress.
        </p>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <StatCard
          title="Active In-Bay Jobs"
          value="14"
          subtitle="4 bays operating at capacity"
          badge="+2 from yesterday"
          badgeType="info"
        />
        <StatCard
          title="Pending Appointments"
          value="8"
          subtitle="3 scheduled for afternoon"
          badge="Action required"
          badgeType="warning"
        />
        <StatCard
          title="Completed Today"
          value="19"
          subtitle="All QA inspections passed"
          badge="100% on-time"
          badgeType="success"
        />
        <StatCard
          title="Today's Revenue"
          value="$4,280"
          subtitle="Services & spare parts"
          badge="+12% target"
          badgeType="success"
        />
      </div>

      {/* Live Service Bay Tracking Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center">
          <div>
            <h3 className="font-semibold text-slate-800">Live Service Orders</h3>
            <p className="text-xs text-slate-400">Synced via Express WebSocket Gateway</p>
          </div>
          <button className="px-3 py-1.5 bg-sky-600 text-white rounded-lg text-xs font-medium hover:bg-sky-700 transition">
            + New Service Ticket
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <th className="px-6 py-3">Ticket ID</th>
                <th className="px-6 py-3">Customer & Vehicle</th>
                <th className="px-6 py-3">Service Package</th>
                <th className="px-6 py-3">Assigned Tech</th>
                <th className="px-6 py-3">Current Stage</th>
                <th className="px-6 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sampleBookings.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50/70 transition">
                  <td className="px-6 py-4 font-mono font-medium text-slate-700">{b.id}</td>
                  <td className="px-6 py-4">
                    <div className="font-medium text-slate-800">{b.customer}</div>
                    <div className="text-xs text-slate-400">{b.vehicle}</div>
                  </td>
                  <td className="px-6 py-4 text-slate-600">{b.service}</td>
                  <td className="px-6 py-4 text-slate-600">{b.mechanic}</td>
                  <td className="px-6 py-4">
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                      <span className="w-2 h-2 rounded-full bg-sky-500 animate-pulse"></span>
                      {b.stage}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    {b.status === 'IN_PROGRESS' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
                        <PlayCircle className="w-3 h-3" /> In Progress
                      </span>
                    )}
                    {b.status === 'AWAITING_PARTS' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
                        <Clock className="w-3 h-3" /> Awaiting Parts
                      </span>
                    )}
                    {b.status === 'PENDING' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
                        <AlertCircle className="w-3 h-3" /> Pending
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
