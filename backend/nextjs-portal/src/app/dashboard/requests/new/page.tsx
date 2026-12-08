'use client';

import React, { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, AlertCircle, Navigation } from 'lucide-react';
import { GoogleMapView } from '@/components/GoogleMapView';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

const SERVICE_CATEGORIES = [
  { value: 'ENGINE_DIAGNOSTIC', label: 'Engine Diagnostic' },
  { value: 'BRAKE_SERVICE', label: 'Brake Service' },
  { value: 'ROUTINE_MAINTENANCE', label: 'Oil Change / Routine Maintenance' },
  { value: 'ELECTRICAL', label: 'Electrical Repair' },
  { value: 'AC_SERVICE', label: 'AC Service' },
  { value: 'WHEEL_ALIGNMENT', label: 'Tire / Wheel Alignment' },
  { value: 'BATTERY_REPLACEMENT', label: 'Battery Replacement' },
  { value: 'BODY_WORK', label: 'Body Work' },
  { value: 'EMERGENCY_ROADSIDE', label: 'Emergency Roadside Assistance' },
  { value: 'OTHER', label: 'Other' },
];

interface Vehicle { _id: string; make: string; model: string; year: number; }

export default function NewRequestPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preVehicleId = searchParams.get('vehicleId') || '';
  const preDiagnosisId = searchParams.get('diagnosisId') || '';
  const preCategory = searchParams.get('category') || '';

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [form, setForm] = useState({
    vehicleId: preVehicleId,
    serviceCategory: preCategory || 'ENGINE_DIAGNOSTIC',
    description: '',
    address: '',
    isEmergency: false,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [coords, setCoords] = useState<[number, number]>([74.3587, 31.5204]); // Default Lahore

  const token = typeof window !== 'undefined' ? localStorage.getItem('autoassist_token') : '';

  useEffect(() => {
    fetch(`${API}/vehicles`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json())
      .then(d => { setVehicles(d.data || []); if (!preVehicleId && d.data?.length > 0) setForm(f => ({ ...f, vehicleId: d.data[0]._id })); });
  }, [token, preVehicleId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.vehicleId) { setError('Please select a vehicle'); return; }
    setSubmitting(true);
    setError('');
    try {
      const body: any = { ...form, coordinates: coords };
      if (preDiagnosisId) body.diagnosisId = preDiagnosisId;
      const res = await fetch(`${API}/requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to create request');
      router.push('/dashboard/requests');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex items-center gap-3">
        <button onClick={() => router.back()} className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h2 className="text-2xl font-bold text-slate-800">New Service Request</h2>
          <p className="text-sm text-slate-500 mt-0.5">Nearby mechanics will bid on your request</p>
        </div>
      </div>

      {preDiagnosisId && (
        <div className="flex items-start gap-2 bg-sky-50 border border-sky-200 rounded-xl p-4 text-sm text-sky-800">
          <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <div>
            <p className="font-semibold">Linked from Diagnosis</p>
            <p className="text-xs mt-0.5">Your diagnosis session has been linked to this request to help mechanics understand the issue.</p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-5">
        {/* Vehicle */}
        <div>
          <label className="text-sm font-medium text-slate-700 block mb-1.5">Vehicle *</label>
          <select required value={form.vehicleId} onChange={e => setForm(f => ({ ...f, vehicleId: e.target.value }))}
            className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500">
            <option value="">Select a vehicle...</option>
            {vehicles.map(v => (
              <option key={v._id} value={v._id}>{v.year} {v.make} {v.model}</option>
            ))}
          </select>
          {vehicles.length === 0 && (
            <p className="text-xs text-amber-600 mt-1">No vehicles found. <a href="/dashboard/vehicles" className="underline">Add a vehicle first</a></p>
          )}
        </div>

        {/* Category */}
        <div>
          <label className="text-sm font-medium text-slate-700 block mb-1.5">Service Category *</label>
          <select required value={form.serviceCategory} onChange={e => setForm(f => ({ ...f, serviceCategory: e.target.value }))}
            className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500">
            {SERVICE_CATEGORIES.map(c => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
        </div>

        {/* Description */}
        <div>
          <label className="text-sm font-medium text-slate-700 block mb-1.5">Problem Description *</label>
          <textarea required rows={4} value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
            placeholder="Describe the issue in detail. E.g. 'The engine makes a knocking sound when accelerating...'"
            className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 resize-none" />
        </div>

        {/* Address */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-sm font-medium text-slate-700">Your Location / Address</label>
            <button
              type="button"
              onClick={() => {
                navigator.geolocation?.getCurrentPosition((pos) =>
                  setCoords([pos.coords.longitude, pos.coords.latitude])
                );
              }}
              className="text-xs font-semibold text-sky-600 hover:underline flex items-center gap-1"
            >
              <Navigation className="w-3 h-3" /> Use My GPS
            </button>
          </div>
          <input value={form.address} onChange={e => setForm(f => ({ ...f, address: e.target.value }))}
            placeholder="Gulberg III, Lahore, Pakistan"
            className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500" />
          <GoogleMapView
            lat={coords[1]}
            lng={coords[0]}
            queryText={form.address || `${coords[1]},${coords[0]}`}
            heightClass="h-52"
            onSelectLocation={(lat, lng) => setCoords([lng, lat])}
          />
        </div>

        {/* Emergency toggle */}
        <label className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition ${
          form.isEmergency ? 'bg-red-50 border-red-300' : 'border-slate-200 hover:border-slate-300'
        }`}>
          <input type="checkbox" checked={form.isEmergency} onChange={e => setForm(f => ({ ...f, isEmergency: e.target.checked }))}
            className="mt-0.5 accent-red-600" />
          <div>
            <p className={`text-sm font-semibold ${form.isEmergency ? 'text-red-700' : 'text-slate-700'}`}>
              🚨 Emergency Roadside Assistance
            </p>
            <p className="text-xs text-slate-500 mt-0.5">Check this if you need immediate assistance. Mechanics will be prioritised by distance.</p>
          </div>
        </label>

        {error && (
          <div className="flex items-center gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
            <AlertCircle className="w-4 h-4 flex-shrink-0" /> {error}
          </div>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <button type="button" onClick={() => router.back()} className="px-5 py-2.5 text-sm text-slate-600 hover:text-slate-800">
            Cancel
          </button>
          <button type="submit" disabled={submitting}
            className="px-6 py-2.5 bg-sky-600 text-white rounded-lg text-sm font-medium hover:bg-sky-700 disabled:opacity-60 transition">
            {submitting ? 'Submitting…' : 'Submit Request'}
          </button>
        </div>
      </form>
    </div>
  );
}
