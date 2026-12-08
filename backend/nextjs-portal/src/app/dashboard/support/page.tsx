'use client';

import React from 'react';
import Link from 'next/link';
import { HelpCircle, PhoneCall, Mail, Stethoscope, ClipboardList, MessageSquare } from 'lucide-react';

export default function SupportPage() {
  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
          <HelpCircle className="w-6 h-6 text-emerald-600" /> Help &amp; Support
        </h2>
        <p className="text-sm text-slate-500 mt-1">
          Get assistance with bookings, vehicle diagnostics, mechanic bids, or your account.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-2">
          <div className="flex items-center gap-2 text-emerald-700 font-semibold text-sm">
            <PhoneCall className="w-4 h-4" /> Pakistan Helpline
          </div>
          <p className="text-lg font-bold text-slate-800">+92 300 845 9921</p>
          <p className="text-xs text-slate-500">Available Mon–Sun, 8:00 AM – 10:00 PM PKT</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-2">
          <div className="flex items-center gap-2 text-sky-700 font-semibold text-sm">
            <Mail className="w-4 h-4" /> Email Support
          </div>
          <p className="text-lg font-bold text-slate-800">support@autoassist.pk</p>
          <p className="text-xs text-slate-500">Typical response time: under 2 hours</p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
        <h3 className="font-semibold text-slate-800">Quick Self-Service</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Link href="/dashboard/diagnosis" className="p-4 rounded-xl border border-slate-200 hover:border-emerald-300 transition space-y-1">
            <Stethoscope className="w-5 h-5 text-emerald-600" />
            <p className="font-semibold text-sm text-slate-800">Run Car Diagnosis</p>
            <p className="text-xs text-slate-500">Check symptoms &amp; severity</p>
          </Link>
          <Link href="/dashboard/requests" className="p-4 rounded-xl border border-slate-200 hover:border-emerald-300 transition space-y-1">
            <ClipboardList className="w-5 h-5 text-sky-600" />
            <p className="font-semibold text-sm text-slate-800">My Appointments</p>
            <p className="text-xs text-slate-500">Track or cancel requests</p>
          </Link>
          <Link href="/dashboard/chat" className="p-4 rounded-xl border border-slate-200 hover:border-emerald-300 transition space-y-1">
            <MessageSquare className="w-5 h-5 text-amber-600" />
            <p className="font-semibold text-sm text-slate-800">Message Mechanic</p>
            <p className="text-xs text-slate-500">Chat on active jobs</p>
          </Link>
        </div>
      </div>
    </div>
  );
}
