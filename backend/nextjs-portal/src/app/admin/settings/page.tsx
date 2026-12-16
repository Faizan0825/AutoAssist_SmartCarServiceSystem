'use client';

import React, { useEffect, useState } from 'react';
import { Alert, Ask, Badge, Card, input, Notice, Page, primary, Question } from '@/components/admin/ui';
import { useData } from '@/lib/admin';
import { postToApi } from '@/lib/api';

const NUMBERS: [string, string, number, number][] = [
  ['commissionPercent', 'Commission (% of the repair price)', 0, 50],
  ['serviceFee', 'Service fee for the customer (Rs.)', 0, 10000],
  ['minOfferMinutes', 'Shortest time for offers (minutes)', 1, 1440],
  ['maxOfferMinutes', 'Longest time for offers (minutes)', 5, 10080],
  ['defaultRadiusKm', 'Search radius without an area (km)', 1, 200],
  ['maxActiveJobs', 'Jobs a mechanic can have at once', 1, 50],
  ['warrantyDays', 'Repair warranty (days, 0 = none)', 0, 90],
];
const SWITCHES: [string, string][] = [
  ['requireEmailVerification', 'Email must be confirmed before requests and offers'],
  ['requirePhoneVerification', 'Mobile number must be confirmed before requests and offers'],
  ['requireCertificate', 'Mechanics must add a certificate'],
  ['cashEnabled', 'Cash payment'],
  ['maintenanceMode', 'Maintenance: customers and mechanics cannot use the service'],
];
const INTEGRATIONS: [string, string][] = [['google', 'Google sign-in'], ['email', 'Email'], ['sms', 'SMS'], ['push', 'Push messages'], ['easypaisa', 'Easypaisa'], ['jazzcash', 'JazzCash']];

