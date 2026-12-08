'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  ShieldCheck,
  Users,
  ClipboardList,
  DollarSign,
  CheckCircle,
  XCircle,
  Plus,
  Stethoscope,
  Search,
  Wrench,
  Calendar,
  ShoppingBag,
  Trash2,
  BarChart3,
} from 'lucide-react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

type AdminTab = 'overview' | 'users' | 'bookings' | 'services' | 'marketplace';

export default function AdminPage() {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [analytics, setAnalytics] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [parts, setParts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Search & filter for Users/Mechanics
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'CUSTOMER' | 'MECHANIC' | 'ADMIN'>('ALL');

  // New rule form
  const [showRuleForm, setShowRuleForm] = useState(false);
  const [ruleForm, setRuleForm] = useState({
    symptomTags: '',
    question: '',
    possibleCauses: '',
    severity: 'MEDIUM',
    recommendedAction: '',
    serviceCategory: 'ENGINE_DIAGNOSTIC',
  });

  const token = typeof window !== 'undefined' ? localStorage.getItem('autoassist_token') : '';

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [aRes, uRes, bRes, reqRes, rRes, pRes] = await Promise.all([
        fetch(`${API}/admin/analytics`, { headers }),
        fetch(`${API}/admin/users`, { headers }),
        fetch(`${API}/services`, { headers }),
        fetch(`${API}/requests`, { headers }),
        fetch(`${API}/diagnosis?limit=50`, { headers }),
        fetch(`${API}/parts?limit=50`),
      ]);
      const aData = await aRes.json();
      const uData = await uRes.json();
      const bData = await bRes.json();
      const reqData = await reqRes.json();
      const rData = await rRes.json();
      const pData = await pRes.json();
      if (!aRes.ok) throw new Error(aData.message || 'Admin access required');
      setAnalytics(aData.data);
      setUsers(uData.data || []);
      setBookings(bData.data || []);
      setRequests(reqData.data?.requests || []);
      setRules(rData.data?.rules || []);
      setParts(pData.data?.parts || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load admin data');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const toggleApproval = async (id: string, current: boolean) => {
    await fetch(`${API}/admin/users/${id}/approve`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ isApproved: !current }),
    });
    fetchData();
  };

  const updateBookingStatus = async (id: string, status: string) => {
    await fetch(`${API}/services/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status }),
    });
    fetchData();
  };

  const updateRequestStatus = async (id: string, status: string) => {
    await fetch(`${API}/requests/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status }),
    });
    fetchData();
  };

  const deletePart = async (id: string) => {
    if (!confirm('Remove this spare part listing?')) return;
    await fetch(`${API}/parts/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    fetchData();
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch(`${API}/diagnosis/rules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        symptomTags: ruleForm.symptomTags.split(',').map((s) => s.trim()).filter(Boolean),
        question: ruleForm.question,
        possibleCauses: ruleForm.possibleCauses.split(',').map((s) => s.trim()).filter(Boolean),
        severity: ruleForm.severity,
        recommendedAction: ruleForm.recommendedAction,
        serviceCategory: ruleForm.serviceCategory,
        isActive: true,
      }),
    });
    setShowRuleForm(false);
    setRuleForm({ symptomTags: '', question: '', possibleCauses: '', severity: 'MEDIUM', recommendedAction: '', serviceCategory: 'ENGINE_DIAGNOSTIC' });
    fetchData();
  };

  const toggleRuleActive = async (id: string, isActive: boolean) => {
    await fetch(`${API}/diagnosis/rules/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ isActive: !isActive }),
    });
    fetchData();
  };

  if (loading) return <div className="h-48 bg-slate-100 rounded-xl animate-pulse" />;

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-red-700 text-sm">
        {error}. Only authorized Admin accounts can access this panel.
      </div>
    );
  }

  const filteredUsers = users.filter((u) => {
    const matchesRole = roleFilter === 'ALL' || u.role === roleFilter;
    const matchesQuery =
      !searchQuery ||
      u.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email?.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesRole && matchesQuery;
  });

  const tabs: { id: AdminTab; label: string }[] = [
    { id: 'overview', label: 'Overview & Analytics' },
    { id: 'users', label: `Users & Mechanics (${users.length})` },
    { id: 'bookings', label: `Bookings & Requests (${bookings.length + requests.length})` },
    { id: 'services', label: `Workshops & Rules (${rules.length})` },
    { id: 'marketplace', label: `Spare Parts (${parts.length})` },
  ];

  return (
    <div className="space-y-6">
      <div>
        <span className="text-xs font-bold uppercase tracking-wider text-purple-600">System Administration</span>
        <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2 mt-0.5">
          <ShieldCheck className="w-6 h-6 text-purple-600" /> Admin Control Center
        </h2>
        <p className="text-sm text-slate-500 mt-1">
          Complete management for Users, Mechanics, Workshops, Bookings, Service Rules, Spare Parts, and Analytics.
        </p>
      </div>

      {/* Admin Phase Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition ${
              tab === t.id
                ? 'bg-purple-600 text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW & ANALYTICS */}
      {tab === 'overview' && analytics && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500 flex items-center gap-1"><Users className="w-3.5 h-3.5 text-purple-600" /> Total Users</p>
              <p className="text-2xl font-bold text-slate-800 mt-1">{analytics.totalUsers}</p>
              <p className="text-xs text-slate-400 mt-0.5">{analytics.totalMechanics} mechanics ({analytics.pendingMechanics} pending)</p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500 flex items-center gap-1"><Wrench className="w-3.5 h-3.5 text-sky-600" /> Workshop Bays</p>
              <p className="text-2xl font-bold text-slate-800 mt-1">4 Active Bays</p>
              <p className="text-xs text-slate-400 mt-0.5">{analytics.totalParts} spare parts listed</p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500 flex items-center gap-1"><ClipboardList className="w-3.5 h-3.5 text-amber-600" /> Total Jobs</p>
              <p className="text-2xl font-bold text-slate-800 mt-1">{analytics.totalRequests + analytics.totalBookings}</p>
              <p className="text-xs text-slate-400 mt-0.5">{analytics.openRequests} open requests</p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-xs text-slate-500 flex items-center gap-1"><DollarSign className="w-3.5 h-3.5 text-emerald-600" /> Revenue</p>
              <p className="text-2xl font-bold text-slate-800 mt-1">Rs. {Number(analytics.totalRevenue || 0).toLocaleString()}</p>
              <p className="text-xs text-slate-400 mt-0.5">{analytics.totalBookings} bay bookings</p>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-6">
            <h3 className="font-semibold text-slate-800 flex items-center gap-2 mb-4">
              <BarChart3 className="w-4 h-4 text-purple-600" /> Platform Health Summary
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <p className="text-xs text-slate-500">Customer Accounts</p>
                <p className="text-xl font-bold text-slate-800 mt-1">{users.filter((u) => u.role === 'CUSTOMER').length}</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <p className="text-xs text-slate-500">Approved Mechanics</p>
                <p className="text-xl font-bold text-emerald-700 mt-1">{users.filter((u) => u.role === 'MECHANIC' && u.isApproved).length}</p>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <p className="text-xs text-slate-500">Active Diagnosis Rules</p>
                <p className="text-xl font-bold text-sky-700 mt-1">{rules.filter((r) => r.isActive).length}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: USERS & MECHANICS */}
      {tab === 'users' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="font-semibold text-slate-800">User &amp; Mechanic Management ({filteredUsers.length})</h3>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name or email..."
                  className="pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as any)}
                className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-700"
              >
                <option value="ALL">All Roles</option>
                <option value="CUSTOMER">Customers</option>
                <option value="MECHANIC">Mechanics</option>
                <option value="ADMIN">Admins</option>
              </select>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                  <th className="px-6 py-3">Name</th>
                  <th className="px-6 py-3">Email</th>
                  <th className="px-6 py-3">Phone</th>
                  <th className="px-6 py-3">Role</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.map((u) => (
                  <tr key={u._id || u.id} className="hover:bg-slate-50">
                    <td className="px-6 py-3 font-medium text-slate-800">{u.name}</td>
                    <td className="px-6 py-3 text-slate-500">{u.email}</td>
                    <td className="px-6 py-3 text-slate-500">{u.phone || '—'}</td>
                    <td className="px-6 py-3">
                      <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">{u.role}</span>
                    </td>
                    <td className="px-6 py-3">
                      {u.isApproved ? (
                        <span className="inline-flex items-center gap-1 text-xs text-emerald-700"><CheckCircle className="w-3.5 h-3.5" /> Approved</span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-amber-700"><XCircle className="w-3.5 h-3.5" /> Pending</span>
                      )}
                    </td>
                    <td className="px-6 py-3">
                      {u.role === 'MECHANIC' && (
                        <button
                          onClick={() => toggleApproval(u._id || u.id, u.isApproved)}
                          className={`px-3 py-1 rounded text-xs font-medium transition ${
                            u.isApproved ? 'bg-red-50 text-red-700 hover:bg-red-100' : 'bg-emerald-600 text-white hover:bg-emerald-700'
                          }`}
                        >
                          {u.isApproved ? 'Revoke' : 'Approve'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: BOOKINGS & REQUESTS */}
      {tab === 'bookings' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-sky-600" />
              <h3 className="font-semibold text-slate-800">Workshop Bay Bookings ({bookings.length})</h3>
            </div>
            {bookings.length === 0 ? (
              <div className="p-6 text-sm text-slate-400 text-center">No workshop bookings recorded yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                      <th className="px-6 py-3">Customer</th>
                      <th className="px-6 py-3">Service Type</th>
                      <th className="px-6 py-3">Bay</th>
                      <th className="px-6 py-3">Status</th>
                      <th className="px-6 py-3">Update</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bookings.map((b) => (
                      <tr key={b._id || b.id} className="hover:bg-slate-50">
                        <td className="px-6 py-3 font-medium text-slate-800">{b.userId?.name || 'Customer'}</td>
                        <td className="px-6 py-3 text-slate-600">{b.serviceType?.replace(/_/g, ' ')}</td>
                        <td className="px-6 py-3 text-slate-500">Bay {b.bayNumber || 1}</td>
                        <td className="px-6 py-3">
                          <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium">{b.status}</span>
                        </td>
                        <td className="px-6 py-3">
                          <select
                            value={b.status}
                            onChange={(e) => updateBookingStatus(b._id || b.id, e.target.value)}
                            className="text-xs border border-slate-200 rounded px-2 py-1"
                          >
                            {['PENDING', 'CONFIRMED', 'IN_PROGRESS', 'AWAITING_PARTS', 'COMPLETED', 'CANCELLED'].map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h3 className="font-semibold text-slate-800">All Service Requests ({requests.length})</h3>
            </div>
            {requests.length === 0 ? (
              <div className="p-6 text-sm text-slate-400 text-center">No service requests yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase">
                      <th className="px-6 py-3">Customer</th>
                      <th className="px-6 py-3">Category</th>
                      <th className="px-6 py-3">Status</th>
                      <th className="px-6 py-3">Admin Override</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {requests.map((r) => (
                      <tr key={r._id} className="hover:bg-slate-50">
                        <td className="px-6 py-3 font-medium text-slate-800">{r.customerId?.name || 'Customer'}</td>
                        <td className="px-6 py-3 text-slate-600">{r.serviceCategory?.replace(/_/g, ' ')}</td>
                        <td className="px-6 py-3">
                          <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium">{r.status}</span>
                        </td>
                        <td className="px-6 py-3">
                          <select
                            value={r.status}
                            onChange={(e) => updateRequestStatus(r._id, e.target.value)}
                            className="text-xs border border-slate-200 rounded px-2 py-1"
                          >
                            {['OPEN', 'BIDDING', 'ASSIGNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'].map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: WORKSHOPS & SERVICE RULES */}
      {tab === 'services' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-6">
            <h3 className="font-semibold text-slate-800 mb-3">Workshop Bays (4-Bay Capacity)</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[1, 2, 3, 4].map((bay) => (
                <div key={bay} className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="font-bold text-slate-800 text-sm">Workshop Bay #{bay}</p>
                  <p className="text-xs text-emerald-700 mt-1">Operational · Conflict Detection Active</p>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-semibold text-slate-800 flex items-center gap-2">
                <Stethoscope className="w-4 h-4 text-sky-600" /> Diagnosis &amp; Service Rules ({rules.length})
              </h3>
              <button
                onClick={() => setShowRuleForm(!showRuleForm)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-600 text-white rounded-lg text-xs font-medium hover:bg-purple-700"
              >
                <Plus className="w-3.5 h-3.5" /> Add Rule
              </button>
            </div>

            {showRuleForm && (
              <form onSubmit={handleCreateRule} className="p-6 bg-slate-50 border-b border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-4">
                <input required placeholder="Symptom tags (comma-separated, e.g. squeaking, noise)" value={ruleForm.symptomTags}
                  onChange={(e) => setRuleForm((f) => ({ ...f, symptomTags: e.target.value }))}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white" />
                <select value={ruleForm.severity} onChange={(e) => setRuleForm((f) => ({ ...f, severity: e.target.value }))}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white">
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>
                <input required placeholder="Diagnostic question" value={ruleForm.question}
                  onChange={(e) => setRuleForm((f) => ({ ...f, question: e.target.value }))}
                  className="md:col-span-2 px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white" />
                <input required placeholder="Possible causes (comma-separated)" value={ruleForm.possibleCauses}
                  onChange={(e) => setRuleForm((f) => ({ ...f, possibleCauses: e.target.value }))}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white" />
                <input required placeholder="Service category (e.g. BRAKE_SERVICE)" value={ruleForm.serviceCategory}
                  onChange={(e) => setRuleForm((f) => ({ ...f, serviceCategory: e.target.value }))}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white" />
                <input required placeholder="Recommended next action" value={ruleForm.recommendedAction}
                  onChange={(e) => setRuleForm((f) => ({ ...f, recommendedAction: e.target.value }))}
                  className="md:col-span-2 px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white" />
                <div className="md:col-span-2 flex justify-end gap-2">
                  <button type="button" onClick={() => setShowRuleForm(false)} className="px-4 py-1.5 text-xs text-slate-600">Cancel</button>
                  <button type="submit" className="px-4 py-1.5 bg-purple-600 text-white rounded-lg text-xs font-medium">Save Rule</button>
                </div>
              </form>
            )}

            <div className="divide-y divide-slate-100">
              {rules.map((r) => (
                <div key={r._id || r.id} className="px-6 py-4 flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">{r.severity}</span>
                      <span className="text-xs font-mono text-slate-500">{r.serviceCategory}</span>
                    </div>
                    <p className="text-sm font-medium text-slate-800 mt-1">{r.question}</p>
                    <p className="text-xs text-slate-500 mt-0.5">Tags: {r.symptomTags?.join(', ')}</p>
                  </div>
                  <button
                    onClick={() => toggleRuleActive(r._id || r.id, r.isActive)}
                    className={`px-3 py-1 rounded text-xs font-medium ${
                      r.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {r.isActive ? 'Active' : 'Disabled'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: SPARE PARTS MODERATION */}
      {tab === 'marketplace' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-amber-600" />
            <h3 className="font-semibold text-slate-800">Spare Parts Moderation ({parts.length})</h3>
          </div>
          {parts.length === 0 ? (
            <div className="p-6 text-sm text-slate-400 text-center">No spare parts listed.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {parts.map((p) => (
                <div key={p._id} className="px-6 py-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-semibold text-slate-800 text-sm">{p.title}</p>
                    <p className="text-xs text-slate-500">{p.category} · {p.condition} · Rs. {Number(p.price).toLocaleString()}</p>
                  </div>
                  <button
                    onClick={() => deletePart(p._id)}
                    className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                    title="Remove listing"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
