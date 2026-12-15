'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import { PrivateFile } from '@/components/PrivateFile';
import { Alert, Badge, danger, Facts, input, primary, secondary } from './ui';
import { dateTime, DOCUMENTS, useData, VERIFICATION } from '@/lib/admin';
import { postToApi } from '@/lib/api';
import { categoryLabel } from '@/lib/bidding';

type Decision = 'APPROVE' | 'REQUEST_DOCUMENTS' | 'REJECT';

const STEPS: Record<Decision | 'APPROVE_UNCHECKED', { title: string; text: string; button: string }> = {
  APPROVE: { title: 'Approve this mechanic?', text: 'The mechanic can then go online and send offers to customers.', button: 'Yes, approve' },
  // Shown in place of the APPROVE text when no documents were sent
  APPROVE_UNCHECKED: { title: 'Approve without documents?', text: 'The mechanic has not sent a CNIC or photos. Approve only if you know this person. The mechanic can then go online and send offers.', button: 'Approve anyway' },
  REQUEST_DOCUMENTS: { title: 'Which documents are missing?', text: 'The mechanic reads this text and can send the application again.', button: 'Ask for documents' },
  REJECT: { title: 'Reject this mechanic?', text: 'The mechanic reads this text. Open offers are withdrawn.', button: 'Reject' },
};

/** The application of one mechanic, with the approval decision, in a dialog over the list. */
export function MechanicReview({ id, onClose, onDone }: { id: string | null; onClose: () => void; onDone: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [opened, setOpened] = useState(0);
  const { data, error, reload } = useData(id && `/admin/people/${id}`);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');

  useEffect(() => {
    setDecision(null);
    setReason('');
    setFailure('');
    if (id) {
      setOpened((n) => n + 1);
      dialog.current?.showModal();
    } else dialog.current?.close();
  }, [id]);

  // The same mechanic opened again: show what changed since.
  useEffect(() => {
    if (opened > 1) reload();
  }, [opened]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFailure('');
    try {
      await postToApi(`/admin/mechanics/${id}/verification`, { decision, reason: reason.trim() || undefined }, 'PATCH');
      onClose();
      onDone();
    } catch (err: any) {
      setFailure(err.message);
    }
    setBusy(false);
  };

  const user = data?.user;
  const shown = user && String(user._id) === id;
  const status = user?.verificationStatus;
  const step = decision === 'APPROVE' && !user?.documents?.length ? 'APPROVE_UNCHECKED' : decision;
  const choose = (next: Decision) => {
    setDecision(next);
    setReason('');
    setFailure('');
  };

  return (
    <dialog ref={dialog} onClose={onClose} aria-label="Review mechanic" className="rounded-xl p-0 w-full max-w-3xl backdrop:bg-slate-900/50">
      {id && (
        <div className="p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">{shown ? user.name : 'Loading…'}</h2>
              {shown && <p className="text-sm text-slate-600">Registered {dateTime(user.createdAt)}</p>}
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="p-1 text-slate-500 hover:text-slate-900"><X className="w-5 h-5" /></button>
          </div>

          <Alert>{error}</Alert>
          {!shown && !error && <div className="h-64 rounded-xl bg-slate-100 animate-pulse" />}

          {shown && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={user.isApproved ? 'green' : status === 'PENDING' ? 'amber' : status === 'REJECTED' ? 'red' : 'grey'}>{VERIFICATION[status]}</Badge>
                {user.accountStatus === 'SUSPENDED' && <Badge tone="red">Suspended</Badge>}
              </div>
              {user.verificationNote && <p className="text-sm text-slate-700"><strong>Last note to the mechanic:</strong> {user.verificationNote}</p>}

              <Facts
                rows={[
                  ['Email', user.email], ['Mobile number', user.phone], ['CNIC', user.cnic], ['Certificate number', user.certificateNumber],
                  ['Workshop', user.workshopName || 'Mobile'], ['Address', user.address], ['Experience', `${user.experienceYears || 0} years`],
                  ['Repairs', user.serviceCategories?.map(categoryLabel).join(', ') || 'All types'], ['Skills', user.specializations?.join(', ')],
                ]}
              />

              <section>
                <h3 className="text-sm font-semibold text-slate-900 mb-2">Documents</h3>
                {user.documents?.length ? (
                  <div className="flex flex-wrap gap-4">
                    {user.avatarId && <figure><PrivateFile id={user.avatarId} label="Photo" className="w-32 h-24" /><figcaption className="text-xs text-slate-600 mt-1">Photo</figcaption></figure>}
                    {user.documents.map((d: any) => (
                      <figure key={d.fileId}><PrivateFile id={d.fileId} label={DOCUMENTS[d.kind]} className="w-32 h-24" /><figcaption className="text-xs text-slate-600 mt-1 max-w-32">{DOCUMENTS[d.kind]}</figcaption></figure>
                    ))}
                  </div>
                ) : (
                  <p className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-900">No documents yet. You can still approve this account, but nobody has checked the CNIC or the workshop.</p>
                )}
                {!!user.documents?.length && <p className="text-xs text-slate-500 mt-2">Click a document to open it in full size.</p>}
              </section>

              {decision ? (
                <form onSubmit={submit} className="space-y-3 border-t border-slate-200 pt-4">
                  <h3 className="font-semibold text-slate-900">{STEPS[step!].title}</h3>
                  <p className="text-sm text-slate-600">{STEPS[step!].text}</p>
                  {decision !== 'APPROVE' && (
                    <label className="block text-sm font-semibold text-slate-700">Message to the mechanic
                      <textarea required minLength={5} maxLength={500} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} className={`${input} mt-1`} />
                    </label>
                  )}
                  <Alert>{failure}</Alert>
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setDecision(null)} className={secondary}>Back</button>
                    <button disabled={busy} className={decision === 'REJECT' ? danger : primary}>{STEPS[step!].button}</button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-4">
                  {!user.isApproved && <button type="button" className={primary} disabled={user.accountStatus === 'SUSPENDED'} onClick={() => choose('APPROVE')}>Approve</button>}
                  {['PENDING', 'VERIFIED'].includes(status) && (
                    <>
                      <button type="button" className={secondary} onClick={() => choose('REQUEST_DOCUMENTS')}>Ask for documents</button>
                      <button type="button" className={danger} onClick={() => choose('REJECT')}>Reject</button>
                    </>
                  )}
                  <Link href={`/admin/people/${id}`} className="ms-auto text-sm font-semibold text-emerald-700 hover:underline">Full profile</Link>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </dialog>
  );
}
