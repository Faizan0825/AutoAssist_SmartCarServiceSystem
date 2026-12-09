'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { PrivateFile } from '@/components/PrivateFile';
import { Alert, Card, Facts, input, Notice, Page, primary, secondary } from '@/components/admin/ui';
import { dateTime, TICKET_CATEGORY, TICKET_STATUS, useAdmin, useData } from '@/lib/admin';
import { postToApi } from '@/lib/api';
import { rupees, STATUS } from '@/lib/bidding';

export default function TicketPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useAdmin();
  const { data: t, error, reload } = useData(`/admin/tickets/${id}`);
  const officers = useData<any[]>('/admin/tickets/officers');
  const [answer, setAnswer] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [notice, setNotice] = useState('');
  if (!t) return error ? <Alert>{error}</Alert> : <div className="h-96 rounded-xl bg-slate-200 animate-pulse" />;

  const save = async (changes: Record<string, unknown>) => {
    setBusy(true);
    setProblem('');
    setNotice('');
    try {
      await postToApi(`/admin/tickets/${id}`, changes, 'PATCH');
      if (changes.answer) setAnswer('');
      if (changes.note) setNote('');
      setNotice('Saved');
      await reload();
    } catch (err: any) {
      setProblem(err.message);
    }
    setBusy(false);
  };
  const manage = can('tickets.manage');
  const person = (p: any) => (p ? <><Link href={`/admin/people/${p._id}`} className="font-semibold text-emerald-700 hover:underline">{p.name}</Link> {p.phone}</> : undefined);

  return (
    <Page title={`${t.ticketNumber || 'Ticket'}: ${t.subject}`}>
      <Alert>{problem || error}</Alert>
      <Notice>{notice}</Notice>
      <div className="grid lg:grid-cols-3 gap-4 items-start">
        <div className="lg:col-span-2 space-y-4">
          <Card>
            <p className="whitespace-pre-wrap text-slate-900 mb-4">{t.description}</p>
            {t.evidenceIds?.length > 0 && <div className="flex flex-wrap gap-2 mb-4">{t.evidenceIds.map((file: string, i: number) => <PrivateFile key={file} id={file} label={`Evidence ${i + 1}`} />)}</div>}
            <Facts
              rows={[
                ['From', person(t.userId)], ['About', person(t.aboutUserId)], ['Topic', TICKET_CATEGORY[t.category]], ['Received', dateTime(t.createdAt)],
                ['Booking', t.requestId && <><Link href={`/admin/requests/${t.requestId._id}`} className="font-semibold text-emerald-700 hover:underline">{t.requestId.requestNumber}</Link> {STATUS[t.requestId.status]?.label}{t.requestId.agreedPrice ? `, ${rupees(t.requestId.agreedPrice)}` : ''}</>],
                ['Our last answer', t.adminNote],
              ]}
            />
            {t.requestId && <p className="text-sm text-slate-600 mt-4">To end a dispute or cancel the booking, open the booking. Refunds are recorded under Money.</p>}
          </Card>
          {manage && (
            <Card title="Answer">
              <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save({ answer }); }}>
                <textarea required minLength={3} maxLength={2000} rows={4} value={answer} onChange={(e) => setAnswer(e.target.value)} aria-label="Answer" placeholder="The person who wrote to us reads this" className={input} />
                <div className="flex flex-wrap gap-2">
                  <button disabled={busy} className={secondary}>Send the answer</button>
                  <button type="button" disabled={busy || answer.trim().length < 3} onClick={() => save({ answer, status: 'RESOLVED' })} className={primary}>Send and mark as solved</button>
                </div>
              </form>
            </Card>
          )}
          <Card title="History">
            <ol className="space-y-3 text-sm">
              {t.activity?.map((a: any, i: number) => <li key={i}><span className="text-slate-600">{dateTime(a.at)} {a.byId?.name}:</span> <strong>{a.action === 'OPENED' ? 'Opened' : a.action}</strong>{a.note && <p className="whitespace-pre-wrap">{a.note}</p>}</li>)}
            </ol>
            {manage && (
              <form className="flex gap-2 mt-4" onSubmit={(e) => { e.preventDefault(); save({ note }); }}>
                <input required maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Internal note" placeholder="Internal note, only for staff" className={input} />
                <button disabled={busy} className={secondary}>Add</button>
              </form>
            )}
          </Card>
        </div>
        <Card title="Handling">
          <div className="space-y-3 text-sm">
            <label className="block">Status
              <select disabled={!manage || busy} value={t.status} onChange={(e) => save({ status: e.target.value })} className={`${input} mt-1`}>{Object.entries(TICKET_STATUS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
            </label>
            <label className="block">Priority
              <select disabled={!manage || busy} value={t.priority} onChange={(e) => save({ priority: e.target.value })} className={`${input} mt-1`}><option value="HIGH">High</option><option value="NORMAL">Normal</option><option value="LOW">Low</option></select>
            </label>
            <label className="block">Officer
              <select disabled={!manage || busy} value={t.assignedTo?._id || ''} onChange={(e) => save({ assignedTo: e.target.value || null })} className={`${input} mt-1`}><option value="">Nobody</option>{officers.data?.map((o) => <option key={o._id} value={o._id}>{o.name}</option>)}</select>
            </label>
          </div>
        </Card>
      </div>
    </Page>
  );
}
