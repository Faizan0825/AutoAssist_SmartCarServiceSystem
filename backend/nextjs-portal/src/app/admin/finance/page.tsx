'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { PAYMENT_STATUS } from '@/components/booking/Invoice';
import { Trend } from '@/components/admin/charts';
import { Ask, Badge, FilterBar, Filters, NO_FILTERS, Page, primary, Question, Table } from '@/components/admin/ui';
import { dateTime, toQuery, useAdmin, useData } from '@/lib/admin';
import { postToApi } from '@/lib/api';
import { rupees } from '@/lib/bidding';

const link = 'text-emerald-700 font-semibold hover:underline';

export default function FinancePage() {
  const { can } = useAdmin();
  const params = useSearchParams();
  const [filters, setFilters] = useState<Filters>({ ...NO_FILTERS, q: params.get('q') || '', status: params.get('status') || '' });
  const list = useData(`/admin/payments?${toQuery(filters)}`);
  const [chosen, setChosen] = useState<string[]>([]);
  const [question, setQuestion] = useState<Question | null>(null);
  const manage = can('finance.manage');
  const summary = list.data?.summary;
  const change = (next: Filters) => {
    setChosen([]);
    setFilters(next);
  };
  const settle = (ids: string[], settled: boolean) =>
    setQuestion({
      title: settled ? `Did the mechanic pay the commission for ${ids.length} invoice${ids.length === 1 ? '' : 's'}?` : 'Is the commission not paid after all?',
      button: settled ? 'Yes, it was paid' : 'Mark as not paid',
      reason: false,
      run: () => postToApi('/admin/payments/settlement', { ids, settled }),
    });

  return (
    <Page title="Money" text="Customers pay mechanics in cash. Mechanics then owe AutoAssist the commission and the service fee.">
      <Ask question={question} onClose={() => setQuestion(null)} onDone={() => { setChosen([]); list.reload(); }} />
      {summary && (
        <>
          <p className="text-sm text-slate-600">{filters.from || filters.to ? 'In the chosen period' : 'In the last 30 days'}. Amounts that are still open count from the start.</p>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {([
              ['Paid by customers', rupees(summary.gross), `${summary.payments} invoices`],
              ['AutoAssist revenue', rupees(summary.revenue), 'Commission and service fees'],
              ['Earned by mechanics', rupees(summary.mechanicNet), 'After the commission'],
              ['Refunds', rupees(summary.refunds), 'Recorded by staff'],
              ['Customers still have to pay', rupees(summary.outstanding), `${summary.outstandingCount} invoices`],
              ['Mechanics still owe AutoAssist', rupees(summary.commissionDue), 'Commission and fees of paid jobs'],
            ] as const).map(([label, value, note]) => (
              <div key={label} className="bg-white rounded-xl border border-slate-200 p-4"><p className="text-sm text-slate-600">{label}</p><p className="text-xl font-bold text-slate-900">{value}</p><p className="text-xs text-slate-500">{note}</p></div>
            ))}
          </div>
          <div className="grid lg:grid-cols-2 gap-4">
            <Trend title="Paid by customers" money rows={summary.trend} series={[{ key: 'gross', label: 'paid' }]} />
            <Trend title="AutoAssist revenue" money rows={summary.trend} series={[{ key: 'revenue', label: 'revenue' }]} />
          </div>
        </>
      )}
      <FilterBar filters={filters} onChange={change} exportKind="payments" statuses={[...Object.entries(PAYMENT_STATUS), ['COMMISSION_DUE', 'Commission not received']] as [string, string][]}>
        {chosen.length > 0 && <button type="button" className={primary} onClick={() => settle(chosen, true)}>Commission received ({chosen.length})</button>}
      </FilterBar>
      <Table
        list={list}
        onPage={(page) => change({ ...filters, page })}
        columns={[
          ...(manage
            ? [{
                label: '',
                cell: (p: any) =>
                  ['PAID', 'REFUNDED'].includes(p.status) && !p.commissionSettledAt ? (
                    <input type="checkbox" aria-label={`Choose ${p.invoiceNumber}`} checked={chosen.includes(p._id)} onChange={(e) => setChosen(e.target.checked ? [...chosen, p._id] : chosen.filter((id) => id !== p._id))} />
                  ) : null,
              }]
            : []),
          { label: 'Invoice', cell: (p) => <><strong>{p.invoiceNumber}</strong><br /><Link href={`/admin/requests/${p.requestId?._id}`} className={link}>{p.requestId?.requestNumber}</Link></> },
          { label: 'Customer', cell: (p) => p.customerId?.name || 'Deleted' },
          { label: 'Mechanic', cell: (p) => p.mechanicId?.name || 'Deleted' },
          { label: 'Status', cell: (p) => <><Badge tone={p.status === 'PAID' ? 'green' : p.status === 'REFUNDED' ? 'red' : 'amber'}>{PAYMENT_STATUS[p.status]}</Badge>{p.refund && <><br />{rupees(p.refund.amount)}: {p.refund.reason}</>}</> },
          { label: 'Total', right: true, cell: (p) => rupees(p.total) },
          { label: 'Commission and fee', right: true, cell: (p) => <>{rupees(p.commission + p.serviceFee)}{['PAID', 'REFUNDED'].includes(p.status) && <><br /><span className="text-xs text-slate-600">{p.commissionSettledAt ? 'received' : 'not received'}</span></>}</> },
          { label: 'Created', cell: (p) => dateTime(p.createdAt) },
          ...(manage
            ? [{
                label: 'Change',
                cell: (p: any) => (
                  <span className="flex flex-col items-start gap-1">
                    {['PENDING', 'AWAITING_MECHANIC'].includes(p.status) && (
                      <button type="button" className={link} onClick={() => setQuestion({ title: `Was ${p.invoiceNumber} paid?`, text: 'Use this only with proof, for example when the mechanic forgot to confirm.', button: 'Yes, it was paid', run: (reason) => postToApi(`/admin/payments/${p._id}/confirm`, { reason }) })}>Mark as paid</button>
                    )}
                    {p.status === 'PAID' && (
                      <button type="button" className={link} onClick={() => setQuestion({ title: `Record a refund for ${p.invoiceNumber}`, text: 'This only records the refund. Give the money back outside AutoAssist first.', button: 'Record the refund', amount: p.total, run: (reason, amount) => postToApi(`/admin/payments/${p._id}/refund`, { amount, reason }) })}>Refund</button>
                    )}
                    {p.commissionSettledAt && <button type="button" className={link} onClick={() => settle([p._id], false)}>Commission not received</button>}
                  </span>
                ),
              }]
            : []),
        ]}
      />
    </Page>
  );
}
