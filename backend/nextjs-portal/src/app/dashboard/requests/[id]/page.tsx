'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { BookingPanel } from '@/components/booking/BookingPanel';
import { CarStartsBadge } from '@/components/bidding/CarStartsBadge';
import { OfferList } from '@/components/bidding/OfferList';
import { GoogleMapView } from '@/components/GoogleMapView';
import { PrivateFile } from '@/components/PrivateFile';
import { StatusBadge } from '@/components/StatusBadge';
import { fetchFromApi, postToApi } from '@/lib/api';
import { carLabel, categoryLabel, connectSocket, isBiddingOpen, PROBLEM_STARTED, rupees } from '@/lib/bidding';
import { currentUser } from '@/lib/session';

export default function RequestDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [user] = useState(currentUser);
  const [request, setRequest] = useState<any>(null);
  const [bids, setBids] = useState<any[]>([]);
  const [error, setError] = useState('');
  const isCustomer = user?.role === 'CUSTOMER';

  const load = useCallback(async () => {
    const data = await fetchFromApi<any>(`/requests/${id}`);
    if (isCustomer && isBiddingOpen(data.status)) setBids(await fetchFromApi<any[]>(`/bids/request/${id}`));
    setRequest(data);
  }, [id, isCustomer]);

  useEffect(() => {
    const reload = () => load().catch((err) => setError(err.message));
    reload();
    const socket = connectSocket();
    socket.on('connect', () => socket.emit('join_request', id));
    for (const event of ['bid_received', 'bid_updated', 'bid_accepted', 'request_updated']) socket.on(event, reload);
    return () => {
      socket.disconnect();
    };
  }, [id, load]);

  const repost = async () => {
    try {
      const created = await postToApi(`/requests/${id}/repost`);
      router.push(`/dashboard/user?request=${created._id}`);
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (!request) {
    return error ? (
      <p role="alert" className="text-center py-16 text-slate-600">{error}</p>
    ) : (
      <div className="h-64 bg-slate-100 rounded-2xl animate-pulse" />
    );
  }

  const coords = request.location?.coordinates;
  const open = isBiddingOpen(request.status);

  return (
    <div className="space-y-5 max-w-5xl">
      <div className="flex items-center gap-3">
        <button onClick={() => router.back()} aria-label="Back" className="p-2 rounded-lg text-slate-500 hover:bg-slate-100">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h2 className="text-2xl font-bold text-slate-900">{carLabel(request)}</h2>
          <p className="text-sm text-slate-500">{request.requestNumber}</p>
        </div>
      </div>
      {error && <p role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex items-center gap-2 flex-wrap">
            <StatusBadge status={request.status} />
            {request.isEmergency && <span className="text-xs font-bold text-rose-700">Emergency</span>}
            <CarStartsBadge value={request.carStarts} />
          </div>
          <p className="text-slate-700">
            <strong>{categoryLabel(request.serviceCategory)}:</strong> {request.description}
          </p>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            {(
              [
                ['Place', request.address],
                ['Landmark', request.landmark],
                ['Problem started', PROBLEM_STARTED[request.problemStarted]],
                ['Planned for', request.scheduledDate && new Date(request.scheduledDate).toLocaleString('en-PK')],
                ["Customer's price", request.offeredBudget && rupees(request.offeredBudget)],
                ['Sent', new Date(request.createdAt).toLocaleString('en-PK')],
              ] as [string, string | undefined][]
            )
              .filter(([, value]) => value)
              .map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-slate-500">{label}</dt>
                  <dd className="text-slate-800">{value}</dd>
                </div>
              ))}
          </dl>
          {(request.mediaUrls?.length > 0 || request.attachmentIds?.length > 0) && (
            <div className="flex flex-wrap gap-2">
              {request.mediaUrls?.map((src: string, i: number) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={i} src={src} alt={`Problem photo ${i + 1}`} className="w-24 h-24 rounded-xl object-cover border border-slate-200" />
              ))}
              {request.attachmentIds?.map((fileId: string, i: number) => (
                <PrivateFile key={fileId} id={fileId} label={`Attachment ${i + 1}`} />
              ))}
            </div>
          )}
          {(coords?.length === 2 || request.address) && (
            <GoogleMapView
              lat={coords?.[1] || 31.5204}
              lng={coords?.[0] || 74.3587}
              queryText={coords?.length === 2 ? `${coords[1]},${coords[0]}` : request.address}
              heightClass="h-52"
            />
          )}
        </section>

        <div className="space-y-4">
          {open && isCustomer && <OfferList request={request} bids={bids} onChanged={load} />}
          {open && user?.role === 'MECHANIC' && (
            <Link href={`/dashboard/mechanic?job=${request._id}`} className="block text-center py-3 rounded-xl bg-emerald-600 text-white font-bold">
              Send or change an offer
            </Link>
          )}
          {request.assignedMechanicId && <BookingPanel requestId={request._id} />}
          {isCustomer && ['CANCELLED', 'EXPIRED'].includes(request.status) && (
            <button type="button" onClick={repost} className="w-full py-3 rounded-xl bg-emerald-600 text-white font-bold">
              Send this request again
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
