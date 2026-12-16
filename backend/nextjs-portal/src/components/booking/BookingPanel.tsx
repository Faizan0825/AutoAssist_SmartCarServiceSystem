'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Camera, MessageSquare, Navigation, PhoneCall, RefreshCw, Star, Wrench } from 'lucide-react';
import { PrivateFile } from '@/components/PrivateFile';
import { StatusBadge } from '@/components/StatusBadge';
import { fetchFromApi, postToApi, uploadFile } from '@/lib/api';
import { chatHref, connectSocket, JOB_STEPS, rupees, STATUS, WORK_STATUSES } from '@/lib/bidding';
import { useConfig } from '@/lib/config';
import { currentUser } from '@/lib/session';
import { WarrantyCard } from '@/components/trust/WarrantyCard';
import { Invoice } from './Invoice';

const input = 'w-full px-3 py-2 border border-slate-300 rounded-xl text-sm';
const primary = 'px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold disabled:opacity-50';
const secondary = 'px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-sm font-bold disabled:opacity-50';
const card = 'bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3';

const NEXT_STEP: Record<string, [string, string][]> = {
  ASSIGNED: [['CONFIRMED', 'Confirm the booking']],
  CONFIRMED: [['EN_ROUTE', 'I am on my way'], ['ARRIVED', 'The car is at my workshop']],
  EN_ROUTE: [['ARRIVED', 'I have arrived']],
  INSPECTION: [['IN_PROGRESS', 'Start the repair']],
  IN_PROGRESS: [['COMPLETED', 'The repair is done']],
};

type Form = '' | 'cancel' | 'problem' | 'extra';