export default function SettingsPage() {
  const { data, error, reload } = useData('/admin/settings');
  const [form, setForm] = useState<any>(null);
  const [textKey, setTextKey] = useState('');
  const [news, setNews] = useState({ title: '', body: '', audience: 'ALL' });
  const [question, setQuestion] = useState<Question | null>(null);
  const [problem, setProblem] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (data) setForm(data.settings);
  }, [data]);
  if (!form) return error ? <Alert>{error}</Alert> : <div className="h-96 rounded-xl bg-slate-200 animate-pulse" />;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setProblem('');
    setNotice('');
    const fields = [...NUMBERS.map(([key]) => key), ...SWITCHES.map(([key]) => key), 'customerCancelUntil', 'languages', 'supportPhone', 'supportEmail', 'maintenanceMessage', 'notificationTemplates'];
    try {
      const numbers = Object.fromEntries(NUMBERS.map(([key]) => [key, Number(form[key])]));
      await postToApi('/admin/settings', { ...Object.fromEntries(fields.filter((key) => form[key] !== undefined).map((key) => [key, form[key]])), ...numbers }, 'PATCH');
      setNotice('Saved. New bookings use the new values.');
      reload();
    } catch (err: any) {
      setProblem(err.message);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const set = (key: string, value: unknown) => setForm((f: any) => ({ ...f, [key]: value }));
  const template = form.notificationTemplates?.[textKey] || {};
  const original = data.notificationTexts[textKey];
  const setTemplate = (field: 'title' | 'body', value: string) => set('notificationTemplates', { ...form.notificationTemplates, [textKey]: { ...template, [field]: value } });

  return (
    <Page title="Settings" text="Every change is written to the audit log.">
      <Ask question={question} onClose={() => setQuestion(null)} onDone={() => { setNews({ title: '', body: '', audience: 'ALL' }); setNotice('The message is on its way'); }} />
      <Alert>{problem}</Alert>
      <Notice>{notice}</Notice>
      <form onSubmit={save} className="grid lg:grid-cols-2 gap-4 items-start text-sm">
        <Card title="Money and rules">
          <div className="grid sm:grid-cols-2 gap-3">
            {NUMBERS.map(([key, label, min, max]) => <label key={key}>{label}<input required type="number" min={min} max={max} step={key === 'commissionPercent' ? 0.1 : 1} value={form[key]} onChange={(e) => set(key, e.target.value)} className={`${input} mt-1`} /></label>)}
            <label className="sm:col-span-2">Customers can cancel a booking until
              <select value={form.customerCancelUntil} onChange={(e) => set('customerCancelUntil', e.target.value)} className={`${input} mt-1`}><option value="CONFIRMED">the mechanic leaves</option><option value="EN_ROUTE">the mechanic arrives</option><option value="ARRIVED">the inspection starts</option></select>
            </label>
          </div>
        </Card>
        <Card title="On and off">
          <div className="space-y-3">
            {SWITCHES.map(([key, label]) => <label key={key} className="flex items-start gap-2"><input type="checkbox" checked={!!form[key]} onChange={(e) => set(key, e.target.checked)} className="mt-0.5" /> {label}</label>)}
            <label className="block">Text during maintenance<input required minLength={5} maxLength={200} value={form.maintenanceMessage} onChange={(e) => set('maintenanceMessage', e.target.value)} className={`${input} mt-1`} /></label>
          </div>
        </Card>
        <Card title="Contact and languages">
          <div className="space-y-3">
            <label className="block">Support phone number<input maxLength={30} value={form.supportPhone} onChange={(e) => set('supportPhone', e.target.value)} className={`${input} mt-1`} /></label>
            <label className="block">Support email<input type="email" maxLength={100} value={form.supportEmail} onChange={(e) => set('supportEmail', e.target.value)} className={`${input} mt-1`} /></label>
            <div className="flex gap-4">{[['en', 'English'], ['ur', 'Urdu']].map(([key, label]) => <label key={key} className="flex items-center gap-2"><input type="checkbox" checked={form.languages.includes(key)} onChange={(e) => set('languages', e.target.checked ? [...form.languages, key] : form.languages.filter((l: string) => l !== key))} /> {label}</label>)}</div>
          </div>
        </Card>
        <Card title="Texts of notifications">
          <div className="space-y-3">
            <select aria-label="Notification" value={textKey} onChange={(e) => setTextKey(e.target.value)} className={input}><option value="">Choose a notification</option>{Object.entries(data.notificationTexts).map(([key, value]: [string, any]) => <option key={key} value={key}>{value.en[0]}</option>)}</select>
            {original && (
              <>
                <label className="block">Title<input maxLength={80} value={template.title || ''} onChange={(e) => setTemplate('title', e.target.value)} placeholder={original.en[0]} className={`${input} mt-1`} /></label>
                <label className="block">Text<textarea rows={3} maxLength={300} value={template.body || ''} onChange={(e) => setTemplate('body', e.target.value)} placeholder={original.en[1]} className={`${input} mt-1`} /></label>
                <p className="text-slate-600">Leave a field empty to use the normal text. Words in curly brackets are filled in automatically. Your own text replaces the English one.</p>
              </>
            )}
          </div>
        </Card>
        <div className="lg:col-span-2"><button className={primary}>Save the settings</button></div>
      </form>
      <div className="grid lg:grid-cols-2 gap-4 items-start text-sm">
        <Card title="Outside services">
          <ul className="space-y-2">{INTEGRATIONS.map(([key, label]) => <li key={key} className="flex justify-between">{label} <Badge tone={data.integrations[key] ? 'green' : 'grey'}>{data.integrations[key] ? 'Set up' : 'Not set up'}</Badge></li>)}</ul>
          <p className="text-slate-600 mt-3">These are set up on the server. The setup guide describes how.</p>
        </Card>
        <Card title="Send news">
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); setQuestion({ title: 'Send this message now?', text: `"${news.title}" goes to ${{ ALL: 'all customers and mechanics', CUSTOMER: 'all customers', MECHANIC: 'all mechanics' }[news.audience]}. It cannot be taken back.`, button: 'Send', reason: false, run: () => postToApi('/admin/announcements', news) }); }}>
            <select aria-label="For" value={news.audience} onChange={(e) => setNews({ ...news, audience: e.target.value })} className={input}><option value="ALL">Everyone</option><option value="CUSTOMER">Customers</option><option value="MECHANIC">Mechanics</option></select>
            <input required minLength={3} maxLength={80} value={news.title} onChange={(e) => setNews({ ...news, title: e.target.value })} aria-label="Title" placeholder="Title" className={input} />
            <textarea required minLength={3} maxLength={500} rows={3} value={news.body} onChange={(e) => setNews({ ...news, body: e.target.value })} aria-label="Text" placeholder="Text" className={input} />
            <button className={primary}>Send</button>
          </form>
        </Card>
      </div>
    </Page>
  );
}
