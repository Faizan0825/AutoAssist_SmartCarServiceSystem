'use client';

import React, { useState } from 'react';
import { PasswordInput } from '@/components/auth/PasswordInput';
import { Alert, Ask, Badge, Card, input, Page, primary, Question, secondary, Table } from '@/components/admin/ui';
import { dateTime, ROLE_NAMES, useAdmin, useData } from '@/lib/admin';
import { postToApi } from '@/lib/api';

const EMPTY = { name: '', email: '', phone: '', adminRole: 'SUPPORT', password: '' };
const [READ, MANAGE] = ['can see', 'can change'];

export default function StaffPage() {
  const { user: me } = useAdmin();
  const { data, error, loading, reload } = useData('/admin/staff');
  const [form, setForm] = useState<typeof EMPTY | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const set = (field: keyof typeof EMPTY) => (e: React.ChangeEvent<any>) => setForm((f) => f && { ...f, [field]: e.target.value });
  const roles = Object.entries(ROLE_NAMES).map(([key, label]) => <option key={key} value={key}>{label}</option>);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setProblem('');
    try {
      await postToApi('/admin/staff', form);
      setForm(null);
      reload();
    } catch (err: any) {
      setProblem(err.message);
    }
    setBusy(false);
  };
  const change = (person: any, body: Record<string, unknown>, title: string, isDanger = false) =>
    setQuestion({ title, text: 'They are signed out and have to sign in again.', button: 'Yes', isDanger, reason: false, run: () => postToApi(`/admin/staff/${person._id}`, body, 'PATCH') });

  return (
    <Page title="Staff" actions={<button type="button" onClick={() => setForm(EMPTY)} className={primary}>Add a person</button>}>
      <Ask question={question} onClose={() => setQuestion(null)} onDone={reload} />
      {form && (
        <Card title="New staff member">
          <form onSubmit={add} className="grid sm:grid-cols-2 gap-4 text-sm">
            <label>Name<input required minLength={2} value={form.name} onChange={set('name')} className={`${input} mt-1`} /></label>
            <label>Role<select value={form.adminRole} onChange={set('adminRole')} className={`${input} mt-1`}>{roles}</select></label>
            <label>Email<input required type="email" value={form.email} onChange={set('email')} className={`${input} mt-1`} /></label>
            <label>Mobile number<input required type="tel" value={form.phone} onChange={set('phone')} placeholder="0300 1234567" className={`${input} mt-1`} /></label>
            <label className="sm:col-span-2">First password, at least 12 characters<PasswordInput minLength={12} autoComplete="new-password" value={form.password} onChange={set('password')} /></label>
            <div className="sm:col-span-2 space-y-3"><Alert>{problem}</Alert><div className="flex gap-2"><button disabled={busy} className={primary}>Add</button><button type="button" onClick={() => setForm(null)} className={secondary}>Back</button></div></div>
          </form>
        </Card>
      )}
      <Table
        list={{ data: data?.staff, error, loading }}
        columns={[
          { label: 'Name', cell: (p) => <strong>{p.name}</strong> },
          { label: 'Contact', cell: (p) => <>{p.email}<br />{p.phone}</> },
          { label: 'Role', cell: (p) => (p._id === me.id ? ROLE_NAMES[p.adminRole] : <select aria-label={`Role of ${p.name}`} value={p.adminRole} onChange={(e) => change(p, { adminRole: e.target.value }, `Make ${p.name} ${ROLE_NAMES[e.target.value]}?`)} className={input}>{roles}</select>) },
          { label: 'Access', cell: (p) => <Badge tone={p.accountStatus === 'ACTIVE' ? 'green' : 'red'}>{p.accountStatus === 'ACTIVE' ? 'Active' : 'Blocked'}</Badge> },
          { label: 'Added', cell: (p) => dateTime(p.createdAt) },
          { label: 'Change', cell: (p) => p._id === me.id ? 'You' : <button type="button" className="font-semibold text-emerald-700 hover:underline" onClick={() => change(p, { active: p.accountStatus !== 'ACTIVE' }, p.accountStatus === 'ACTIVE' ? `Block ${p.name}?` : `Give ${p.name} access again?`, p.accountStatus === 'ACTIVE')}>{p.accountStatus === 'ACTIVE' ? 'Block' : 'Give access'}</button> },
        ]}
      />
      {data && (
        <Card title="What each role can do">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-slate-600"><th className="py-2 pr-4">Part</th>{Object.keys(ROLE_NAMES).map((role) => <th key={role} className="pr-4">{ROLE_NAMES[role]}</th>)}</tr></thead>
              <tbody>
                {Array.from(new Set<string>(data.permissions.map((p: string) => p.split('.')[0]))).map((area) => (
                  <tr key={area} className="border-t border-slate-100">
                    <td className="py-2 pr-4 capitalize">{area}</td>
                    {Object.keys(ROLE_NAMES).map((role) => {
                      const own: string[] = data.roles[role].filter((p: string) => p.startsWith(`${area}.`));
                      return <td key={role} className="pr-4">{own.length === 0 ? '–' : own.some((p) => !p.endsWith('.read')) ? MANAGE : READ}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </Page>
  );
}
