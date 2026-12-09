'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Badge, FilterBar, Filters, NO_FILTERS, Page, Table } from '@/components/admin/ui';
import { dateTime, toQuery, useData } from '@/lib/admin';

export default function CustomersPage() {
  const [filters, setFilters] = useState<Filters>({ ...NO_FILTERS, status: useSearchParams().get('status') || '' });
  const list = useData(`/admin/customers?${toQuery(filters)}`);
  return (
    <Page title="Customers">
      <FilterBar filters={filters} onChange={setFilters} exportKind="customers" statuses={[["SUSPENDED","Suspended"],["DELETION","Asked for deletion"]]} />
      <Table
        list={list}
        onPage={(page) => setFilters({ ...filters, page })}
        columns={[
          { label: 'Name', cell: (u) => <Link href={`/admin/people/${u._id}`} className="font-semibold text-emerald-700 hover:underline">{u.name}</Link> },
          { label: 'Contact', cell: (u) => <>{u.email}<br />{u.phone}</> },
          {
            label: 'Status',
            cell: (u) => (u.deletionRequestedAt ? <Badge tone="amber">Asked for deletion</Badge> : u.accountStatus === 'SUSPENDED' ? <Badge tone="red">Suspended</Badge> : <Badge tone="green">Active</Badge>),
          },
          { label: 'Registered', cell: (u) => dateTime(u.createdAt) },
        ]}
      />
    </Page>
  );
}
