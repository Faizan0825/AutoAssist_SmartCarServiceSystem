import React from 'react';
import Link from 'next/link';
import { 
  Wrench, 
  Phone, 
  Mail, 
  MapPin, 
  ShieldCheck, 
  Clock, 
  Award, 
  CheckCircle2, 
  ArrowRight,
  HeartHandshake
} from 'lucide-react';

export function Footer() {
  return (
    <footer className="bg-slate-900 text-slate-300 border-t border-slate-800">
      {/* Upper Features / Guarantees Strip */}
      <div className="border-b border-slate-800/80 bg-slate-950/60 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            <div className="flex items-center gap-4 p-4 rounded-xl bg-slate-900/60 border border-slate-800">
              <div className="w-12 h-12 rounded-lg bg-sky-500/10 border border-sky-500/20 text-sky-400 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h4 className="font-semibold text-white text-sm">12-Month Warranty</h4>
                <p className="text-xs text-slate-400 mt-0.5">Comprehensive parts & labor warranty on all repairs.</p>
              </div>
            </div>

            <div className="flex items-center gap-4 p-4 rounded-xl bg-slate-900/60 border border-slate-800">
              <div className="w-12 h-12 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                <Award className="w-6 h-6" />
              </div>
              <div>
                <h4 className="font-semibold text-white text-sm">100% Genuine OEM Parts</h4>
                <p className="text-xs text-slate-400 mt-0.5">Direct manufacturer-sourced certified components.</p>
              </div>
            </div>

            <div className="flex items-center gap-4 p-4 rounded-xl bg-slate-900/60 border border-slate-800">
              <div className="w-12 h-12 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
                <Clock className="w-6 h-6" />
              </div>
              <div>
                <h4 className="font-semibold text-white text-sm">Real-Time Bay Tracking</h4>
                <p className="text-xs text-slate-400 mt-0.5">Live status updates & digital diagnostics report.</p>
              </div>
            </div>

            <div className="flex items-center gap-4 p-4 rounded-xl bg-slate-900/60 border border-slate-800">
              <div className="w-12 h-12 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 flex items-center justify-center shrink-0">
                <HeartHandshake className="w-6 h-6" />
              </div>
              <div>
                <h4 className="font-semibold text-white text-sm">No Surprise Fees</h4>
                <p className="text-xs text-slate-400 mt-0.5">Full upfront estimate approval before any wrench turns.</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Footer Links */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10">
          {/* Brand info */}
          <div className="lg:col-span-2 space-y-5">
            <Link href="/" className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-500 flex items-center justify-center text-white shadow-lg shadow-sky-500/25">
                <Wrench className="w-5 h-5" />
              </div>
              <span className="text-lg font-bold tracking-tight text-white">
                AUTO <span className="text-emerald-400">ASSIST</span>{' '}
                <span className="text-xs font-semibold text-slate-300 block">SMART CAR SERVICE SYSTEM</span>
              </span>
            </Link>

            <p className="text-sm text-slate-400 leading-relaxed max-w-sm">
              The next-generation smart car service and workshop management ecosystem. Combining precision mechanics, IoT telemetry, and complete customer transparency.
            </p>

            <div className="space-y-2 text-sm text-slate-300">
              <div className="flex items-center gap-3">
                <MapPin className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Plot 14-B, Gulberg III, MM Alam Road, Lahore · Branches: DHA Karachi &amp; F-10 Islamabad</span>
              </div>
              <div className="flex items-center gap-3">
                <Phone className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>+92 300 845 9921 &bull; 24/7 Pakistan Helpline</span>
              </div>
              <div className="flex items-center gap-3">
                <Mail className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>support@autoassist.pk</span>
              </div>
            </div>
          </div>

          {/* Quick Links */}
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-white tracking-wider uppercase">Navigation</h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link href="/" className="hover:text-white transition flex items-center gap-1.5">
                  <ArrowRight className="w-3.5 h-3.5 text-slate-500" /> Home
                </Link>
              </li>
              <li>
                <Link href="/services" className="hover:text-white transition flex items-center gap-1.5">
                  <ArrowRight className="w-3.5 h-3.5 text-slate-500" /> Car Services
                </Link>
              </li>
              <li>
                <Link href="/about" className="hover:text-white transition flex items-center gap-1.5">
                  <ArrowRight className="w-3.5 h-3.5 text-slate-500" /> About AutoAssist
                </Link>
              </li>
              <li>
                <Link href="/services#booking" className="hover:text-white transition flex items-center gap-1.5">
                  <ArrowRight className="w-3.5 h-3.5 text-slate-500" /> Book an Appointment
                </Link>
              </li>
              <li>
                <Link href="/services#sos" className="text-rose-400 hover:text-rose-300 transition flex items-center gap-1.5 font-medium">
                  <ArrowRight className="w-3.5 h-3.5 text-rose-500" /> Roadside Emergency SOS
                </Link>
              </li>
            </ul>
          </div>

          {/* Core Services */}
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-white tracking-wider uppercase">Service Hub</h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link href="/services" className="hover:text-white transition">
                  Comprehensive 40-pt Tune-up
                </Link>
              </li>
              <li>
                <Link href="/services" className="hover:text-white transition">
                  Full Brake System & Rotors
                </Link>
              </li>
              <li>
                <Link href="/services" className="hover:text-white transition">
                  OBD-II Computer Diagnostics
                </Link>
              </li>
              <li>
                <Link href="/services" className="hover:text-white transition">
                  Battery Testing & Replacement
                </Link>
              </li>
              <li>
                <Link href="/services" className="hover:text-white transition">
                  AC Climate & Antibacterial Clean
                </Link>
              </li>
              <li>
                <Link href="/services" className="hover:text-white transition">
                  Tire Balancing & Alignment
                </Link>
              </li>
            </ul>
          </div>

          {/* Hours & Workshop Portal */}
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-white tracking-wider uppercase">Operating Hours</h3>
            <div className="space-y-2 text-xs text-slate-400">
              <div className="flex justify-between border-b border-slate-800 pb-1.5">
                <span className="text-slate-300">Mon - Fri:</span>
                <span className="font-medium text-white">7:30 AM – 8:00 PM</span>
              </div>
              <div className="flex justify-between border-b border-slate-800 pb-1.5">
                <span className="text-slate-300">Saturday:</span>
                <span className="font-medium text-white">8:00 AM – 6:00 PM</span>
              </div>
              <div className="flex justify-between border-b border-slate-800 pb-1.5">
                <span className="text-slate-300">Sunday:</span>
                <span className="font-medium text-amber-400">Emergency SOS Only</span>
              </div>
            </div>

            <div className="pt-2">
              <Link
                href="/dashboard"
                className="inline-flex items-center justify-center w-full px-4 py-2 bg-slate-800 hover:bg-slate-700 text-sky-400 hover:text-sky-300 text-xs font-semibold rounded-lg border border-slate-700 transition"
              >
                Access Workshop Management Portal &rarr;
              </Link>
            </div>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="mt-12 pt-8 border-t border-slate-800 text-xs text-slate-500 flex flex-col sm:flex-row justify-between items-center gap-4">
          <p>&copy; {new Date().getFullYear()} AutoAssist Smart Car Service System. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <span className="hover:text-slate-400 transition cursor-pointer">Privacy Policy</span>
            <span className="hover:text-slate-400 transition cursor-pointer">Terms of Service</span>
            <span className="hover:text-slate-400 transition cursor-pointer">Warranty Certificate</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
