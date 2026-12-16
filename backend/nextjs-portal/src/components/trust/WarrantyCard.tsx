'use client';

import React, { useState } from 'react';
import { Camera, ShieldCheck } from 'lucide-react';
import { PrivateFile } from '@/components/PrivateFile';
import { postToApi, uploadFile } from '@/lib/api';

const input = 'w-full px-3 py-2 border border-slate-300 rounded-xl text-sm';
const primary = 'px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold disabled:opacity-50';
const card = 'bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3';

const CLAIM_STATUS: Record<string, [string, string]> = {
  OPEN: ['Waiting for the mechanic', 'bg-amber-100 text-amber-800'],
  FIXED: ['Fixed again', 'bg-emerald-100 text-emerald-800'],
  REJECTED: ['Turned down', 'bg-rose-100 text-rose-800'],
};

interface Props {
  job: any;
  isCustomer: boolean;
  isMechanic: boolean;
  busy: boolean;
  /** BookingPanel's run(): shows errors and the notice, and reloads the job. */
  run: (action: () => Promise<unknown>, message?: string) => Promise<void>;
}

/**
 * The repair warranty and, for the mechanic, the "show in my gallery" switch. The customer can report within the
 * warranty days after a paid repair that the same fault came back; the mechanic then fixes it again free of charge.
 */
export function WarrantyCard({ job, isCustomer, isMechanic, busy, run }: Props) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const claim = job.warrantyClaim;
  const until = job.warrantyUntil ? new Date(job.warrantyUntil) : null;
  const active = !!until && until > new Date();
  const canShowcase = isMechanic && ['COMPLETED', 'CLOSED'].includes(job.status) && job.beforePhotoIds?.length > 0 && job.afterPhotoIds?.length > 0;

  if (!claim && !until && !canShowcase) return null;

  const addPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 4 - photos.length);
    e.target.value = '';
    setUploading(true);
    try {
      const ids = await Promise.all(files.map((file) => uploadFile(file, 'COMPLAINT')));
      setPhotos((current) => [...current, ...ids]);
    } finally {
      setUploading(false);
    }
  };

  return (
    <section className={card}>
      {(claim || until) && (
        <div className="space-y-2">
          <h3 className="font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" aria-hidden /> Repair warranty
          </h3>
          {until && !claim && (
            <p className="text-sm text-slate-600">
              {active ? 'If the same fault comes back, the mechanic fixes it again free of charge until' : 'The warranty ended on'}{' '}
              <strong>{until.toLocaleDateString('en-PK')}</strong>.
            </p>
          )}

          {claim && (
            <div className="space-y-2">
              <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${CLAIM_STATUS[claim.status]?.[1]}`}>{CLAIM_STATUS[claim.status]?.[0]}</span>
              <p className="text-sm text-slate-700">{claim.description}</p>
              {claim.photoIds?.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {claim.photoIds.map((id: string, i: number) => (
                    <PrivateFile key={id} id={id} label={`Warranty photo ${i + 1}`} />
                  ))}
                </div>
              )}
              {claim.note && <p className="text-sm text-slate-600 bg-slate-50 px-3 py-2 rounded-xl">{claim.note}</p>}
              {isMechanic && claim.status === 'OPEN' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => confirm('Did you fix the fault again?') && run(() => postToApi(`/requests/${job._id}/warranty`, { status: 'FIXED' }, 'PATCH'), 'The customer was told')}
                  className={primary}
                >
                  I fixed it again
                </button>
              )}
            </div>
          )}

          {isCustomer && !claim && active && job.status === 'CLOSED' &&
            (open ? (
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(() => postToApi(`/requests/${job._id}/warranty`, { description: text.trim(), photoIds: photos }), 'The mechanic was told');
                }}
              >
                <textarea required autoFocus rows={3} minLength={10} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder="What came back?" aria-label="What came back?" className={input} />
                <div className="flex flex-wrap gap-2">
                  {photos.map((id, i) => (
                    <PrivateFile key={id} id={id} label={`Warranty photo ${i + 1}`} />
                  ))}
                  {photos.length < 4 && (
                    <label className="w-24 h-24 rounded-xl border border-dashed border-slate-300 flex flex-col items-center justify-center gap-1 text-xs text-slate-500 cursor-pointer hover:border-emerald-500">
                      <Camera className="w-5 h-5" /> Add
                      <input type="file" accept="image/jpeg,image/png" multiple disabled={uploading} onChange={addPhotos} className="sr-only" />
                    </label>
                  )}
                </div>
                <button disabled={busy || uploading} className={primary}>Send to the mechanic</button>
              </form>
            ) : (
              <button type="button" onClick={() => setOpen(true)} className="text-sm font-semibold text-emerald-700 hover:underline">
                The same fault came back
              </button>
            ))}
        </div>
      )}

      {canShowcase && (
        <label className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 first:border-0 first:pt-0">
          <span>
            <span className="block text-sm font-bold text-slate-900">Show in my gallery</span>
            <span className="block text-xs text-slate-500">Customers see the before and after photos on your profile</span>
          </span>
          <input
            type="checkbox"
            role="switch"
            checked={!!job.showcase}
            disabled={busy}
            onChange={(e) => run(() => postToApi(`/requests/${job._id}/showcase`, { show: e.target.checked }, 'PATCH'))}
            className="w-5 h-5 accent-emerald-600"
          />
        </label>
      )}
    </section>
  );
}
