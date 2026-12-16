'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Ask, Badge, input, Page, Question, Table } from '@/components/admin/ui';
import { PrivateFile } from '@/components/PrivateFile';
import { dateTime, toQuery, useAdmin, useData, words } from '@/lib/admin';
import { postToApi } from '@/lib/api';

const TONE = { OPEN: 'amber', FIXED: 'green', REJECTED: 'red' } as const;

/** Customers who say the same fault came back after a repair. The mechanic fixes it; staff can settle a disagreement. */
export default function WarrantyPage() {
  const { can } = useAdmin();
  const [filters, setFilters] = useState({ status: 'OPEN' });
  const list = useData<{ claims: any[] }>(`/admin/warranty-claims?${toQuery(filters)}`);
  const [question, setQuestion] = useState<Question | null>(null);
  const settle = (request: any, status: 'FIXED' | 'REJECTED') =>
    setQuestion({
      title: status === 'FIXED' ? 'Mark this claim as fixed?' : 'Turn this claim down?',
      text: status === 'FIXED' ? 'The customer is told the fault is fixed.' : 'The customer is told the reason.',
      button: status === 'FIXED' ? 'Fixed' : 'Turn down',
      isDanger: status === 'REJECTED',
      reason: status === 'REJECTED' ? true : 'optional',
      run: (note) => postToApi(`/requests/${request._id}/warranty`, { status, note: note || undefined }, 'PATCH'),
    });

  return (
    <Page
      title="Warranty"
      text="If the same fault comes back within the warranty days, the mechanic fixes it again free of charge."
      actions={
        <select aria-label="Show" value={filters.status} onChange={(e) => setFilters({ status: e.target.value })} className={input}>
          <option value="OPEN">Open</option>
          <option value="FIXED">Fixed again</option>
          <option value="REJECTED">Turned down</option>
          <option value="">All</option>
        </select>
      }
    >
      <Ask question={question} onClose={() => setQuestion(null)} onDone={list.reload} />
      <Table
        list={{ data: list.data?.claims, error: list.error, loading: list.loading }}
        empty="No warranty claims here"
        columns={[
          { label: 'Booking', cell: (r) => <Link href={`/admin/requests/${r._id}`} className="font-semibold text-emerald-700 hover:underline">{r.requestNumber}</Link> },
          { label: 'Repair', cell: (r) => <>{words(r.serviceCategory)}{r.carModelName && <p className="text-slate-500">{r.carModelName}</p>}</> },
          {
            label: 'What came back',
            cell: (r) => (
              <div className="space-y-1 max-w-xs">
                <p>{r.warrantyClaim.description}</p>
                {r.warrantyClaim.photoIds?.length > 0 && (
                  <div className="flex gap-1">
                    {r.warrantyClaim.photoIds.map((id: string, i: number) => <PrivateFile key={id} id={id} label={`Warranty photo ${i + 1}`} className="w-12 h-12" />)}
                  </div>
                )}
                {r.warrantyClaim.note && <p className="text-slate-500">{r.warrantyClaim.note}</p>}
              </div>
            ),
          },
          { label: 'Customer', cell: (r) => r.customerId?.name || 'Deleted' },
          { label: 'Mechanic', cell: (r) => r.assignedMechanicId?.name || 'Deleted' },
          { label: 'Claimed', cell: (r) => dateTime(r.warrantyClaim.createdAt) },
          { label: 'Status', cell: (r) => <Badge tone={TONE[r.warrantyClaim.status as keyof typeof TONE]}>{words(r.warrantyClaim.status)}</Badge> },
          {
            label: 'Change',
            cell: (r) =>
              r.warrantyClaim.status === 'OPEN' && can('requests.manage') ? (
                <span className="flex gap-3 font-semibold text-emerald-700">
                  <button type="button" className="hover:underline" onClick={() => settle(r, 'FIXED')}>Fixed</button>
                  <button type="button" className="hover:underline text-rose-700" onClick={() => settle(r, 'REJECTED')}>Turn down</button>
                </span>
              ) : (
                '–'
              ),
          },
        ]}
      />
    </Page>
  );
}
