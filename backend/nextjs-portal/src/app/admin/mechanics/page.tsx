'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Badge, FilterBar, Filters, NO_FILTERS, Page, Table } from '@/components/admin/ui';
import { dateTime, toQuery, useData, useLiveReload, VERIFICATION } from '@/lib/admin';

export default function MechanicsPage() {
  const [filters, setFilters] = useState<Filters>({ ...NO_FILTERS, status: useSearchParams().get('status') || '' });
  const list = useData(`/admin/mechanics?${toQuery(filters)}`);
  useLiveReload(list.reload, ['verification_updated']);
  return (
    <Page title="Mechanics">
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
        ]}
      />
    </Page>
  );
}
