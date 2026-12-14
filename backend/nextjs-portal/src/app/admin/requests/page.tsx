'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { StatusBadge } from '@/components/StatusBadge';
import { Badge, Card, FilterBar, Filters, input, NO_FILTERS, Page, Table } from '@/components/admin/ui';
import { dateTime, toQuery, useData, useLiveReload } from '@/lib/admin';
import { carLabel, categoryLabel, rupees, STATUS } from '@/lib/bidding';
import { useConfig } from '@/lib/config';

const STATUSES: [string, string][] = [['WAITING', 'Waiting for a mechanic'], ['ACTIVE', 'Booked or in repair'], ...Object.entries(STATUS).map(([key, { label }]) => [key, label] as [string, string])];

export default function RequestsPage() {
  const config = useConfig();
  const [filters, setFilters] = useState<Filters>({ ...NO_FILTERS, status: useSearchParams().get('status') || '', category: '', emergency: '' });
  const list = useData(`/admin/requests?${toQuery(filters)}`);
  useLiveReload(list.reload);
  const suspicious = useData<any[]>('/admin/suspicious');
  return (
    <Page title="Requests and offers" text="Prices and offers can be read here, but nobody can change them.">
      {suspicious.data && suspicious.data.length > 0 && (
        <Card title={`Unusual activity (${suspicious.data.length})`}>
          <ul className="text-sm space-y-1">
            {suspicious.data.map((hint) => <li key={hint.text}><Link href={hint.requestId ? `/admin/requests/${hint.requestId}` : `/admin/people/${hint.userId}`} className="text-emerald-700 hover:underline">{hint.text}</Link></li>)}
          </ul>
        </Card>
      )}
      <FilterBar filters={filters} onChange={setFilters} exportKind="requests" statuses={STATUSES}>
        <select aria-label="Type of repair" value={filters.category} onChange={(e) => setFilters({ ...filters, category: e.target.value, page: 1 })} className={`${input} w-auto`}>
          <option value="">All repairs</option>
          {config?.categories.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={filters.emergency === '1'} onChange={(e) => setFilters({ ...filters, emergency: e.target.checked ? '1' : '', page: 1 })} /> Only emergencies</label>
      </FilterBar>
      <Table
        list={list}
        onPage={(page) => setFilters({ ...filters, page })}
        columns={[
          { label: 'Number', cell: (r) => <Link href={`/admin/requests/${r._id}`} className="font-semibold text-emerald-700 hover:underline whitespace-nowrap">{r.requestNumber}</Link> },
          { label: 'Car and problem', cell: (r) => <>{carLabel(r)}<br /><span className="text-slate-600">{categoryLabel(r.serviceCategory)}</span> {r.isEmergency && <Badge tone="red">Emergency</Badge>}</> },
          { label: 'Customer', cell: (r) => r.customerId?.name || 'Deleted' },
          { label: 'Mechanic', cell: (r) => r.assignedMechanicId?.name || '–' },
          { label: 'Area', cell: (r) => r.area || '–' },
          { label: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
          { label: 'Offers', right: true, cell: (r) => r.offersCount },
          { label: 'Price', right: true, cell: (r) => (r.agreedPrice ? rupees(r.agreedPrice) : r.offeredBudget ? `${rupees(r.offeredBudget)} wanted` : '–') },
          { label: 'Sent', cell: (r) => dateTime(r.createdAt) },
        ]}
      />
    </Page>
  );
}
