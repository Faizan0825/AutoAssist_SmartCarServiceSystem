'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { HourGrid, Ranking, shade } from '@/components/admin/charts';
import LiveMap, { Pin } from '@/components/admin/LiveMap';
import { Alert, Card, DateRange, Page, Table } from '@/components/admin/ui';
import { toQuery, useData } from '@/lib/admin';
import { rupees } from '@/lib/bidding';

const STEPS: Record<string, string> = {
  REQUESTED: 'Requests sent',
  GOT_OFFERS: 'Got an offer',
  BOOKED: 'Booked',
  FINISHED: 'Repair finished',
  PAID: 'Paid',
};

const minutes = (value: number | null) => (value === null ? '–' : value < 120 ? `${value} min` : `${(value / 60).toFixed(1)} h`);

/** How the marketplace works: where requests come from, when, how many end in a paid repair, and who does the work. */
export default function AnalyticsPage() {
  const [range, setRange] = useState({ from: '', to: '' });
  const { data, error, loading } = useData(`/admin/analytics?${toQuery(range)}`);

  const pins = useMemo<Pin[]>(() => {
    if (!data) return [];
    const max = Math.max(1, ...data.heat.map((cell: any) => cell.requests));
    return data.heat.map((cell: any) => ({
      id: `${cell.lat},${cell.lng}`,
      coordinates: [cell.lng, cell.lat],
      color: shade(cell.requests, max),
      radius: 6 + Math.round(Math.sqrt(cell.requests / max) * 14),
      label: `${cell.requests} request${cell.requests === 1 ? '' : 's'}${cell.emergencies ? `, ${cell.emergencies} emergency` : ''}`,
    }));
  }, [data]);

  const tile = (label: string, value: string) => (
    <div className="bg-white rounded-xl border border-slate-200 p-4">
      <span className="block text-sm text-slate-600">{label}</span>
      <span className="block text-2xl font-bold text-slate-900">{value}</span>
    </div>
  );

  const requested = data?.funnel[0].count || 0;
  return (
    <Page title="Analytics" text="Where and when customers need help, how many requests end in a paid repair, and which mechanics do the work." actions={<DateRange {...range} onChange={setRange} all={false} />}>
      <Alert>{error}</Alert>
      {!data ? !error && <div className="h-96 rounded-xl bg-slate-200 animate-pulse" /> : (
        <div className={`space-y-5 ${loading ? 'opacity-60' : ''}`}>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {tile('Requests that end paid', requested ? `${Math.round((data.funnel[4].count / requested) * 100)}%` : '–')}
            {tile('First offer after', minutes(data.speed.firstOfferMinutes))}
            {tile('Booking to finished repair', minutes(data.speed.repairMinutes))}
            {tile('Average rating', data.satisfaction.average ? `${data.satisfaction.average} / 5` : '–')}
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <Ranking title="From request to paid repair" rows={data.funnel.map((row: any) => ({ label: STEPS[row.step], value: row.count }))} />
            <Ranking title="Ratings" rows={[...data.satisfaction.stars].reverse().map((row: any) => ({ label: `${row.rating} stars`, value: row.reviews }))} />
          </div>

          <HourGrid title="Busy hours (Pakistan time)" rows={data.hours} />

          <Card title="Where requests come from">
            {pins.length ? <LiveMap pins={pins} className="h-[420px]" /> : <p className="py-10 text-center text-sm text-slate-500">Nothing in this period</p>}
            <p className="text-xs text-slate-500 mt-2">Each circle is an area of about 1 km. Bigger and darker: more requests.</p>
          </Card>

          <div className="space-y-2">
            <h2 className="font-semibold text-slate-900">Mechanics with the most repairs</h2>
            <Table
              list={{ data: data.topMechanics }}
              empty="Nothing in this period"
              columns={[
                { label: 'Mechanic', cell: (m) => <Link href={`/admin/people/${m.id}`} className="font-semibold text-emerald-700 hover:underline">{m.name}</Link> },
                { label: 'Workshop', cell: (m) => m.workshopName || '–' },
                { label: 'Repairs', cell: (m) => m.jobs },
                { label: 'Cancelled', cell: (m) => m.cancelled },
                { label: 'Earned', cell: (m) => rupees(m.earned) },
                { label: 'Rating', cell: (m) => (m.reviews ? `${m.rating.toFixed(1)} (${m.reviews})` : 'New') },
                { label: 'Warranty claims', cell: (m) => m.warrantyClaims },
              ]}
            />
          </div>
          {data.satisfaction.warrantyRate !== null && (
            <p className="text-sm text-slate-600">Warranty claims: {data.satisfaction.warrantyRate}% of the finished repairs in this period.</p>
          )}
        </div>
      )}
    </Page>
  );
}
