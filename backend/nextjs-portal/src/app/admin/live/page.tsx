'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import LiveMap, { Pin } from '@/components/admin/LiveMap';
import { StatusBadge } from '@/components/StatusBadge';
import { Badge, input, Page, Table } from '@/components/admin/ui';
import { dateTime, useData } from '@/lib/admin';
import { carLabel, connectSocket, isBiddingOpen, STATUS, WORK_STATUSES } from '@/lib/bidding';

const COLORS = { waiting: '#d97706', working: '#4f46e5', problem: '#e11d48', mechanic: '#059669' };
const GROUPS: Record<string, [string, (job: any) => boolean]> = {
  all: ['All', () => true],
  problem: ['Late or in dispute', (job) => job.isDelayed || job.status === 'DISPUTED'],
  waiting: ['Waiting for a mechanic', (job) => isBiddingOpen(job.status)],
  working: ['Booked or in repair', (job) => WORK_STATUSES.includes(job.status)],
  emergency: ['Emergencies', (job) => job.isEmergency],
};

export default function LivePage() {
  const router = useRouter();
  const { data, error, loading, reload } = useData('/admin/live');
  const [group, setGroup] = useState('all');
  const [moved, setMoved] = useState<Record<string, [number, number]>>({});

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const socket = connectSocket();
    // Several changes in one moment need only one new load
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(reload, 1000);
    };
    for (const event of ['request_updated', 'new_bidding_request', 'bid_accepted']) socket.on(event, later);
    socket.on('mechanic_location', (event: any) => setMoved((m) => ({ ...m, [event.requestId]: event.coordinates })));
    const interval = setInterval(reload, 60_000);
    return () => {
      socket.disconnect();
      clearInterval(interval);
      clearTimeout(timer);
    };
  }, [reload]);

  const jobs: any[] = useMemo(() => (data?.jobs || []).filter(GROUPS[group][1]), [data, group]);
  const pins = useMemo<Pin[]>(() => {
    const place = (id: string, coordinates: any, color: string, label: string, href: string): Pin[] =>
      coordinates?.length === 2 ? [{ id, coordinates, color, label, onClick: () => router.push(href) }] : [];
    return [
      ...(group === 'all' ? data?.mechanics || [] : []).flatMap((m: any) => place(m._id, m.location?.coordinates, COLORS.mechanic, `${m.name}, ${m.activeJobs || 0} active jobs`, `/admin/people/${m._id}`)),
      ...jobs.flatMap((job) => {
        const href = `/admin/requests/${job._id}`;
        const color = job.isDelayed || job.status === 'DISPUTED' ? COLORS.problem : isBiddingOpen(job.status) ? COLORS.waiting : COLORS.working;
        return [
          ...place(job._id, job.location?.coordinates, color, `${job.requestNumber}: ${STATUS[job.status].label}`, href),
          ...(job.status === 'EN_ROUTE' ? place(`${job._id}-m`, moved[job._id] || job.mechanicLocation?.coordinates, COLORS.mechanic, `${job.assignedMechanicId?.name} on the way`, href) : []),
        ];
      }),
    ];
  }, [data, group, jobs, moved, router]);

  return (
    <Page
      title="Live operations"
      text={data ? `${data.jobs.length} open jobs, ${data.mechanics.length} mechanics online` : undefined}
      actions={<select aria-label="Show" value={group} onChange={(e) => setGroup(e.target.value)} className={input}>{Object.entries(GROUPS).map(([key, [label, test]]) => <option key={key} value={key}>{label}{data ? ` (${data.jobs.filter(test).length})` : ''}</option>)}</select>}
    >
      <LiveMap pins={pins} />
      <p className="flex flex-wrap gap-4 text-sm text-slate-700">
        {([['Online mechanic', COLORS.mechanic], ['Waiting for a mechanic', COLORS.waiting], ['Booked or in repair', COLORS.working], ['Late or in dispute', COLORS.problem]] as const).map(([label, color]) => (
          <span key={label} className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full" style={{ background: color }} />{label}</span>
        ))}
      </p>
      <Table
        list={{ data: data && jobs, error, loading }}
        empty="No open jobs"
        columns={[
          { label: 'Number', cell: (r) => <Link href={`/admin/requests/${r._id}`} className="font-semibold text-emerald-700 hover:underline whitespace-nowrap">{r.requestNumber}</Link> },
          { label: 'Car', cell: (r) => <>{carLabel(r)} {r.isEmergency && <Badge tone="red">Emergency</Badge>}</> },
          { label: 'Status', cell: (r) => <><StatusBadge status={r.status} /> {r.isDelayed && <Badge tone="red">Late</Badge>}</> },
          { label: 'Customer', cell: (r) => <>{r.customerId?.name}<br />{r.customerId?.phone}</> },
          { label: 'Mechanic', cell: (r) => (r.assignedMechanicId ? <>{r.assignedMechanicId.name}<br />{r.assignedMechanicId.phone}</> : '–') },
          { label: 'Address', cell: (r) => r.address || r.area },
          { label: 'Last change', cell: (r) => dateTime(r.updatedAt) },
        ]}
      />
    </Page>
  );
}
