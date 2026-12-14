'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { PAYMENT_STATUS } from '@/components/booking/Invoice';
import { PrivateFile } from '@/components/PrivateFile';
import { StatusBadge } from '@/components/StatusBadge';
import { Alert, Ask, Badge, Card, danger, Facts, Page, primary, Question, secondary, Table } from '@/components/admin/ui';
import { dateTime, TICKET_STATUS, useAdmin, useData, VERIFICATION } from '@/lib/admin';
import { fetchFromApi, postToApi } from '@/lib/api';
import { BID_STATUS, carLabel, categoryLabel, rupees } from '@/lib/bidding';

const DOCUMENTS: Record<string, string> = { CNIC_FRONT: 'CNIC, front', CNIC_BACK: 'CNIC, back', WORKSHOP_PHOTO: 'Workshop photo', CNIC_SELFIE: 'Photo holding the CNIC at the workshop', CERTIFICATE: 'Certificate', OTHER: 'Other document' };
const MODES: Record<string, string> = { MOBILE: 'Goes to the customer', WORKSHOP: 'In the workshop', BOTH: 'Workshop and at the customer' };

export default function PersonPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useAdmin();
  const { data, error, reload } = useData(`/admin/people/${id}`);
  const [question, setQuestion] = useState<Question | null>(null);
  if (!data) return error ? <Alert>{error}</Alert> : <div className="h-96 rounded-xl bg-slate-200 animate-pulse" />;

  const { user, requests, vehicles, reviews, offers, tickets, payments, earnings, feedback } = data;
  const isMechanic = user.role === 'MECHANIC';
  const suspended = user.accountStatus === 'SUSPENDED';
  const decide = (decision: string, title: string, button: string, isDanger = false) =>
    setQuestion({
      title, button, isDanger,
      reason: decision === 'APPROVE' ? false : true,
      text: decision === 'APPROVE' ? 'The mechanic can then go online and send offers.' : 'The mechanic reads this text and can send the application again.',
      run: (reason) => postToApi(`/admin/mechanics/${id}/verification`, { decision, reason: reason || undefined }, 'PATCH'),
    });

  return (
    <Page
      title={user.name}
      text={isMechanic ? 'Mechanic' : 'Customer'}
      actions={
        can('customers.manage') && (
          <>
            <button
              type="button"
              className={suspended ? secondary : danger}
              onClick={() =>
                setQuestion({
                  title: suspended ? `Reactivate ${user.name}?` : `Suspend ${user.name}?`,
                  text: suspended ? undefined : 'They are signed out everywhere and open offers are withdrawn. Booked jobs stay and need your attention.',
                  button: suspended ? 'Reactivate' : 'Suspend',
                  isDanger: !suspended,
                  run: (reason) => postToApi(`/admin/people/${id}/suspension`, { suspended: !suspended, reason }, 'PATCH'),
                })
              }
            >
              {suspended ? 'Reactivate' : 'Suspend'}
            </button>
            {user.deletionRequestedAt && (
              <button type="button" className={danger} onClick={() => setQuestion({ title: `Delete the data of ${user.name}?`, text: 'This cannot be undone. Invoices and reviews stay without personal details.', button: 'Delete for ever', isDanger: true, reason: false, run: () => fetchFromApi(`/admin/people/${id}`, { method: 'DELETE' }) })}>
                Delete the account
              </button>
            )}
          </>
        )
      }
    >
      <Ask question={question} onClose={() => setQuestion(null)} onDone={reload} />
      <Alert>{error}</Alert>
      <div className="grid lg:grid-cols-3 gap-4">
        <Card title="Profile" className="lg:col-span-2">
          <div className="flex flex-col sm:flex-row gap-5">
            {user.avatarId && <PrivateFile id={user.avatarId} label="Photo" />}
            <Facts
              rows={[
                ['Account', suspended ? <>{'Suspended: '}{user.suspendedReason}</> : user.accountStatus === 'DELETED' ? 'Deleted' : 'Active'],
                ['Asked for deletion', user.deletionRequestedAt && dateTime(user.deletionRequestedAt)],
                ['Email', <>{user.email} {user.emailVerified && <Badge tone="green">Confirmed</Badge>}</>],
                ['Mobile number', <>{user.phone} {user.phoneVerified && <Badge tone="green">Confirmed</Badge>}</>],
                ['Address', user.address],
                ['Registered', dateTime(user.createdAt)],
                ...(isMechanic
                  ? ([
                      ['Workshop', user.workshopName], ['How they work', MODES[user.workMode]], ['Experience', `${user.experienceYears || 0} years`],
                      ['Travels up to', `${user.serviceRadiusKm || 25} km`], ['Repairs', user.serviceCategories?.map(categoryLabel).join(', ') || 'All types'],
                      ['Skills', user.specializations?.join(', ')], ['Rating', user.totalReviews ? `${user.avgRating.toFixed(1)} from ${user.totalReviews} reviews` : 'No reviews'],
                      ['Finished jobs', user.completedJobs || 0], ['Available', user.isAvailable ? 'Online' : 'Offline'], ['About', user.bio],
                    ] as [string, React.ReactNode][])
                  : []),
              ]}
            />
          </div>
        </Card>
        {isMechanic ? (
          <Card title="Verification">
            <div className="space-y-4 text-sm">
              <Badge tone={user.isApproved ? 'green' : user.verificationStatus === 'PENDING' ? 'amber' : 'grey'}>{VERIFICATION[user.verificationStatus]}</Badge>
              {user.verificationNote && <p>{user.verificationNote}</p>}
              {can('mechanics.verify') ? (
                <>
                  <Facts rows={[['CNIC', user.cnic], ['Certificate number', user.certificateNumber]]} />
                  <div className="flex flex-wrap gap-3">
                    {user.documents?.map((d: any) => (
                      <figure key={d.fileId}><PrivateFile id={d.fileId} label={DOCUMENTS[d.kind]} className="w-28 h-20" /><figcaption className="text-xs text-slate-600">{DOCUMENTS[d.kind]}</figcaption></figure>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {user.verificationStatus === 'PENDING' && <button type="button" className={primary} onClick={() => decide('APPROVE', `Approve ${user.name}?`, 'Approve')}>Approve</button>}
                    {['PENDING', 'VERIFIED'].includes(user.verificationStatus) && (
                      <>
                        <button type="button" className={secondary} onClick={() => decide('REQUEST_DOCUMENTS', 'Which documents are missing?', 'Ask for documents')}>Ask for documents</button>
                        <button type="button" className={danger} onClick={() => decide('REJECT', `Reject ${user.name}?`, 'Reject', true)}>Reject</button>
                      </>
                    )}
                  </div>
                </>
              ) : (
                <p className="text-slate-600">Only the verification team can see the CNIC and documents.</p>
              )}
            </div>
          </Card>
        ) : (
          <Card title={`Cars (${vehicles.length})`}>
            <ul className="text-sm space-y-1">{vehicles.map((v: any) => <li key={v._id}>{v.year} {v.make} {v.model}, {v.licensePlate}</li>)}</ul>
          </Card>
        )}
      </div>

      {isMechanic && (
        <div className="grid sm:grid-cols-2 gap-4">
          <Card title="Offers"><Facts rows={Object.entries(offers).map(([status, count]) => [BID_STATUS[status]?.label || status, String(count)])} /></Card>
          {earnings && <Card title="Earnings"><Facts rows={[['Paid jobs', earnings.jobs], ['Paid by customers', rupees(earnings.gross)], ['Commission', rupees(earnings.commission)], ['Kept by the mechanic', rupees(earnings.net)]]} /></Card>}
        </div>
      )}

      {can('requests.read') && (
        <>
          <h2 className="font-semibold text-slate-900">Requests and bookings</h2>
          <Table
            list={{ data: requests }}
            columns={[
              { label: 'Number', cell: (r) => <Link href={`/admin/requests/${r._id}`} className="font-semibold text-emerald-700 hover:underline">{r.requestNumber}</Link> },
              { label: 'Car', cell: carLabel },
              { label: isMechanic ? 'Customer' : 'Mechanic', cell: (r) => (isMechanic ? r.customerId : r.assignedMechanicId)?.name || '–' },
              { label: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
              { label: 'Price', right: true, cell: (r) => (r.agreedPrice ? rupees(r.agreedPrice) : '–') },
              { label: 'Sent', cell: (r) => dateTime(r.createdAt) },
            ]}
          />
        </>
      )}
      {can('finance.read') && (
        <>
          <h2 className="font-semibold text-slate-900">Payments</h2>
          <Table
            list={{ data: payments }}
            columns={[
              { label: 'Invoice', cell: (p) => p.invoiceNumber },
              { label: 'Booking', cell: (p) => p.requestId?.requestNumber },
              { label: 'Status', cell: (p) => PAYMENT_STATUS[p.status] },
              { label: 'Total', right: true, cell: (p) => rupees(p.total) },
              { label: 'Commission', right: true, cell: (p) => rupees(p.commission) },
              { label: 'Created', cell: (p) => dateTime(p.createdAt) },
            ]}
          />
        </>
      )}
      <div className="grid lg:grid-cols-2 gap-4">
        <Card title={isMechanic ? 'Reviews from customers' : 'Reviews written'}>
          <ul className="space-y-3 text-sm">
            {reviews.length === 0 && <li className="text-slate-500">None</li>}
            {reviews.map((r: any) => <li key={r._id}><strong>{r.rating} of 5</strong> {r.isHidden && <Badge tone="red">Hidden</Badge>} {r.comment} <span className="text-slate-500">({(isMechanic ? r.customerId : r.mechanicId)?.name})</span></li>)}
          </ul>
        </Card>
        {can('tickets.read') && (
          <Card title="Tickets">
            <ul className="space-y-2 text-sm">
              {tickets.length === 0 && <li className="text-slate-500">None</li>}
              {tickets.map((t: any) => <li key={t._id}><Link href={`/admin/tickets/${t._id}`} className="font-semibold text-emerald-700 hover:underline">{t.ticketNumber}</Link> {t.subject} ({TICKET_STATUS[t.status]})</li>)}
            </ul>
          </Card>
        )}
        {feedback.length > 0 && (
          <Card title="Feedback from mechanics">
            <ul className="space-y-2 text-sm">{feedback.map((f: any) => <li key={f._id}><strong>{f.customerFeedback.rating} of 5</strong> {f.customerFeedback.comment} <span className="text-slate-500">({f.requestNumber})</span></li>)}</ul>
          </Card>
        )}
      </div>
    </Page>
  );
}
