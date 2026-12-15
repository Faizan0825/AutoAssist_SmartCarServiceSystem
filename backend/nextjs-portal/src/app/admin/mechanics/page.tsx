'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { MechanicReview } from '@/components/admin/MechanicReview';
import { Badge, FilterBar, Filters, NO_FILTERS, Page, primary, secondary, Table } from '@/components/admin/ui';
import { dateTime, toQuery, useAdmin, useData, useLiveReload, VERIFICATION } from '@/lib/admin';

export default function MechanicsPage() {
  const { can } = useAdmin();
  const [filters, setFilters] = useState<Filters>({ ...NO_FILTERS, status: useSearchParams().get('status') || '' });
  const [reviewing, setReviewing] = useState<string | null>(null);
  const list = useData(`/admin/mechanics?${toQuery(filters)}`);
  useLiveReload(list.reload, ['verification_updated']);
  const waiting = useData<any>(can('mechanics.verify') ? '/admin/mechanics?status=PENDING' : null);
  useLiveReload(waiting.reload, ['verification_updated']);
  const waitingCount = waiting.data?.total || 0;

  return (
    <Page title="Mechanics" text={can('mechanics.verify') ? 'New mechanics can work after you review their documents and approve them.' : undefined}>
      {can('mechanics.verify') && waitingCount > 0 && filters.status !== 'PENDING' && (
        <p role="status" className="flex flex-wrap items-center gap-3 p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-sm">
          <strong>{waitingCount} {waitingCount === 1 ? 'mechanic waits' : 'mechanics wait'} for approval.</strong>
          <button type="button" onClick={() => setFilters({ ...filters, status: 'PENDING', page: 1 })} className="font-semibold underline">Show them</button>
        </p>
      )}
      <MechanicReview id={reviewing} onClose={() => setReviewing(null)} onDone={() => { list.reload(); waiting.reload(); }} />
      <FilterBar filters={filters} onChange={setFilters} exportKind="mechanics" statuses={[["PENDING","Waiting for approval"],["VERIFIED","Verified"],["ONLINE","Online"],["REJECTED","Sent back"],["INCOMPLETE","No application yet"],["SUSPENDED","Suspended"],["DELETION","Asked for deletion"]]} />
      <Table
        list={list}
        onPage={(page) => setFilters({ ...filters, page })}
        columns={[
          { label: 'Name', cell: (u) => <Link href={`/admin/people/${u._id}`} className="font-semibold text-emerald-700 hover:underline">{u.name}</Link> },
          { label: 'Contact', cell: (u) => <>{u.email}<br />{u.phone}</> },
          { label: 'Workshop', cell: (u) => u.workshopName || 'Mobile' },
          {
            label: 'Status',
            cell: (u) =>
              u.accountStatus === 'SUSPENDED' ? (
                <Badge tone="red">Suspended</Badge>
              ) : u.deletionRequestedAt ? (
                <Badge tone="amber">Asked for deletion</Badge>
              ) : (
                <Badge tone={u.isApproved ? 'green' : u.verificationStatus === 'PENDING' ? 'amber' : 'grey'}>{VERIFICATION[u.verificationStatus]}</Badge>
              ),
          },
          { label: 'Rating', right: true, cell: (u) => (u.totalReviews ? `${u.avgRating.toFixed(1)} (${u.totalReviews})` : '–') },
          { label: 'Jobs', right: true, cell: (u) => u.completedJobs || 0 },
          { label: 'Registered', cell: (u) => dateTime(u.createdAt) },
          ...(can('mechanics.verify')
            ? [{
                label: 'Approval',
                cell: (u: any) => {
                  const pending = u.verificationStatus === 'PENDING' && u.accountStatus !== 'SUSPENDED';
                  return (
                    <button type="button" onClick={() => setReviewing(String(u._id))} className={`${pending ? primary : secondary} whitespace-nowrap`}>
                      {pending ? 'Review and approve' : 'Review'}
                    </button>
                  );
                },
              }]
            : []),
        ]}
      />
    </Page>
  );
}
