'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { AlertCircle, ArrowLeft, CheckCircle } from 'lucide-react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

const CATEGORIES = ['Engine', 'Brakes', 'Electrical', 'Body', 'Suspension', 'Exhaust', 'Cooling', 'Other'];
const CONDITIONS = [
  { value: 'NEW', label: 'New' },
  { value: 'USED', label: 'Used' },
  { value: 'REFURBISHED', label: 'Refurbished' },
];

export default function EditPartPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'Engine',
    condition: 'NEW',
    price: '',
    compatibleMakes: '',
    partNumber: '',
    isAvailable: true,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [unauthorized, setUnauthorized] = useState(false);

  const token = typeof window !== 'undefined' ? localStorage.getItem('autoassist_token') : '';

  useEffect(() => {
    if (!token) {
      router.push('/signin');
      return;
    }

    let currentUserId = '';
    let currentUserRole = '';
    try {
      const u = JSON.parse(localStorage.getItem('autoassist_user') || '{}');
      currentUserId = u.id || u._id || '';
      currentUserRole = u.role || '';
    } catch {}

    fetch(`${API}/parts/${id}`)
      .then((r) => r.json())
      .then((d) => {
        const part = d.data;
        if (!part) {
          setError('Part not found');
          setLoading(false);
          return;
        }
        const sellerId = part.sellerId?._id || part.sellerId;
        if (sellerId !== currentUserId && currentUserRole !== 'ADMIN') {
          setUnauthorized(true);
          setLoading(false);
          return;
        }
        setForm({
          title: part.title || '',
          description: part.description || '',
          category: part.category || 'Engine',
          condition: part.condition || 'NEW',
          price: String(part.price || ''),
          compatibleMakes: Array.isArray(part.compatibleMakes) ? part.compatibleMakes.join(', ') : '',
          partNumber: part.partNumber || '',
          isAvailable: part.isAvailable ?? true,
        });
        setLoading(false);
      })
      .catch(() => {
        setError('Failed to load part');
        setLoading(false);
      });
  }, [id, token, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await fetch(`${API}/parts/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          title: form.title,
          description: form.description,
          category: form.category,
          condition: form.condition,
          price: Number(form.price),
          compatibleMakes: form.compatibleMakes.split(',').map((s) => s.trim()).filter(Boolean),
          partNumber: form.partNumber || undefined,
          isAvailable: form.isAvailable,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to update listing');
      router.push(`/marketplace/${id}`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-slate-50 py-10 px-4">
        <div className="max-w-2xl mx-auto space-y-6">
          <div className="flex items-center gap-3">
            <button onClick={() => router.back()} className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-2xl font-bold text-slate-800">Edit Listing</h1>
              <p className="text-sm text-slate-500 mt-0.5">Update your spare part details</p>
            </div>
          </div>

          {loading ? (
            <div className="h-64 bg-slate-100 rounded-xl animate-pulse" />
          ) : unauthorized ? (
            <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-sm text-red-700 flex items-center gap-2">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              You are not authorized to edit another seller&apos;s listing.
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-5">
              <div>
                <label className="text-sm font-medium text-slate-700 block mb-1.5">Title *</label>
                <input required value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500" />
              </div>

              <div>
                <label className="text-sm font-medium text-slate-700 block mb-1.5">Description *</label>
                <textarea required rows={4} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 resize-none" />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium text-slate-700 block mb-1.5">Category *</label>
                  <select value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500">
                    {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-700 block mb-1.5">Condition *</label>
                  <select value={form.condition} onChange={(e) => setForm((f) => ({ ...f, condition: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500">
                    {CONDITIONS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium text-slate-700 block mb-1.5">Price ($) *</label>
                  <input required type="number" min={0} step={0.01} value={form.price} onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500" />
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-700 block mb-1.5">Part Number</label>
                  <input value={form.partNumber} onChange={(e) => setForm((f) => ({ ...f, partNumber: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500" />
                </div>
              </div>

              <div>
                <label className="text-sm font-medium text-slate-700 block mb-1.5">Compatible Makes (comma-separated)</label>
                <input value={form.compatibleMakes} onChange={(e) => setForm((f) => ({ ...f, compatibleMakes: e.target.value }))}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500" />
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input type="checkbox" checked={form.isAvailable} onChange={(e) => setForm((f) => ({ ...f, isAvailable: e.target.checked }))}
                  className="accent-sky-600" />
                <CheckCircle className="w-4 h-4 text-green-600" /> Listing is available (uncheck to mark as Sold)
              </label>

              {error && (
                <div className="flex items-center gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" /> {error}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => router.back()} className="px-5 py-2.5 text-sm text-slate-600 hover:text-slate-800">Cancel</button>
                <button type="submit" disabled={saving}
                  className="px-6 py-2.5 bg-sky-600 text-white rounded-lg text-sm font-medium hover:bg-sky-700 disabled:opacity-60 transition">
                  {saving ? 'Saving…' : 'Save Changes'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
      <Footer />
    </>
  );
}
