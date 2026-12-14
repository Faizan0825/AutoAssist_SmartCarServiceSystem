'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { PrivateFile } from '@/components/PrivateFile';
import { fetchFromApi, postToApi, uploadFile } from '@/lib/api';
import { useConfig } from '@/lib/config';

const LiveMap = dynamic(() => import('@/components/admin/LiveMap'), { ssr: false });

const input = 'w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm';
const label = 'text-sm font-semibold text-slate-700 block mb-1';
const FILES = [
  ['avatar', 'Photo of your face', 'AVATAR'],
  ['CNIC_FRONT', 'CNIC, front', 'IDENTITY'],
  ['CNIC_BACK', 'CNIC, back', 'IDENTITY'],
  ['CNIC_SELFIE', 'You in front of your workshop, holding your CNIC', 'IDENTITY'],
  ['WORKSHOP_PHOTO_1', 'Workshop photo', 'IDENTITY'],
  ['WORKSHOP_PHOTO_2', 'Workshop photo', 'IDENTITY'],
  ['WORKSHOP_PHOTO_3', 'Workshop photo', 'IDENTITY'],
  ['CERTIFICATE', 'Certificate', 'IDENTITY'],
] as const;
/** Several workshop photos share one kind of document. */
const kindOf = (key: string) => key.replace(/_\d$/, '');
const OPTIONAL = ['CERTIFICATE', 'WORKSHOP_PHOTO_2', 'WORKSHOP_PHOTO_3'];

