'use client';

import React, { useState } from 'react';
import { PrivateFile } from '@/components/PrivateFile';
import { Alert, Badge, Card, input, Page, primary, secondary, Table } from '@/components/admin/ui';
import { useData } from '@/lib/admin';
import { postToApi, uploadFile } from '@/lib/api';

const EMPTY = { key: '', name: '', nameUr: '', symptoms: '', subcategories: '', sortOrder: 100, isEmergency: false, isActive: true, iconFileId: null as string | null };

export default function CategoriesPage() {
  const list = useData<any[]>('/admin/categories');
  const [form, setForm] = useState<(typeof EMPTY & { _id?: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lines = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean);
  const set = (field: keyof typeof EMPTY) => (e: React.ChangeEvent<any>) => setForm((f) => f && { ...f, [field]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const edit = (c: any) => {
    setError('');
    setForm({
      ...EMPTY, ...c, nameUr: c.nameUr || '', iconFileId: c.iconFileId || null, subcategories: c.subcategories.join('\n'),
      symptoms: c.symptoms.map((s: any) => [s.en, s.ur].filter(Boolean).join(' | ')).join('\n'),
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const { _id, key, name, nameUr, isEmergency, isActive, iconFileId } = form!;
    setBusy(true);
    setError('');
    try {
      const data = {
        name, nameUr, isEmergency, isActive, iconFileId, sortOrder: Number(form!.sortOrder), subcategories: lines(form!.subcategories),
        symptoms: lines(form!.symptoms).map((line) => {
          const [en, ur] = line.split('|').map((part) => part.trim());
          return { en, ...(ur && { ur }) };
        }),
      };
      await (_id ? postToApi(`/admin/categories/${_id}`, data, 'PATCH') : postToApi('/admin/categories', { key, ...data }));
      setForm(null);
      list.reload();
    } catch (err: any) {
      setError(err.message);
    }
    setBusy(false);
  };
  const upload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const iconFileId = await uploadFile(file, 'CATEGORY');
      setForm((f) => f && { ...f, iconFileId });
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <Page title="Repair types" text="Customers choose from these in the app and on the website." actions={<button type="button" onClick={() => { setError(''); setForm(EMPTY); }} className={primary}>Add a type</button>}>
      {form && (
        <Card title={form._id ? form.name : 'New type'}>
          <form onSubmit={save} className="grid sm:grid-cols-2 gap-4 text-sm">
            <label>Name<input required minLength={2} maxLength={60} value={form.name} onChange={set('name')} className={`${input} mt-1`} /></label>
            <label>Name in Urdu<input dir="rtl" lang="ur" maxLength={60} value={form.nameUr} onChange={set('nameUr')} className={`${input} mt-1`} /></label>
            {!form._id && <label>Code, cannot be changed later<input required pattern="[A-Za-z0-9_]{2,50}" value={form.key} onChange={set('key')} placeholder="SUSPENSION" className={`${input} mt-1`} /></label>}
            <label>Position in the list<input required type="number" min={0} max={10000} value={form.sortOrder} onChange={set('sortOrder')} className={`${input} mt-1`} /></label>
            <label className="sm:col-span-2">Common problems, one per line, with the Urdu text after |<textarea rows={5} value={form.symptoms} onChange={set('symptoms')} className={`${input} mt-1`} /></label>
            <label className="sm:col-span-2">Sub-types, one per line<textarea rows={3} value={form.subcategories} onChange={set('subcategories')} className={`${input} mt-1`} /></label>
            <div className="flex items-center gap-3">
              {form.iconFileId && <PrivateFile key={form.iconFileId} id={form.iconFileId} label="Icon" className="w-12 h-12" />}
              <label className="font-semibold text-emerald-700 underline cursor-pointer">{form.iconFileId ? 'Change the icon' : 'Upload an icon'}<input type="file" accept="image/png,image/jpeg" onChange={upload} className="sr-only" /></label>
              {form.iconFileId && <button type="button" onClick={() => setForm({ ...form, iconFileId: null })} className="text-slate-600 underline">Remove</button>}
            </div>
            <div className="space-y-2">
              <label className="flex items-center gap-2"><input type="checkbox" checked={form.isActive} onChange={set('isActive')} /> Customers can choose it</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={form.isEmergency} onChange={set('isEmergency')} /> It is a roadside emergency</label>
            </div>
            <div className="sm:col-span-2 space-y-3"><Alert>{error}</Alert><div className="flex gap-2"><button disabled={busy} className={primary}>Save</button><button type="button" onClick={() => setForm(null)} className={secondary}>Back</button></div></div>
          </form>
        </Card>
      )}
      <Table
        list={list}
        columns={[
          { label: 'Name', cell: (c) => <><strong>{c.name}</strong><br /><span lang="ur" dir="rtl">{c.nameUr}</span></> },
          { label: 'Common problems', cell: (c) => c.symptoms.map((s: any) => s.en).join(', ') },
          { label: 'Sub-types', cell: (c) => c.subcategories.join(', ') || '–' },
          { label: 'Status', cell: (c) => <><Badge tone={c.isActive ? 'green' : 'grey'}>{c.isActive ? 'On' : 'Off'}</Badge> {c.isEmergency && <Badge tone="red">Emergency</Badge>}</> },
          { label: 'Change', cell: (c) => <button type="button" onClick={() => edit(c)} className="font-semibold text-emerald-700 hover:underline">Edit</button> },
        ]}
      />
    </Page>
  );
}
