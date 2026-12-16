'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { CarHealthCard } from '@/components/vehicles/CarHealthCard';
import { Plus, Car, Edit2, Trash2, X, CheckCircle, AlertCircle } from 'lucide-react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

const FUEL_TYPES = ['PETROL', 'DIESEL', 'ELECTRIC', 'HYBRID', 'CNG'];
const FUEL_COLORS: Record<string, string> = {
  PETROL: 'bg-orange-100 text-orange-700 border-orange-200',
  DIESEL: 'bg-slate-100 text-slate-700 border-slate-200',
  ELECTRIC: 'bg-green-100 text-green-700 border-green-200',
  HYBRID: 'bg-teal-100 text-teal-700 border-teal-200',
  CNG: 'bg-blue-100 text-blue-700 border-blue-200',
};

interface Vehicle {
  _id: string;
  make: string;
  model: string;
  year: number;
  licensePlate: string;
  vin?: string;
  mileage?: number;
  fuelType: string;
}

const emptyForm = { make: '', model: '', year: new Date().getFullYear(), licensePlate: '', vin: '', mileage: '', fuelType: 'PETROL' };

export default function VehiclesPage() {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ ...emptyForm });
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const token = typeof window !== 'undefined' ? localStorage.getItem('autoassist_token') : '';

  const showToast = (type: 'success' | 'error', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchVehicles = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API}/vehicles`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      setVehicles(data.data || []);
    } catch {
      showToast('error', 'Failed to load vehicles');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { fetchVehicles(); }, [fetchVehicles]);

  const openAdd = () => { setForm({ ...emptyForm }); setEditingId(null); setShowForm(true); };
  const openEdit = (v: Vehicle) => {
    setForm({ make: v.make, model: v.model, year: v.year, licensePlate: v.licensePlate, vin: v.vin || '', mileage: v.mileage?.toString() || '', fuelType: v.fuelType });
    setEditingId(v._id);
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const body: any = { make: form.make, model: form.model, year: Number(form.year), licensePlate: form.licensePlate, fuelType: form.fuelType };
    if (form.vin) body.vin = form.vin;
    if (form.mileage) body.mileage = Number(form.mileage);

    try {
      const url = editingId ? `${API}/vehicles/${editingId}` : `${API}/vehicles`;
      const method = editingId ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed');
      showToast('success', editingId ? 'Vehicle updated!' : 'Vehicle added!');
      setShowForm(false);
      fetchVehicles();
    } catch (err: any) {
      showToast('error', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this vehicle?')) return;
    setDeletingId(id);
    try {
      const res = await fetch(`${API}/vehicles/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to delete');
      showToast('success', 'Vehicle removed');
      fetchVehicles();
    } catch (err: any) {
      showToast('error', err.message);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast */}
      {toast && (
        <div className={`fixed top-5 right-5 z-50 flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg text-sm font-medium ${
          toast.type === 'success' ? 'bg-green-50 text-green-800 border border-green-200' : 'bg-red-50 text-red-800 border border-red-200'
        }`}>
          {toast.type === 'success' ? <CheckCircle className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          {toast.msg}
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">My Garage</h2>
          <p className="text-sm text-slate-500 mt-1">Manage your registered vehicles</p>
        </div>
        <button onClick={openAdd} className="flex items-center gap-2 px-4 py-2 bg-sky-600 text-white rounded-lg text-sm font-medium hover:bg-sky-700 transition">
          <Plus className="w-4 h-4" /> Add Vehicle
        </button>
      </div>

      {/* Add/Edit Form */}
      {showForm && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
          <div className="flex items-center justify-between mb-5">
            <h3 className="font-semibold text-slate-800">{editingId ? 'Edit Vehicle' : 'Add New Vehicle'}</h3>
            <button onClick={() => setShowForm(false)} className="p-1 text-slate-400 hover:text-slate-600">
              <X className="w-5 h-5" />
            </button>
          </div>
          <form onSubmit={handleSubmit} className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium text-slate-600 block mb-1">Make *</label>
              <input required value={form.make} onChange={e => setForm(f => ({ ...f, make: e.target.value }))}
                placeholder="Toyota" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500" />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600 block mb-1">Model *</label>
              <input required value={form.model} onChange={e => setForm(f => ({ ...f, model: e.target.value }))}
                placeholder="Corolla Altis 1.6" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500" />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600 block mb-1">Year *</label>
              <input required type="number" min={1990} max={new Date().getFullYear() + 1} value={form.year}
                onChange={e => setForm(f => ({ ...f, year: Number(e.target.value) }))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500" />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600 block mb-1">License Plate *</label>
              <input required value={form.licensePlate} onChange={e => setForm(f => ({ ...f, licensePlate: e.target.value }))}
                placeholder="LEA-2345" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500" />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600 block mb-1">VIN (optional)</label>
              <input value={form.vin} onChange={e => setForm(f => ({ ...f, vin: e.target.value }))}
                placeholder="17-char VIN" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500" />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600 block mb-1">Mileage (km)</label>
              <input type="number" min={0} value={form.mileage} onChange={e => setForm(f => ({ ...f, mileage: e.target.value }))}
                placeholder="45000" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500" />
            </div>
            <div className="col-span-2">
              <label className="text-xs font-medium text-slate-600 block mb-1">Fuel Type *</label>
              <select required value={form.fuelType} onChange={e => setForm(f => ({ ...f, fuelType: e.target.value }))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500">
                {FUEL_TYPES.map(ft => <option key={ft} value={ft}>{ft}</option>)}
              </select>
            </div>
            <div className="col-span-2 flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800">Cancel</button>
              <button type="submit" disabled={saving} className="px-5 py-2 bg-sky-600 text-white rounded-lg text-sm font-medium hover:bg-sky-700 disabled:opacity-60 transition">
                {saving ? 'Saving…' : editingId ? 'Update Vehicle' : 'Add Vehicle'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Vehicle Cards */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {[1, 2].map(i => <div key={i} className="h-40 bg-slate-100 rounded-xl animate-pulse" />)}
        </div>
      ) : vehicles.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border border-dashed border-slate-300">
          <Car className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 font-medium">No vehicles added yet</p>
          <p className="text-sm text-slate-400 mt-1">Add your first vehicle to get started</p>
          <button onClick={openAdd} className="mt-4 px-5 py-2 bg-sky-600 text-white rounded-lg text-sm font-medium hover:bg-sky-700 transition">
            + Add Vehicle
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {vehicles.map((v) => (
            <div key={v._id} className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex items-start gap-4">
                <div className="bg-sky-50 p-3 rounded-xl">
                  <Car className="w-7 h-7 text-sky-600" />
                </div>
                <div>
                  <h4 className="font-semibold text-slate-800">{v.year} {v.make} {v.model}</h4>
                  <p className="text-sm text-slate-500 mt-0.5">{v.licensePlate}</p>
                  <div className="flex items-center gap-2 mt-2 flex-wrap">
                    <span className={`text-xs px-2 py-0.5 rounded border font-medium ${FUEL_COLORS[v.fuelType] || 'bg-slate-100 text-slate-600'}`}>
                      {v.fuelType}
                    </span>
                    {v.mileage && (
                      <span className="text-xs text-slate-400">{v.mileage.toLocaleString()} km</span>
                    )}
                    {v.vin && (
                      <span className="text-xs text-slate-400 font-mono">VIN: {v.vin.slice(-6)}</span>
                    )}
                  </div>
                  <div className="mt-3">
                    <Link href={`/dashboard/requests/new?vehicleId=${v._id}`}
                      className="text-xs text-sky-600 hover:text-sky-700 font-medium underline-offset-2 hover:underline">
                      + New Service Request
                    </Link>
                  </div>
                </div>
              </div>
              <div className="flex gap-2 ml-2">
                <button onClick={() => openEdit(v)} className="p-2 text-slate-400 hover:text-sky-600 hover:bg-sky-50 rounded-lg transition">
                  <Edit2 className="w-4 h-4" />
                </button>
                <button onClick={() => handleDelete(v._id)} disabled={deletingId === v._id}
                  className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition disabled:opacity-40">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
            <CarHealthCard vehicleId={v._id} onMileage={(mileage) => setVehicles((list) => list.map((x) => (x._id === v._id ? { ...x, mileage } : x)))} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