export default function MechanicVerificationPage() {
  const router = useRouter();
  const config = useConfig();
  const [data, setData] = useState<any>(null);
  const [files, setFiles] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [mapKey, setMapKey] = useState(0);

  useEffect(() => {
    fetchFromApi<any>('/auth/profile')
      .then((me) => {
        setData({
          cnic: me.cnic || '', address: me.address || '', experienceYears: me.experienceYears ?? '', workMode: me.workMode || 'MOBILE',
          workshopName: me.workshopName || '', serviceRadiusKm: me.serviceRadiusKm || 15, serviceCategories: me.serviceCategories || [],
          bio: me.bio || '', certificateNumber: me.certificateNumber || '', coordinates: me.location?.coordinates || null,
        });
        setFiles({
          ...(me.avatarId && { avatar: me.avatarId }),
          ...Object.fromEntries(
            (me.documents || []).map((d: any, i: number, all: any[]) =>
              d.kind === 'WORKSHOP_PHOTO'
                ? [`WORKSHOP_PHOTO_${all.slice(0, i + 1).filter((x) => x.kind === 'WORKSHOP_PHOTO').length}`, d.fileId]
                : [d.kind, d.fileId]
            )
          ),
        });
      })
      .catch((err) => setError(err.message));
  }, []);

  const set = (field: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setData((d: any) => ({ ...d, [field]: e.target.value }));

  const upload = (key: string, purpose: 'AVATAR' | 'IDENTITY') => async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(key);
    setError('');
    try {
      const id = await uploadFile(file, purpose);
      setFiles((f) => ({ ...f, [key]: id }));
    } catch (err: any) {
      setError(err.message);
    }
    setUploading('');
  };

  const locate = () =>
    navigator.geolocation?.getCurrentPosition(
      ({ coords }) => {
        setData((d: any) => ({ ...d, coordinates: [coords.longitude, coords.latitude] }));
        setMapKey((k) => k + 1);
      },
      () => setError('Your position could not be found. Please choose your city instead.'),
      { enableHighAccuracy: true, timeout: 15000 }
    );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!files.avatar) return setError('Please add a photo of your face.');
    if (!files.CNIC_FRONT || !files.CNIC_BACK) return setError('Please add the front and back of your CNIC.');
    if (!files.CNIC_SELFIE) return setError('Please add a photo of yourself in front of your workshop, holding your CNIC.');
    if (!Object.keys(files).some((k) => k.startsWith('WORKSHOP_PHOTO'))) return setError('Please add at least one photo of your workshop.');
    if (!data.coordinates) return setError('Please tell us where you work.');
    setBusy(true);
    try {
      const { avatar, ...documents } = files;
      await postToApi('/auth/mechanic-verification', {
        ...data,
        experienceYears: Number(data.experienceYears),
        serviceRadiusKm: Number(data.serviceRadiusKm),
        certificateNumber: data.certificateNumber || undefined,
        avatarId: avatar,
        documents: Object.entries(documents).map(([key, fileId]) => ({ kind: kindOf(key), fileId })),
      });
      router.push('/dashboard/mechanic');
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  };

  if (!data) return error ? <p role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</p> : <div className="h-64 bg-slate-100 rounded-2xl animate-pulse" />;

  return (
    <form onSubmit={submit} className="max-w-2xl bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Become a verified mechanic</h2>
        <p className="text-sm text-slate-500 mt-1">Only our verification team can see your CNIC and documents.</p>
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        <label><span className={label}>CNIC number</span><input required value={data.cnic} onChange={set('cnic')} inputMode="numeric" placeholder="35202-1234567-1" className={input} /></label>
        <label><span className={label}>Years of experience</span><input required type="number" min={0} max={70} value={data.experienceYears} onChange={set('experienceYears')} className={input} /></label>
      </div>
      <label className="block"><span className={label}>Address</span><input required minLength={5} value={data.address} onChange={set('address')} className={input} /></label>
      <div className="grid sm:grid-cols-2 gap-4">
        <label>
          <span className={label}>How do you work?</span>
          <select value={data.workMode} onChange={set('workMode')} className={input}>
            <option value="MOBILE">I go to the customer</option>
            <option value="WORKSHOP">In my workshop</option>
            <option value="BOTH">Both</option>
          </select>
        </label>
        <label><span className={label}>Distance you travel (km)</span><input required type="number" min={1} max={100} value={data.serviceRadiusKm} onChange={set('serviceRadiusKm')} className={input} /></label>
      </div>
      {data.workMode !== 'MOBILE' && (
        <label className="block"><span className={label}>Workshop name</span><input required value={data.workshopName} onChange={set('workshopName')} className={input} /></label>
      )}
      <div>
        <span className={label}>Where do you work?</span>
        <div className="flex flex-wrap gap-2">
          <select
            aria-label="City"
            value=""
            onChange={(e) => {
              setData((d: any) => ({ ...d, coordinates: config?.areas[Number(e.target.value)]?.center || null }));
              setMapKey((k) => k + 1);
            }}
            className={`${input} max-w-xs`}
          >
            <option value="" disabled>{data.coordinates ? 'Position saved. Choose to change' : 'Choose your city'}</option>
            {config?.areas.map((area, i) => <option key={i} value={i}>{[area.zone, area.city].filter(Boolean).join(', ')}</option>)}
          </select>
          <button type="button" onClick={locate} className="px-4 rounded-xl border border-slate-300 text-sm font-semibold">Use my position</button>
        </div>
        {data.coordinates && (
          <div className="mt-3 space-y-1">
            <LiveMap
              key={mapKey}
              className="h-56"
              center={data.coordinates}
              pins={[{ id: 'workshop', coordinates: data.coordinates, color: '#059669', label: data.workshopName || 'Workshop' }]}
              onPick={(coordinates) => setData((d: any) => ({ ...d, coordinates }))}
            />
            <p className="text-xs text-slate-500">Click the map to move the pin to your workshop.</p>
          </div>
        )}
      </div>
      <fieldset>
        <legend className={label}>What do you repair?</legend>
        <div className="flex flex-wrap gap-2">
          {config?.categories.map((c) => {
            const on = data.serviceCategories.includes(c.key);
            return (
              <button
                key={c.key}
                type="button"
                aria-pressed={on}
                onClick={() => setData((d: any) => ({ ...d, serviceCategories: on ? d.serviceCategories.filter((k: string) => k !== c.key) : [...d.serviceCategories, c.key] }))}
                className={`px-3 py-1.5 rounded-full border text-sm ${on ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-slate-300 text-slate-700'}`}
              >
                {c.name}
              </button>
            );
          })}
        </div>
      </fieldset>
      <label className="block"><span className={label}>About you (optional)</span><textarea rows={2} maxLength={500} value={data.bio} onChange={set('bio')} className={input} /></label>
      <label className="block"><span className={label}>Certificate number (optional)</span><input maxLength={60} value={data.certificateNumber} onChange={set('certificateNumber')} className={input} /></label>
      <div className="grid sm:grid-cols-2 gap-4">
        {FILES.map(([key, name, purpose]) => (
          <div key={key} className="flex items-center gap-3">
            {files[key] && <PrivateFile key={files[key]} id={files[key]} label={name} className="w-16 h-16" />}
            <label className="text-sm">
              <span className="block font-semibold text-slate-700">{name}{OPTIONAL.includes(key) && !(key === 'CERTIFICATE' && config?.requireCertificate) && ' (optional)'}</span>
              <span className="text-emerald-700 font-semibold underline cursor-pointer">{uploading === key ? 'Uploading…' : files[key] ? 'Change' : 'Add file'}</span>
              <input type="file" accept={purpose === 'AVATAR' || key === 'CNIC_SELFIE' || key.startsWith('WORKSHOP') ? 'image/jpeg,image/png' : 'image/jpeg,image/png,application/pdf'} onChange={upload(key, purpose)} className="sr-only" />
            </label>
          </div>
        ))}
      </div>
      {error && <p role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">{error}</p>}
      <button disabled={busy || !!uploading} className="w-full py-3 rounded-xl bg-emerald-600 text-white font-bold disabled:opacity-50">
        {busy ? 'Sending…' : 'Send for approval'}
      </button>
    </form>
  );
}
