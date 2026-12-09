'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { PAYMENT_STATUS } from '@/components/booking/Invoice';
import { fetchFromApi } from '@/lib/api';
import { carLabel, rupees } from '@/lib/bidding';

const PERIODS = [['today', 'Today'], ['week', 'This week'], ['month', 'This month'], ['all', 'All time']] as const;

export default function MechanicOverviewPage() {
  const [data, setData] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([fetchFromApi('/payments/earnings'), fetchFromApi('/auth/profile')])
      .then(([earnings, me]) => {
        setData(earnings);
        setProfile(me);
      })
      .catch((err) => setError(err.message));
    fetchFromApi<any[]>('/services').then(setAppointments).catch(() => {});
  }, []);

  if (error) return <p role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</p>;
  if (!data) return <div className="h-64 bg-slate-100 rounded-2xl animate-pulse" />;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Earnings</h2>
        <p className="text-sm text-slate-500 mt-1">
          {profile.completedJobs || 0} jobs done · {profile.totalReviews ? `${profile.avgRating.toFixed(1)} stars from ${profile.totalReviews} reviews` : 'no reviews yet'}
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {PERIODS.map(([key, label]) => (
          <div key={key} className="bg-white rounded-2xl border border-slate-200 p-4">
            <p className="text-sm text-slate-500">{label}</p>
            <p className="text-2xl font-extrabold text-slate-900">{rupees(data[key].net)}</p>
            <p className="text-xs text-slate-500">{data[key].jobs} paid job{data[key].jobs === 1 ? '' : 's'}</p>
          </div>
        ))}
      </div>
      <div className="grid sm:grid-cols-2 gap-3 text-sm">
        <p className="bg-white rounded-2xl border border-slate-200 p-4">Customers still have to pay: <strong>{rupees(data.pending)}</strong></p>
        <p className="bg-white rounded-2xl border border-slate-200 p-4">Commission you owe AutoAssist: <strong>{rupees(data.commissionDue)}</strong></p>
      </div>

      <section className="bg-white rounded-2xl border border-slate-200 p-5">
        <h3 className="font-bold text-slate-900 mb-2">Payments</h3>
        {data.transactions.length === 0 ? (
          <p className="text-sm text-slate-500">Your finished jobs appear here.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {data.transactions.map((payment: any) => (
              <li key={payment._id} className="py-3 flex justify-between gap-3 text-sm">
                <Link href={`/dashboard/requests/${payment.requestId?._id}`} className="min-w-0 hover:underline">
                  <span className="block font-semibold text-slate-800">{carLabel(payment.requestId)}</span>
                  <span className="block text-xs text-slate-500">{payment.invoiceNumber} · {new Date(payment.createdAt).toLocaleDateString('en-PK')} · {PAYMENT_STATUS[payment.status]}</span>
                </Link>
                <span className="text-right shrink-0">
                  <span className="block font-bold">{rupees(payment.mechanicNet)}</span>
                  <span className="block text-xs text-slate-500">of {rupees(payment.total - payment.serviceFee)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {appointments.length > 0 && (
        <section className="bg-white rounded-2xl border border-slate-200 p-5">
          <h3 className="font-bold text-slate-900 mb-2">Workshop appointments</h3>
          {appointments.slice(0, 10).map((b) => (
            <p key={b._id} className="py-2 text-sm text-slate-700 flex justify-between gap-3">
              <span>{b.serviceType?.replace(/_/g, ' ')}, bay {b.bayNumber || 1}</span>
              <span className="text-slate-500">{new Date(b.scheduledDate).toLocaleString('en-PK')}</span>
            </p>
          ))}
        </section>
      )}
    </div>
  );
}
