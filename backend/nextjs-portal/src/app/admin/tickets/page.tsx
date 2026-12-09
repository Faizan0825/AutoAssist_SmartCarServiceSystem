'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Badge, FilterBar, Filters, input, NO_FILTERS, Page, Table } from '@/components/admin/ui';
import { dateTime, TICKET_CATEGORY, TICKET_STATUS, toQuery, useAdmin, useData } from '@/lib/admin';

export default function TicketsPage() {
  const { can } = useAdmin();
  const [filters, setFilters] = useState<Filters>({ ...NO_FILTERS, status: useSearchParams().get('status') || 'UNRESOLVED', priority: '', mine: '' });
  const list = useData(`/admin/tickets?${toQuery(filters)}`);
  return (
    <Page title="Tickets">
      <FilterBar filters={filters} onChange={setFilters} exportKind="tickets" statuses={[['UNRESOLVED', 'Not finished'], ...Object.entries(TICKET_STATUS)] as [string, string][]}>
        <select aria-label="Priority" value={filters.priority} onChange={(e) => setFilters({ ...filters, priority: e.target.value, page: 1 })} className={`${input} w-auto`}>
          <option value="">Every priority</option><option value="HIGH">High</option><option value="NORMAL">Normal</option><option value="LOW">Low</option>
        </select>
        {can('tickets.manage') && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={filters.mine === '1'} onChange={(e) => setFilters({ ...filters, mine: e.target.checked ? '1' : '', page: 1 })} /> Only mine</label>}
      </FilterBar>
      <Table
        list={list}
        onPage={(page) => setFilters({ ...filters, page })}
        empty="No tickets here"
        columns={[
          { label: 'Ticket', cell: (t) => <Link href={`/admin/tickets/${t._id}`} className="font-semibold text-emerald-700 hover:underline whitespace-nowrap">{t.ticketNumber || 'Open'}</Link> },
          { label: 'Subject', cell: (t) => <>{t.subject}<br /><span className="text-slate-600">{TICKET_CATEGORY[t.category]}</span></> },
          { label: 'From', cell: (t) => t.userId?.name || 'Deleted' },
          { label: 'About', cell: (t) => t.aboutUserId?.name || '–' },
          { label: 'Booking', cell: (t) => t.requestId?.requestNumber || '–' },
          { label: 'Priority', cell: (t) => <Badge tone={t.priority === 'HIGH' ? 'red' : 'grey'}>{{ HIGH: 'High', NORMAL: 'Normal', LOW: 'Low' }[t.priority as string]}</Badge> },
          { label: 'Status', cell: (t) => <Badge tone={t.status === 'OPEN' ? 'amber' : t.status === 'IN_REVIEW' ? 'blue' : 'grey'}>{TICKET_STATUS[t.status]}</Badge> },
          { label: 'Officer', cell: (t) => t.assignedTo?.name || '–' },
          { label: 'Received', cell: (t) => dateTime(t.createdAt) },
        ]}
      />
    </Page>
  );
}
