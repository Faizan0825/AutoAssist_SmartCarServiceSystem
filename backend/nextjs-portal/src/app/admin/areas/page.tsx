'use client';

import React, { useMemo, useState } from 'react';
import LiveMap from '@/components/admin/LiveMap';
import { Alert, Badge, Card, input, Page, primary, secondary, Table } from '@/components/admin/ui';
import { useData } from '@/lib/admin';
import { postToApi } from '@/lib/api';

const EMPTY = { city: '', zone: '', center: null as [number, number] | null, coverageKm: 40, matchRadiusKm: 15, maxMatchRadiusKm: 50, emergencyEnabled: true, isActive: true };
type Area = typeof EMPTY & { _id?: string };

export default function AreasPage() {
  const list = useData<any[]>('/admin/areas');
  const [form, setForm] = useState<Area | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pins = useMemo(() => (form?.center ? [{ id: 'center', coordinates: form.center, color: '#059669', label: form.city || 'Centre' }] : []), [form?.center, form?.city]);
  const set = (field: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => f && { ...f, [field]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const { _id, city, zone, center, emergencyEnabled, isActive } = form!;
    if (!center) return setError('Click on the map to choose the centre of the area.');
    setBusy(true);
    setError('');
    try {
      const data = { city, zone, center, emergencyEnabled, isActive, coverageKm: Number(form!.coverageKm), matchRadiusKm: Number(form!.matchRadiusKm), maxMatchRadiusKm: Number(form!.maxMatchRadiusKm) };
      await (_id ? postToApi(`/admin/areas/${_id}`, data, 'PUT') : postToApi('/admin/areas', data));
      setForm(null);
      list.reload();
    } catch (err: any) {
      setError(err.message);
    }
    setBusy(false);
  };
  const edit = (area: Area) => {
    setError('');
    setForm({ ...EMPTY, ...area, zone: area.zone || '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <Page title="Areas" text="Requests are possible only inside an active area." actions={<button type="button" onClick={() => edit(EMPTY)} className={primary}>Add an area</button>}>
      {form && (
        <Card title={form._id ? [form.city, form.zone].filter(Boolean).join(', ') : 'New area'}>
          <form onSubmit={save} className="grid lg:grid-cols-2 gap-5 text-sm">
            <div className="space-y-2"><p>Click on the map to set the centre.</p><LiveMap key={form._id || 'new'} center={form.center || undefined} pins={pins} onPick={(center) => setForm((f) => f && { ...f, center })} className="h-80" /></div>
            <div className="space-y-3">
              <label className="block">City<input required minLength={2} maxLength={60} value={form.city} onChange={set('city')} className={`${input} mt-1`} /></label>
              <label className="block">Zone (optional)<input maxLength={60} value={form.zone} onChange={set('zone')} className={`${input} mt-1`} /></label>
              <div className="grid grid-cols-3 gap-2">
                <label>Size of the area (km)<input required type="number" min={1} max={500} value={form.coverageKm} onChange={set('coverageKm')} className={`${input} mt-1`} /></label>
                <label>First search (km)<input required type="number" min={1} max={200} value={form.matchRadiusKm} onChange={set('matchRadiusKm')} className={`${input} mt-1`} /></label>
                <label>Widest search (km)<input required type="number" min={1} max={200} value={form.maxMatchRadiusKm} onChange={set('maxMatchRadiusKm')} className={`${input} mt-1`} /></label>
              </div>
              <label className="flex items-center gap-2"><input type="checkbox" checked={form.isActive} onChange={set('isActive')} /> Requests are possible here</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={form.emergencyEnabled} onChange={set('emergencyEnabled')} /> Roadside emergencies are possible here</label>
              <Alert>{error}</Alert>
              <div className="flex gap-2"><button disabled={busy} className={primary}>Save</button><button type="button" onClick={() => setForm(null)} className={secondary}>Back</button></div>
            </div>
          </form>
        </Card>
      )}
      <Table
        list={list}
        columns={[
          { label: 'Area', cell: (a) => <strong>{[a.city, a.zone].filter(Boolean).join(', ')}</strong> },
          { label: 'Size', right: true, cell: (a) => `${a.coverageKm} km` },
          { label: 'Search for mechanics', right: true, cell: (a) => `${a.matchRadiusKm} to ${a.maxMatchRadiusKm} km` },
          { label: 'Emergencies', cell: (a) => (a.emergencyEnabled ? 'Yes' : 'No') },
          { label: 'Status', cell: (a) => <Badge tone={a.isActive ? 'green' : 'grey'}>{a.isActive ? 'On' : 'Off'}</Badge> },
          { label: 'Change', cell: (a) => <button type="button" onClick={() => edit(a)} className="font-semibold text-emerald-700 hover:underline">Edit</button> },
        ]}
      />
    </Page>
  );
}