/** Everything about a booked job, for the customer and the mechanic: progress, price, code, photos, payment, review. */
export function BookingPanel({ requestId, onChanged }: { requestId: string; onChanged?: () => void }) {
  const config = useConfig();
  const [user] = useState(currentUser);
  const [job, setJob] = useState<any>(null);
  const [position, setPosition] = useState<{ coordinates: [number, number]; at: string } | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<Form>('');
  const [code, setCode] = useState('');
  const [text, setText] = useState('');
  const [extra, setExtra] = useState({ laborCost: '', partsCost: '' });
  const [stars, setStars] = useState(0);
  const onChangedRef = useRef(onChanged);
  onChangedRef.current = onChanged;

  const load = useCallback(async () => {
    const data = await fetchFromApi<any>(`/requests/${requestId}`);
    setJob(data);
    setPosition(data.mechanicLocation || null);
  }, [requestId]);

  useEffect(() => {
    const reload = () => load().catch((err) => setError(err.message));
    reload();
    const socket = connectSocket();
    socket.on('connect', () => socket.emit('join_request', requestId));
    socket.on('request_updated', (event: any) => event.requestId === requestId && reload());
    socket.on('mechanic_location', (event: any) => event.requestId === requestId && setPosition(event));
    return () => {
      socket.disconnect();
    };
  }, [load, requestId]);

  const isMechanic = !!job && user?.id === job.assignedMechanicId?._id;
  const isCustomer = !!job && user?.id === job.customerId?._id;
  const status: string = job?.status || '';

  // The customer sees the mechanic on the map only between leaving and arriving
  const shareLocation = isMechanic && status === 'EN_ROUTE';
  useEffect(() => {
    if (!shareLocation || !navigator.geolocation) return;
    let last = 0;
    const watch = navigator.geolocation.watchPosition(
      ({ coords }) => {
        if (Date.now() - last < 10_000) return;
        last = Date.now();
        postToApi(`/requests/${requestId}/location`, { coordinates: [coords.longitude, coords.latitude] }, 'PATCH').catch(() => {});
      },
      () => setNotice('Allow location access so the customer can follow you on the map.'),
      { enableHighAccuracy: true }
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, [shareLocation, requestId]);

  const run = async (action: () => Promise<unknown>, message = '') => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
      setForm('');
      setText('');
      setCode('');
      setExtra({ laborCost: '', partsCost: '' });
      setNotice(message);
    } catch (err: any) {
      setError(err.message);
    }
    await load().catch(() => {});
    onChangedRef.current?.();
    setBusy(false);
  };

  if (!job) {
    return error ? <p role="alert" className={card}>{error}</p> : <div className="h-64 bg-slate-100 rounded-2xl animate-pulse" />;
  }

  const other = isMechanic ? job.customerId : job.assignedMechanicId;
  const phone = isMechanic ? job.contactPhone || job.customerId?.phone : job.assignedMechanicId?.phone;
  const step = JOB_STEPS.indexOf(status);
  const pending = job.priceRevisions?.find((revision: any) => revision.status === 'PENDING');
  const answered = job.priceRevisions?.filter((revision: any) => revision.status !== 'PENDING') || [];
  const payment = job.payment;
  const cancelUntil = JOB_STEPS.indexOf(config?.customerCancelUntil || 'CONFIRMED');
  const canCancel = WORK_STATUSES.includes(status) && (isMechanic ? status !== 'IN_PROGRESS' : isCustomer && step <= cancelUntil);
  const canReport = (isCustomer || isMechanic) && (WORK_STATUSES.includes(status) || status === 'COMPLETED' || status === 'CLOSED');
  const place = job.location?.coordinates?.length === 2 ? `${job.location.coordinates[1]},${job.location.coordinates[0]}` : job.address;

  const move = (next: string, startCode?: string) => run(() => postToApi(`/requests/${requestId}/status`, { status: next, startCode }, 'PATCH'));
  const addPhotos = (kind: 'BEFORE' | 'AFTER') => (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 6);
    e.target.value = '';
    if (!files.length) return;
    run(async () => {
      const fileIds = await Promise.all(files.map((file) => uploadFile(file, 'JOB')));
      await postToApi(`/requests/${requestId}/photos`, { kind, fileIds });
    }, 'Photos added');
  };
  const toggle = (next: Form) => () => {
    setText('');
    setForm(form === next ? '' : next);
  };

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</p>}
      {notice && <p role="status" className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">{notice}</p>}

      <section className={card}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-11 h-11 rounded-full bg-slate-900 text-emerald-400 flex items-center justify-center shrink-0">
              <Wrench className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="font-bold text-slate-900 truncate">{other?.name || 'No mechanic booked'}</p>
              <p className="text-xs text-slate-500">
                {isMechanic ? 'Customer' : job.assignedMechanicId?.workshopName || 'Mechanic'}
              </p>
            </div>
          </div>
          <div className="text-right shrink-0">
            <p className="text-xl font-extrabold text-emerald-700">{rupees(job.finalCost ?? job.agreedPrice)}</p>
            <p className="text-[11px] text-slate-500">
              {job.agreedPrice !== job.originalPrice ? `Agreed price, first ${rupees(job.originalPrice)}` : 'Agreed price'}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <StatusBadge status={status} />
          {step >= 0 && <span className="text-xs text-slate-500">Step {step + 1} of {JOB_STEPS.length}</span>}
        </div>
        {step >= 0 && (
          <ol className="grid grid-cols-8 gap-1" aria-label="Progress">
            {JOB_STEPS.map((name, i) => (
              <li key={name} title={STATUS[name].label} aria-current={i === step ? 'step' : undefined} className={`h-1.5 rounded-full ${i <= step ? 'bg-emerald-500' : 'bg-slate-200'}`}>
                <span className="sr-only">{STATUS[name].label}</span>
              </li>
            ))}
          </ol>
        )}
        {job.cancelReason && <p className="text-sm text-slate-600">Reason: {job.cancelReason}</p>}

        <div className="flex flex-wrap gap-2">
          {phone && (
            <a href={`tel:${phone}`} className={`${primary} flex items-center gap-1.5`}>
              <PhoneCall className="w-4 h-4" /> Call
            </a>
          )}
          {other && job.assignedMechanicId && (
            <Link href={chatHref(job._id, job.assignedMechanicId._id)} className={`${secondary} flex items-center gap-1.5`}>
              <MessageSquare className="w-4 h-4" /> Chat
            </Link>
          )}
          {isMechanic && place && WORK_STATUSES.includes(status) && (
            <a href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place)}`} target="_blank" rel="noopener noreferrer" className={`${secondary} flex items-center gap-1.5`}>
              <Navigation className="w-4 h-4" /> Directions
            </a>
          )}
        </div>
        {status === 'EN_ROUTE' && isCustomer && (
          <p className="text-sm text-slate-600">
            {position ? (
              <a href={`https://www.google.com/maps/search/?api=1&query=${position.coordinates[1]},${position.coordinates[0]}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-emerald-700 hover:underline">
                See where the mechanic is (updated {new Date(position.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
              </a>
            ) : (
              "The mechanic's position appears here when their phone shares it."
            )}
          </p>
        )}
      </section>

      {isCustomer && job.startCode && (
        <section className="rounded-2xl bg-slate-900 text-white p-5 flex items-center justify-between gap-3">
          <div>
            <p className="font-bold">Start code</p>
            <p className="text-sm text-slate-300">Tell this code to the mechanic when you meet. Not before.</p>
            <button type="button" disabled={busy} onClick={() => run(() => postToApi(`/requests/${requestId}/start-code`), 'New code created')} className="mt-2 text-xs font-semibold text-emerald-400 flex items-center gap-1 hover:underline">
              <RefreshCw className="w-3 h-3" /> New code
            </button>
          </div>
          <p className="text-3xl font-extrabold tracking-[0.2em] tabular-nums">{job.startCode}</p>
        </section>
      )}

      {isMechanic && NEXT_STEP[status] && (
        <section className={card}>
          <h3 className="font-bold text-slate-900">Next step</h3>
          {pending && status === 'IN_PROGRESS' && <p className="text-sm text-slate-600">Wait for the customer&apos;s answer about the extra cost.</p>}
          <div className="flex flex-wrap gap-2">
            {NEXT_STEP[status].map(([next, label], i) => (
              <button key={next} type="button" disabled={busy || (next === 'COMPLETED' && !!pending)} onClick={() => move(next)} className={i ? secondary : primary}>
                {label}
              </button>
            ))}
          </div>
        </section>
      )}
      {isMechanic && status === 'ARRIVED' && (
        <form className={card} onSubmit={(e) => { e.preventDefault(); move('INSPECTION', code); }}>
          <h3 className="font-bold text-slate-900">Ask the customer for the start code</h3>
          <div className="flex gap-2">
            <input required inputMode="numeric" pattern="\d{4}" maxLength={4} value={code} onChange={(e) => setCode(e.target.value)} aria-label="Start code" placeholder="4 digits" className={`${input} max-w-[10rem]`} />
            <button disabled={busy} className={primary}>Start the inspection</button>
          </div>
        </form>
      )}

      {pending && (
        <section className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-5 space-y-3">
          <h3 className="font-bold text-slate-900">{isCustomer ? 'The mechanic asks for an extra cost' : 'Waiting for the customer'}</h3>
          <p className="text-sm text-slate-700">{pending.reason}</p>
          <p className="text-sm">
            Extra labour {rupees(pending.laborCost)}, parts {rupees(pending.partsCost)}. New total: <strong>{rupees(pending.newTotal)}</strong> instead of {rupees(pending.previousTotal)}.
          </p>
          <Photos ids={pending.photoIds} label="Extra cost photo" />
          {isCustomer && (
            <div className="flex gap-2">
              <button type="button" disabled={busy} onClick={() => run(() => postToApi(`/requests/${requestId}/revisions/${pending._id}`, { approve: true }, 'PATCH'), 'You approved the new price')} className={primary}>
                Approve {rupees(pending.newTotal)}
              </button>
              <button type="button" disabled={busy} onClick={() => run(() => postToApi(`/requests/${requestId}/revisions/${pending._id}`, { approve: false }, 'PATCH'), 'The price stays the same')} className={secondary}>
                Decline
              </button>
            </div>
          )}
          {isMechanic && (
            <button type="button" disabled={busy} onClick={() => run(() => fetchFromApi(`/requests/${requestId}/revisions/${pending._id}`, { method: 'DELETE' }))} className={secondary}>
              Withdraw
            </button>
          )}
        </section>
      )}
      {answered.length > 0 && (
        <section className={card}>
          <h3 className="font-bold text-slate-900">Price changes</h3>
          {answered.map((revision: any) => (
            <p key={revision._id} className="text-sm text-slate-600">
              {rupees(revision.previousTotal)} → {rupees(revision.newTotal)}: {revision.reason}{' '}
              <span className="font-semibold">({{ APPROVED: 'approved', REJECTED: 'declined', WITHDRAWN: 'withdrawn' }[revision.status as string]})</span>
            </p>
          ))}
        </section>
      )}

      {((isMechanic && ['ARRIVED', 'INSPECTION', 'IN_PROGRESS', 'COMPLETED'].includes(status)) || job.beforePhotoIds?.length > 0 || job.afterPhotoIds?.length > 0) && (
        <section className={card}>
          {([['BEFORE', 'Before the repair', job.beforePhotoIds, ['ARRIVED', 'INSPECTION', 'IN_PROGRESS']], ['AFTER', 'After the repair', job.afterPhotoIds, ['IN_PROGRESS', 'COMPLETED']]] as const).map(([kind, label, ids, when]) => (
            <div key={kind} className="space-y-2">
              <h3 className="font-bold text-slate-900 text-sm">{label}</h3>
              <div className="flex flex-wrap gap-2">
                <Photos ids={ids} label={label} />
                {isMechanic && (when as readonly string[]).includes(status) && (ids?.length || 0) < 6 && (
                  <label className="w-24 h-24 rounded-xl border border-dashed border-slate-300 flex flex-col items-center justify-center gap-1 text-xs text-slate-500 cursor-pointer hover:border-emerald-500">
                    <Camera className="w-5 h-5" /> Add
                    <input type="file" accept="image/jpeg,image/png" multiple disabled={busy} onChange={addPhotos(kind)} className="sr-only" />
                  </label>
                )}
                {!isMechanic && !ids?.length && <p className="text-sm text-slate-500">No photos yet</p>}
              </div>
            </div>
          ))}
        </section>
      )}

      {payment && (
        <section className={card}>
          <Invoice payment={payment} isMechanic={isMechanic} />
          {isCustomer && payment.status === 'PENDING' && status === 'COMPLETED' && (
            <>
              <p className="text-sm text-slate-600">
                {config?.paymentMethods.some((method) => method.key === 'CASH' && method.available)
                  ? 'Pay the mechanic in cash, then tell us here. The mechanic confirms it.'
                  : 'No payment method is available at the moment. Please contact support.'}
              </p>
              <button type="button" disabled={busy || !config?.paymentMethods.some((method) => method.key === 'CASH' && method.available)} onClick={() => run(() => postToApi(`/payments/${payment._id}/paid`, { method: 'CASH' }), 'The mechanic will confirm the payment')} className={primary}>
                I paid {rupees(payment.total)} in cash
              </button>
            </>
          )}
          {isCustomer && payment.status === 'AWAITING_MECHANIC' && <p className="text-sm text-slate-600">Waiting for the mechanic to confirm your payment.</p>}
          {isMechanic && ['PENDING', 'AWAITING_MECHANIC'].includes(payment.status) && status === 'COMPLETED' && (
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => confirm(`Did you receive ${rupees(payment.total)} in cash?`) && run(() => postToApi(`/payments/${payment._id}/confirm`), 'Payment confirmed')} className={primary}>
                I received {rupees(payment.total)}
              </button>
              {payment.status === 'AWAITING_MECHANIC' && (
                <button type="button" disabled={busy} onClick={() => run(() => postToApi(`/payments/${payment._id}/not-received`), 'The customer will be told')} className={secondary}>
                  Not received
                </button>
              )}
            </div>
          )}
        </section>
      )}

      <WarrantyCard job={job} isCustomer={isCustomer} isMechanic={isMechanic} busy={busy} run={run} />

      {job.review ? (
        <section className={card}>
          <h3 className="font-bold text-slate-900">{isCustomer ? 'Your review' : 'Review'}</h3>
          <Stars value={job.review.rating} />
          {job.review.comment && <p className="text-sm text-slate-600">{job.review.comment}</p>}
        </section>
      ) : (
        ((isCustomer && ['COMPLETED', 'CLOSED'].includes(status)) || (isMechanic && ['COMPLETED', 'CLOSED'].includes(status) && !job.feedbackGiven)) && (
          <form
            className={card}
            onSubmit={(e) => {
              e.preventDefault();
              if (!stars) return setError('Please choose the number of stars.');
              run(
                () => postToApi(isCustomer ? '/reviews' : `/requests/${requestId}/customer-feedback`, { ...(isCustomer && { requestId }), rating: stars, comment: text.trim() || undefined }),
                'Thank you for your review'
              );
            }}
          >
            <h3 className="font-bold text-slate-900">How was it with {other?.name}?</h3>
            <Stars value={stars} onChange={setStars} />
            <textarea rows={2} maxLength={500} value={form ? '' : text} disabled={!!form} onChange={(e) => setText(e.target.value)} placeholder="Comment (optional)" aria-label="Comment" className={input} />
            <button disabled={busy} className={primary}>Send review</button>
          </form>
        )
      )}

      {(canCancel || canReport || (isMechanic && ['INSPECTION', 'IN_PROGRESS'].includes(status) && !pending)) && (
        <section className={card}>
          <div className="flex flex-wrap gap-2">
            {isMechanic && ['INSPECTION', 'IN_PROGRESS'].includes(status) && !pending && (
              <button type="button" onClick={toggle('extra')} className={secondary}>Ask for an extra cost</button>
            )}
            {canReport && <button type="button" onClick={toggle('problem')} className={secondary}>Report a problem</button>}
            {canCancel && <button type="button" onClick={toggle('cancel')} className={`${secondary} text-rose-700`}>Cancel the booking</button>}
          </div>
          {form && (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (form === 'cancel') run(() => postToApi(`/requests/${requestId}/cancel`, { reason: text }, 'PATCH'), 'The booking was cancelled');
                if (form === 'problem') run(() => postToApi(`/requests/${requestId}/dispute`, { description: text }), 'Our support team will look at this');
                if (form === 'extra') {
                  run(
                    () => postToApi(`/requests/${requestId}/revisions`, { laborCost: Number(extra.laborCost), partsCost: Number(extra.partsCost), reason: text }),
                    'Sent to the customer. The price changes only if they approve.'
                  );
                }
              }}
            >
              {form === 'extra' && (
                <div className="grid grid-cols-2 gap-2">
                  {(['laborCost', 'partsCost'] as const).map((field) => (
                    <input key={field} type="number" min={0} value={extra[field]} onChange={(e) => setExtra((x) => ({ ...x, [field]: e.target.value }))} placeholder={field === 'laborCost' ? 'Extra labour (Rs.)' : 'Extra parts (Rs.)'} aria-label={field === 'laborCost' ? 'Extra labour in rupees' : 'Extra parts in rupees'} className={input} />
                  ))}
                </div>
              )}
              {form === 'problem' && <p className="text-sm text-slate-600">The booking is paused while our support team checks the problem.</p>}
              <textarea required autoFocus rows={3} minLength={form === 'problem' ? 10 : form === 'extra' ? 5 : 3} maxLength={form === 'cancel' ? 500 : 1000} value={text} onChange={(e) => setText(e.target.value)} placeholder={{ cancel: 'Why do you cancel?', problem: 'What happened?', extra: 'Why is it needed?' }[form]} aria-label="Reason" className={input} />
              <button disabled={busy} className={primary}>{{ cancel: 'Cancel the booking', problem: 'Send to support', extra: 'Ask the customer' }[form]}</button>
            </form>
          )}
        </section>
      )}
    </div>
  );
}

const Photos = ({ ids, label }: { ids?: string[]; label: string }) =>
  ids?.length ? (
    <div className="flex flex-wrap gap-2">
      {ids.map((id, i) => (
        <PrivateFile key={id} id={id} label={`${label} ${i + 1}`} />
      ))}
    </div>
  ) : null;

const Stars = ({ value, onChange }: { value: number; onChange?: (value: number) => void }) => (
  <div className="flex gap-1" role={onChange ? 'radiogroup' : 'img'} aria-label={onChange ? 'Stars' : `${value} of 5 stars`}>
    {[1, 2, 3, 4, 5].map((n) => {
      const star = <Star className={`w-6 h-6 ${n <= value ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />;
      return onChange ? (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} star${n === 1 ? '' : 's'}`} onClick={() => onChange(n)} className="p-1">
          {star}
        </button>
      ) : (
        <React.Fragment key={n}>{star}</React.Fragment>
      );
    })}
  </div>
);
