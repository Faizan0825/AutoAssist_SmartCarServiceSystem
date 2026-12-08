'use client';

import React, { useEffect, useState } from 'react';
import { User, Shield, Mail, CheckCircle } from 'lucide-react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

export default function SettingsPage() {
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('autoassist_token');
    if (!token) {
      setLoading(false);
      return;
    }
    fetch(`${API}/auth/profile`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json())
      .then(d => {
        setProfile(d.data || null);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-800">Account Settings</h2>
        <p className="text-sm text-slate-500 mt-1">View your AutoAssist account details and role</p>
      </div>

      {loading ? (
        <div className="h-40 bg-slate-100 rounded-xl animate-pulse" />
      ) : !profile ? (
        <div className="bg-white rounded-xl border border-slate-200 p-6 text-sm text-slate-500">
          Please sign in to view your profile settings.
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-4">
            <div className="bg-sky-50 w-12 h-12 rounded-full flex items-center justify-center text-sky-600">
              <User className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-semibold text-lg text-slate-800">{profile.name}</h3>
              <p className="text-sm text-slate-500 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5" /> {profile.email}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-100 text-sm">
            <div>
              <p className="text-xs text-slate-400 uppercase tracking-wide">Role</p>
              <p className="font-medium text-slate-800 flex items-center gap-1.5 mt-1">
                <Shield className="w-4 h-4 text-sky-600" /> {profile.role}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400 uppercase tracking-wide">Account Status</p>
              <p className="font-medium text-green-700 flex items-center gap-1.5 mt-1">
                <CheckCircle className="w-4 h-4" /> Active
              </p>
            </div>
            {profile.phone && (
              <div>
                <p className="text-xs text-slate-400 uppercase tracking-wide">Phone</p>
                <p className="font-medium text-slate-800 mt-1">{profile.phone}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
