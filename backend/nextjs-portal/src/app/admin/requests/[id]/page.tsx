'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Invoice } from '@/components/booking/Invoice';
import { PrivateFile } from '@/components/PrivateFile';
import { StatusBadge } from '@/components/StatusBadge';
import { Alert, Ask, Badge, Card, danger, Facts, Page, Question, secondary } from '@/components/admin/ui';
import { dateTime, TICKET_STATUS, useAdmin, useData, useLiveReload, words } from '@/lib/admin';
import { postToApi } from '@/lib/api';
import { BID_STATUS, carLabel, categoryLabel, PROBLEM_STARTED, rupees, STATUS, WORK_STATUSES } from '@/lib/bidding';

const ACTIONS: Record<string, string> = {
  OFFER: 'Offer', COUNTER: 'Customer suggests', ACCEPT_COUNTER: 'Mechanic agrees', DECLINE_COUNTER: 'Mechanic keeps the price', WITHDRAW: 'Withdrawn', DECLINE: 'Declined by the customer',
};

export default function RequestPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useAdmin();
  const { data, error, reload } = useData(`/admin/requests/${id}`);
  useLiveReload(reload);
  const [question, setQuestion] = useState<Question | null>(null);
  if (!data) return error ? <Alert>{error}</Alert> : <div className="h-96 rounded-xl bg-slate-200 animate-pulse" />;
  const { request: r, bids, payment, tickets, review } = data;
  const person = (p: any) => (p ? <><Link href={`/admin/people/${p._id}`} className="font-semibold text-emerald-700 hover:underline">{p.name}</Link> {p.phone}</> : '–');
  const coords = r.location?.coordinates;
  const files: [string, string[]][] = [['Problem', r.attachmentIds], ['Before the repair', r.beforePhotoIds], ['After the repair', r.afterPhotoIds]];

  return (
    <Page
      title={`${r.requestNumber}: ${carLabel(r)}`}
      actions={
        can('requests.manage') && (
          <>
            {r.status === 'DISPUTED' && (
              <button type="button" className={secondary} onClick={() => setQuestion({ title: 'Continue the booking?', text: 'The dispute ends and the booking goes on where it stopped. Both sides read your reason.', button: 'Continue the booking', run: (reason) => postToApi(`/admin/requests/${id}/dispute`, { outcome: 'CONTINUE', reason }) })}>
                End the dispute
              </button>
            )}
            {['OPEN', 'BIDDING', 'DISPUTED', ...WORK_STATUSES].includes(r.status) && (
              <button type="button" className={danger} onClick={() => setQuestion({ title: 'Cancel this request?', text: 'Both sides read your reason.', button: 'Cancel the request', isDanger: true, run: (reason) => r.status === 'DISPUTED' ? postToApi(`/admin/requests/${id}/dispute`, { outcome: 'CANCEL', reason }) : postToApi(`/admin/requests/${id}/cancel`, { reason }) })}>
                Cancel
              </button>
            )}
          </>
        )
      }
    >
      <Ask question={question} onClose={() => setQuestion(null)} onDone={reload} />
      <Alert>{error}</Alert>
      <div className="grid lg:grid-cols-3 gap-4 items-start">
        <div className="lg:col-span-2 space-y-4">
          <Card title="Request">
            <p className="text-sm mb-4"><StatusBadge status={r.status} /> {r.isEmergency && <Badge tone="red">Emergency</Badge>}</p>
            <p className="text-sm mb-4">{r.description}</p>
            <Facts
              rows={[
                ['Customer', person(r.customerId)], ['Mechanic', person(r.assignedMechanicId)], ['Type of repair', categoryLabel(r.serviceCategory)],
                ['Address', [r.address, r.landmark].filter(Boolean).join(', ')], ['Area', r.area],
                ['Position', coords?.length === 2 && <a href={`https://www.google.com/maps/search/?api=1&query=${coords[1]},${coords[0]}`} target="_blank" rel="noopener noreferrer" className="text-emerald-700 underline">Open the map</a>],
                ['Problem started', PROBLEM_STARTED[r.problemStarted]], ['Planned for', r.scheduledDate && dateTime(r.scheduledDate)], ['Offers until', dateTime(r.expiresAt)],
                ["Customer's price", r.offeredBudget && rupees(r.offeredBudget)], ['First agreed price', r.originalPrice && rupees(r.originalPrice)], ['Agreed price now', r.agreedPrice && rupees(r.agreedPrice)],
                ['Cancelled', r.cancelReason && `${r.cancelReason} (${r.cancelledBy?.name || 'deleted account'})`],
              ]}
            />
            {files.filter(([, ids]) => ids?.length).map(([label, ids]) => (
              <div key={label} className="mt-4"><p className="text-sm text-slate-500 mb-1">{label}</p><div className="flex flex-wrap gap-2">{ids.map((file, i) => <PrivateFile key={file} id={file} label={`${label} ${i + 1}`} />)}</div></div>
            ))}
            {r.mediaUrls?.length > 0 && (
              // eslint-disable-next-line @next/next/no-img-element
              <div className="mt-4 flex gap-2">{r.mediaUrls.map((src: string, i: number) => <img key={i} src={src} alt={`Problem photo ${i + 1}`} className="w-24 h-24 rounded-xl object-cover" />)}</div>
            )}
          </Card>
          <Card title={`Offers and negotiation (${bids.length})`}>
            {bids.length === 0 && <p className="text-sm text-slate-500">No offers</p>}
            <ul className="divide-y divide-slate-100">
              {bids.map((bid: any) => (
                <li key={bid._id} className="py-4 text-sm space-y-2">
                  <p className="flex flex-wrap items-center justify-between gap-2"><span>{person(bid.mechanicId)}</span><span><strong>{rupees(bid.totalCost)}</strong> <Badge tone={bid.status === 'ACCEPTED' ? 'green' : bid.status === 'PENDING' ? 'amber' : 'grey'}>{BID_STATUS[bid.status]?.label}</Badge></span></p>
                  <p className="text-slate-600">Labour {rupees(bid.laborCost)}, parts {rupees(bid.partsCost)}, inspection {rupees(bid.inspectionFee)}. Arrives in {bid.estimatedArrivalMinutes} min. {bid.note}</p>
                  <ol className="pl-4 border-l-2 border-slate-200 space-y-1">
                    {bid.negotiation?.map((n: any, i: number) => <li key={i}>{dateTime(n.at)}: {ACTIONS[n.action] || words(n.action)} {n.amount && rupees(n.amount)} {n.note && <span className="text-slate-600">&ldquo;{n.note}&rdquo;</span>}</li>)}
                  </ol>
                </li>
              ))}
            </ul>
          </Card>
          {r.priceRevisions?.length > 0 && (
            <Card title="Extra costs">
              <ul className="space-y-2 text-sm">{r.priceRevisions.map((x: any) => <li key={x._id}>{dateTime(x.createdAt)}: {rupees(x.previousTotal)} → {rupees(x.newTotal)}, {x.reason} <Badge>{words(x.status)}</Badge></li>)}</ul>
            </Card>
          )}
        </div>
        <div className="space-y-4">
          <Card title="Timeline">
            <ol className="space-y-3 text-sm border-l-2 border-emerald-200 pl-4">
              {r.statusHistory?.map((s: any, i: number) => <li key={i}><strong>{STATUS[s.status]?.label || s.status}</strong><br /><span className="text-slate-600">{dateTime(s.at)} {s.byId?.name}</span>{s.note && <><br />{s.note}</>}</li>)}
            </ol>
          </Card>
          {payment && <Card><Invoice payment={payment} isMechanic /></Card>}
          {tickets.length > 0 && <Card title="Tickets"><ul className="text-sm space-y-1">{tickets.map((t: any) => <li key={t._id}><Link href={`/admin/tickets/${t._id}`} className="font-semibold text-emerald-700 hover:underline">{t.ticketNumber}</Link> {t.subject} ({TICKET_STATUS[t.status]})</li>)}</ul></Card>}
          {review && <Card title="Review"><p className="text-sm"><strong>{review.rating} of 5</strong> {review.comment}</p></Card>}
        </div>
      </div>
    </Page>
  );
}
