'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { AlertTriangle, Truck, MapPin, PhoneCall, CheckCircle2, Navigation, Wrench } from 'lucide-react';
import { GoogleMapView } from '@/components/GoogleMapView';

const CITY_COORDS: Record<string, [number, number]> = {
  Lahore: [74.3587, 31.5204],
  Karachi: [67.0011, 24.8607],
  Islamabad: [73.0479, 33.6844],
  Rawalpindi: [73.0169, 33.5651],
  'Motorway M-2': [73.8500, 32.1500],
};

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

const TOW_TYPES = [
  { id: 'Flatbed Towing', label: 'Flatbed Towing Truck', icon: '🚛' },
  { id: 'Engine Breakdown', label: 'Engine Breakdown', icon: '🔧' },
  { id: 'Battery Jumpstart', label: 'Dead Battery / Jumpstart', icon: '🔋' },
  { id: 'Tyre Puncture', label: 'Tyre Puncture / Spare', icon: '🛞' },
  { id: 'Overheating', label: 'Radiator Overheating', icon: '🌡️' },
  { id: 'Accident Recovery', label: 'Accident Recovery Tow', icon: '🚨' },
];

export default function EmergencyTowPage() {
  const [user, setUser] = useState<any>(null);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [emergencyRequests, setEmergencyRequests] = useState<any[]>([]);
  const [nearbyMechanics, setNearbyMechanics] = useState<any[]>([]);
  const [vehicleId, setVehicleId] = useState('');
  const [emergencyType, setEmergencyType] = useState('Flatbed Towing');
  const [city, setCity] = useState('Lahore');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [coords, setCoords] = useState<[number, number] | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdMsg, setCreatedMsg] = useState('');

  const token = typeof window !== 'undefined' ? localStorage.getItem('autoassist_token') : '';

  const loadData = useCallback(async () => {
    if (!token) return;
    const headers = { Authorization: `Bearer ${token}` };
    const [vRes, rRes, nRes] = await Promise.all([
      fetch(`${API}/vehicles`, { headers }).then((r) => r.json()).catch(() => ({ data: [] })),
      fetch(`${API}/requests`, { headers }).then((r) => r.json()).catch(() => ({ data: { requests: [] } })),
      fetch(`${API}/requests/nearby`, { headers }).then((r) => r.json()).catch(() => ({ data: { mechanics: [] } })),
    ]);

    const vList = vRes.data || [];
    setVehicles(vList);
    if (vList.length > 0 && !vehicleId) setVehicleId(vList[0]._id || vList[0].id);

    const allReqs = rRes.data?.requests || [];
    setEmergencyRequests(allReqs.filter((r: any) => r.isEmergency));
    setNearbyMechanics(nRes.data?.mechanics || []);
  }, [token, vehicleId]);

  useEffect(() => {
    try {
      setUser(JSON.parse(localStorage.getItem('autoassist_user') || '{}'));
    } catch {}
    loadData();
  }, [loadData]);

  const detectGPS = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords([pos.coords.longitude, pos.coords.latitude]);
      },
      () => alert('Location permission denied. Enter address manually.')
    );
  };

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehicleId) {
      alert('Please add a vehicle in My Garage first.');
      return;
    }
    setSubmitting(true);
    setCreatedMsg('');
    try {
      const res = await fetch(`${API}/requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          vehicleId,
          serviceCategory: 'EMERGENCY_ROADSIDE_ASSISTANCE',
          description: `[EMERGENCY TOW: ${emergencyType}] ${notes || 'Immediate towing / roadside rescue requested.'}`,
          address: `${city}${address ? ` — ${address}` : ''}`,
          coordinates: coords || undefined,
          isEmergency: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setCreatedMsg(`Emergency Tow SOS dispatched! ${data.data?.dispatchedMechanicsCount || 0} nearby responder(s) notified.`);
      setNotes('');
      loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to dispatch SOS');
    } finally {
      setSubmitting(false);
    }
  };

  const isCustomer = !user?.role || user?.role === 'CUSTOMER';

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="bg-gradient-to-r from-rose-700 to-rose-600 text-white rounded-2xl p-6 shadow-sm flex items-center justify-between flex-wrap gap-4">
        <div>
          <div className="flex items-center gap-2 text-rose-100 text-xs font-bold uppercase tracking-wider">
            <AlertTriangle className="w-4 h-4" /> 24/7 Emergency Tow &amp; Roadside SOS
          </div>
          <h2 className="text-2xl font-extrabold mt-1">Emergency Towing &amp; Breakdown Dispatch</h2>
          <p className="text-sm text-rose-100 mt-1">
            If there is any danger to life on Motorway or city roads, immediately call <strong>1122 / 130</strong>.
          </p>
        </div>
        <a href="tel:+923008459921" className="flex items-center gap-2 px-4 py-2.5 bg-white text-rose-700 rounded-xl font-bold text-sm hover:bg-rose-50 transition">
          <PhoneCall className="w-4 h-4" /> 0300-8459921
        </a>
      </div>

      {createdMsg && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" /> {createdMsg}
        </div>
      )}

      {isCustomer && (
        <form onSubmit={handleDispatch} className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-5">
          <h3 className="font-bold text-slate-800 flex items-center gap-2">
            <Truck className="w-5 h-5 text-rose-600" /> Request Emergency Tow / Rescue
          </h3>

          <div>
            <label className="text-xs font-semibold text-slate-600 uppercase block mb-2">Emergency Type</label>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5">
              {TOW_TYPES.map((t) => (
                <button
                  type="button"
                  key={t.id}
                  onClick={() => setEmergencyType(t.id)}
                  className={`p-3 rounded-xl border text-left text-sm transition ${
                    emergencyType === t.id
                      ? 'bg-rose-50 border-rose-400 text-rose-800 font-semibold'
                      : 'border-slate-200 text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <span className="mr-1.5">{t.icon}</span> {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-600 uppercase block mb-1">Select Vehicle *</label>
              <select
                required
                value={vehicleId}
                onChange={(e) => setVehicleId(e.target.value)}
                className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm"
              >
                <option value="">Choose vehicle...</option>
                {vehicles.map((v) => (
                  <option key={v._id || v.id} value={v._id || v.id}>
                    {v.year} {v.make} {v.model} ({v.licensePlate})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 uppercase block mb-1">City</label>
              <select value={city} onChange={(e) => setCity(e.target.value)} className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm">
                <option value="Lahore">Lahore</option>
                <option value="Karachi">Karachi</option>
                <option value="Islamabad">Islamabad</option>
                <option value="Rawalpindi">Rawalpindi</option>
                <option value="Motorway M-2">Motorway M-2</option>
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-600 uppercase">Exact Pickup Location *</label>
              <button type="button" onClick={detectGPS} className="text-xs font-semibold text-sky-600 hover:underline flex items-center gap-1">
                <Navigation className="w-3 h-3" /> {coords ? `GPS Captured (${coords[1].toFixed(3)}, ${coords[0].toFixed(3)})` : 'Use My GPS Location'}
              </button>
            </div>
            <input
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="e.g. Ring Road near Gulberg Interchange / Shahrah-e-Faisal"
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600 uppercase block mb-1">Additional Details</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Car won't move, need flatbed tow truck..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm resize-none"
            />
          </div>

          {/* Google Maps Pickup & Nearby Mechanics */}
          <GoogleMapView
            lat={(coords ? coords[1] : CITY_COORDS[city]?.[1]) || 31.5204}
            lng={(coords ? coords[0] : CITY_COORDS[city]?.[0]) || 74.3587}
            queryText={address ? `${address}, ${city}, Pakistan` : `${city}, Pakistan`}
            markers={nearbyMechanics
              .filter((m) => m.location?.coordinates?.length === 2)
              .map((m) => ({
                lat: m.location.coordinates[1],
                lng: m.location.coordinates[0],
                label: m.name,
                subtitle: m.address || 'Verified Mechanic',
              }))}
            onSelectLocation={(lat, lng) => setCoords([lng, lat])}
          />

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-sm transition disabled:opacity-60"
          >
            {submitting ? 'Dispatching Nearest Tow Truck…' : '🚨 Dispatch Emergency Tow Now'}
          </button>
        </form>
      )}

      {/* Nearby Available Responders */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
        <h3 className="font-semibold text-slate-800 mb-3 flex items-center gap-2">
          <Wrench className="w-4 h-4 text-emerald-600" /> Approved Tow &amp; Roadside Responders ({nearbyMechanics.length})
        </h3>
        {nearbyMechanics.length === 0 ? (
          <p className="text-sm text-slate-400">No mechanics currently listed.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {nearbyMechanics.map((m) => (
              <div key={m._id || m.id} className="border border-slate-100 rounded-xl p-3.5 flex items-center justify-between">
                <div>
                  <p className="font-semibold text-sm text-slate-800">{m.name}</p>
                  <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3 h-3" /> {m.address || 'Verified Partner Workshop'}
                  </p>
                </div>
                <span className="text-xs px-2 py-1 rounded bg-emerald-50 text-emerald-700 font-semibold">Available</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Active Emergency Tow Requests */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
        <h3 className="font-semibold text-slate-800 mb-3">Active Emergency Tow Requests ({emergencyRequests.length})</h3>
        {emergencyRequests.length === 0 ? (
          <p className="text-sm text-slate-400">No active emergency requests.</p>
        ) : (
          <div className="space-y-3">
            {emergencyRequests.map((r) => (
              <div key={r._id} className="border border-rose-100 bg-rose-50/40 rounded-xl p-4 flex items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700">{r.status}</span>
                  <p className="text-sm font-semibold text-slate-800 mt-1">{r.description}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{r.address}</p>
                </div>
                <Link href={`/dashboard/requests/${r._id}`} className="px-3.5 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold hover:bg-rose-600 transition">
                  Open Dispatch
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
