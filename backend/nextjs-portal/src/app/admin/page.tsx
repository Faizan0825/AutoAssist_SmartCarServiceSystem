'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Ranking, Trend } from '@/components/admin/charts';
import { Alert, DateRange, Page } from '@/components/admin/ui';
import { toQuery, useAdmin, useData } from '@/lib/admin';
import { categoryLabel, rupees } from '@/lib/bidding';
import { useConfig } from '@/lib/config';

type Tile = [string, string | number, string?, string?];

export default function OverviewPage() {
  const { can } = useAdmin();
  const config = useConfig();
  const [range, setRange] = useState({ from: '', to: '' });
  const { data, error, loading } = useData(`/admin/overview?${toQuery(range)}`);

  const tiles = (items: Tile[]) => (
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
      {items.map(([label, value, href, permission]) => {
        const content = <><span className="block text-sm text-slate-600">{label}</span><span className="block text-2xl font-bold text-slate-900">{typeof value === 'number' ? value.toLocaleString('en-PK') : value}</span></>;
        const style = 'bg-white rounded-xl border border-slate-200 p-4';
        return href && can(permission!) ? <Link key={label} href={href} className={`${style} hover:border-emerald-500`}>{content}</Link> : <div key={label} className={style}>{content}</div>;
      })}
    </div>
  );

  return (
    <Page title="Overview">
      <Alert>{error}</Alert>
      {!data ? !error && <div className="h-96 rounded-xl bg-slate-200 animate-pulse" /> : (
        <>
          <h2 className="font-semibold text-slate-900">Now</h2>
          {tiles([
            ['Customers', data.now.customers, '/admin/customers', 'customers.read'],
            ['Mechanics', data.now.mechanics, '/admin/mechanics', 'mechanics.read'],
            ['Verified mechanics', data.now.verifiedMechanics, '/admin/mechanics?status=VERIFIED', 'mechanics.read'],
            ['Waiting for approval', data.now.pendingMechanics, '/admin/mechanics?status=PENDING', 'mechanics.read'],
            ['Mechanics online', data.now.onlineMechanics, '/admin/live', 'requests.read'],
            ['Open requests', data.now.openRequests, '/admin/requests?status=WAITING', 'requests.read'],
            ['Ongoing jobs', data.now.ongoingJobs, '/admin/requests?status=ACTIVE', 'requests.read'],
            ['Disputes', data.now.disputedJobs, '/admin/requests?status=DISPUTED', 'requests.read'],
            ['Open tickets', data.now.openTickets, '/admin/tickets?status=UNRESOLVED', 'tickets.read'],
            ...(data.finance ? [['Not paid yet', rupees(data.finance.outstanding), '/admin/finance', 'finance.read'] as Tile] : []),
          ])}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <h2 className="font-semibold text-slate-900">{range.from ? 'In this period' : 'In the last 30 days'}</h2>
            <DateRange {...range} onChange={setRange} all={false} />
          </div>
          <div className={`space-y-5 ${loading ? 'opacity-60' : ''}`}>
            {tiles([
              ['Requests', data.period.requests], ['Offers', data.period.bids], ['Bookings', data.period.bookings], ['Finished jobs', data.period.completedJobs],
              ['Cancelled', data.period.cancelledJobs], ['Without a booking', data.period.expiredRequests],
              ...(data.finance ? ([['Paid by customers', rupees(data.finance.gross)], ['AutoAssist revenue', rupees(data.finance.revenue)], ['Refunds', rupees(data.finance.refunds)]] as Tile[]) : []),
            ])}
            <div className="grid lg:grid-cols-2 gap-4">
              <Trend title="Requests" rows={data.charts.requestTrend} series={[{ key: 'requests', label: 'requests' }]} />
              <Trend title="Finished and cancelled jobs" rows={data.charts.outcomeTrend} series={[{ key: 'completed', label: 'finished' }, { key: 'cancelled', label: 'cancelled' }]} />
              {data.finance && <Trend title="Revenue of AutoAssist" money rows={data.finance.trend} series={[{ key: 'revenue', label: 'revenue' }]} />}
              <Trend title="New accounts" rows={data.charts.growth} series={[{ key: 'customers', label: 'customers' }, { key: 'mechanics', label: 'mechanics' }]} />
              <Ranking title="Requests by type of repair" rows={data.charts.categories.map((row: any) => ({ label: config?.categories.find((c) => c.key === row._id)?.name || categoryLabel(row._id), value: row.requests }))} />
              <Ranking title="Requests by area" rows={data.charts.areas.map((row: any) => ({ label: row._id, value: row.requests }))} />
            </div>
          </div>
        </>
      )}
    </Page>
  );
}
