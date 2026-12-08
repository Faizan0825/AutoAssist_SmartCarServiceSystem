'use client';

import React from 'react';
import Link from 'next/link';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import {
  Wrench,
  ShieldCheck,
  Award,
  Users,
  CheckCircle2,
  Clock,
  MapPin,
  Phone,
  Mail,
  Sparkles,
  Zap,
  Gauge,
  HeartHandshake,
  Building,
  Target,
  ArrowRight
} from 'lucide-react';

export default function AboutPage() {
  const leadership = [
    {
      name: 'Robert Vance, ASE Master',
      role: 'Chief Technical Director',
      experience: '22+ years in automotive engineering',
      bio: 'Former lead technical trainer for German OEM imports. Passionate about bringing aerospace precision to daily vehicle maintenance.',
      specialty: 'Engine Powertrains & Hybrid Systems',
    },
    {
      name: 'Dr. Sarah Lin',
      role: 'Head of Telemetry & Smart Diagnostics',
      experience: '14+ years in IoT & Telematics',
      bio: 'Pioneered real-time OBD-II sensor streams and predictive fault detection algorithms integrated into AutoAssist workshop bays.',
      specialty: 'CAN-Bus Telemetry & AI Diagnostics',
    },
    {
      name: 'Marcus Ramirez',
      role: 'Director of Workshop Operations',
      experience: '16+ years in service facility management',
      bio: 'Oversees bay scheduling, technician certification, and strict adherence to our 100% on-time turnaround commitment.',
      specialty: 'Bay Workflow & QA Inspection',
    },
    {
      name: 'Elena Gallagher',
      role: 'Head of Customer Experience',
      experience: '12+ years in hospitality & client advocacy',
      bio: 'Advocates for radical customer transparency, clear digital estimate approvals, and hassle-free vehicle drop-offs.',
      specialty: 'Customer Relations & Warranty Ops',
    },
  ];

  const pillars = [
    {
      icon: ShieldCheck,
      title: 'Radical Transparency',
      desc: 'No more mystery charges or surprise add-ons. Every part, labor rate, and diagnostic code is shared digitally with high-resolution inspection photos before any work begins.',
      color: 'text-sky-500 bg-sky-50 border-sky-200',
    },
    {
      icon: Award,
      title: 'ASE-Certified Master Craftsmanship',
      desc: 'Our bays are operated by certified master mechanics with specialized certifications across Japanese, European, American, and electric vehicle architectures.',
      color: 'text-emerald-500 bg-emerald-50 border-emerald-200',
    },
    {
      icon: Zap,
      title: 'Smart IoT & Live Bay Tracking',
      desc: 'We replace grease-stained paper clipboards with digital telemetry. Car owners can watch their vehicle progress through inspection, repair, and road test in real-time.',
      color: 'text-amber-500 bg-amber-50 border-amber-200',
    },
    {
      icon: HeartHandshake,
      title: '12-Month / 15,000 km Warranty',
      desc: 'We stand behind every wrench turned. If any serviced part or labor fails within 12 months, we rectify it immediately at zero cost with complimentary towing.',
      color: 'text-rose-500 bg-rose-50 border-rose-200',
    },
  ];

  const facilities = [
    {
      name: 'High-Tonnage Hydraulic Service Bays',
      detail: '8 modern computerized rotary lifts handling everything from compact sedans to heavy-duty pickups and EV battery chassis.',
    },
    {
      name: '3D Laser Precision Wheel Alignment',
      detail: 'Sub-millimeter optical camera alignment system ensuring optimal tire longevity, precise tracking, and maximum fuel economy.',
    },
    {
      name: 'OEM Factory Diagnostic Suites',
      detail: 'Advanced scanning workstations with direct manufacturer cloud diagnostic link for coding, ECU flashing, and ADAS recalibration.',
    },
    {
      name: 'Cleanroom EV & Battery Diagnostic Lab',
      detail: 'Dedicated high-voltage safety zone with insulated toolkits, thermal imaging, and cell-balancing telemetry for hybrid and battery EVs.',
    },
  ];

  return (
    <div className="flex flex-col min-h-screen">
      <Navbar />

      <main className="flex-1">
        {/* HERO SECTION */}
        <section className="bg-slate-900 text-white py-20 border-b border-slate-800 relative overflow-hidden">
          <div className="absolute top-0 right-1/4 w-96 h-96 bg-sky-500/10 blur-[130px] rounded-full pointer-events-none"></div>

          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-5 relative z-10">
            <span className="text-xs font-bold uppercase tracking-wider text-sky-400 bg-sky-500/10 border border-sky-400/20 px-3.5 py-1.5 rounded-full inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              The AutoAssist Story
            </span>
            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight">
              Redefining Car Maintenance Through{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-400 to-cyan-200">
                Integrity & Intelligence
              </span>
            </h1>
            <p className="text-base sm:text-lg text-slate-300 max-w-3xl mx-auto leading-relaxed">
              We founded AutoAssist with one clear conviction: getting your vehicle serviced should never feel like an interrogation, a mystery bill, or an endless waiting game.
            </p>
          </div>
        </section>

        {/* MISSION & ORIGIN STORY */}
        <section className="py-20 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <div className="lg:col-span-6 space-y-6">
                <span className="text-xs font-bold uppercase tracking-wider text-sky-600 bg-sky-50 px-3 py-1 rounded-full">
                  Our Mission
                </span>
                <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 leading-tight">
                  Born Out of Frustration With Outdated, Opaque Auto Shops
                </h2>
                <div className="space-y-4 text-sm text-slate-600 leading-relaxed">
                  <p>
                    For decades, taking your car to a mechanic felt like stepping into a black box. You dropped your keys, waited for hours with zero visibility, and were handed an eye-watering bill with line items you could neither verify nor understand.
                  </p>
                  <p>
                    In 2024, our team of automotive master mechanics and software engineers united to build <strong>AutoAssist</strong> — a smart, connected workshop ecosystem where every service bay is digitally mapped and every diagnostic sensor is connected to customer dashboards in real-time.
                  </p>
                  <p>
                    Today, AutoAssist serves thousands of drivers across the region with guaranteed upfront pricing, live stage tracking, and certified technician craftsmanship.
                  </p>
                </div>

                <div className="pt-2 flex flex-wrap gap-4">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    <span>Zero Markup on Diagnostic Findings</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    <span>Digital Multi-Point Inspection on Every Car</span>
                  </div>
                </div>
              </div>

              {/* By The Numbers Cards */}
              <div className="lg:col-span-6">
                <div className="grid grid-cols-2 gap-6">
                  <div className="bg-slate-50 border border-slate-200 p-6 rounded-2xl space-y-2">
                    <p className="text-4xl font-extrabold text-sky-600">25K+</p>
                    <h3 className="font-bold text-slate-900 text-sm">Vehicles Restored</h3>
                    <p className="text-xs text-slate-500">From routine oil service to complete transmission rebuilds.</p>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 p-6 rounded-2xl space-y-2">
                    <p className="text-4xl font-extrabold text-emerald-600">99.4%</p>
                    <h3 className="font-bold text-slate-900 text-sm">Customer Satisfaction</h3>
                    <p className="text-xs text-slate-500">Verified reviews across Google, Yelp, and our digital portal.</p>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 p-6 rounded-2xl space-y-2">
                    <p className="text-4xl font-extrabold text-indigo-600">45+</p>
                    <h3 className="font-bold text-slate-900 text-sm">Master Mechanics</h3>
                    <p className="text-xs text-slate-500">ASE, I-CAR, and factory certified technicians on staff.</p>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 p-6 rounded-2xl space-y-2">
                    <p className="text-4xl font-extrabold text-rose-600">18 min</p>
                    <h3 className="font-bold text-slate-900 text-sm">Roadside Response</h3>
                    <p className="text-xs text-slate-500">Average mobile SOS dispatch arrival time.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4 CORE PILLARS */}
        <section className="py-20 bg-slate-50 border-t border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto space-y-3 mb-16">
              <span className="text-xs font-bold uppercase tracking-wider text-sky-600 bg-sky-100 px-3 py-1 rounded-full">
                What Sets Us Apart
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
                The Four Pillars of AutoAssist
              </h2>
              <p className="text-sm text-slate-600">
                Our uncompromising operating standards guarantee that you and your vehicle always receive world-class care.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
              {pillars.map((pil, idx) => {
                const Icon = pil.icon;
                return (
                  <div key={idx} className="bg-white rounded-2xl p-7 border border-slate-200 shadow-sm flex flex-col justify-between">
                    <div className="space-y-4">
                      <div className={`w-12 h-12 rounded-xl flex items-center justify-center border ${pil.color}`}>
                        <Icon className="w-6 h-6" />
                      </div>
                      <h3 className="text-lg font-bold text-slate-900">{pil.title}</h3>
                      <p className="text-xs text-slate-600 leading-relaxed">{pil.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* WORKSHOP FACILITIES */}
        <section className="py-20 bg-white border-t border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl mb-12">
              <span className="text-xs font-bold uppercase tracking-wider text-sky-600 bg-sky-100 px-3 py-1 rounded-full">
                Precision Technology
              </span>
              <h2 className="text-3xl font-extrabold text-slate-900 mt-3">
                State-of-the-Art Workshop Bays & Equipment
              </h2>
              <p className="text-sm text-slate-500 mt-2">
                We invest heavily in the latest computer diagnostics, laser alignment tools, and safe EV handling equipment.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {facilities.map((fac, idx) => (
                <div key={idx} className="p-6 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full bg-sky-500"></div>
                    <h3 className="text-base font-bold text-slate-900">{fac.name}</h3>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed pl-4.5">{fac.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* LEADERSHIP TEAM */}
        <section className="py-20 bg-slate-50 border-t border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto space-y-3 mb-16">
              <span className="text-xs font-bold uppercase tracking-wider text-sky-600 bg-sky-100 px-3 py-1 rounded-full">
                Master Technicians & Engineers
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
                Meet the Minds Behind AutoAssist
              </h2>
              <p className="text-sm text-slate-600">
                Passionate professionals dedicated to bringing unmatched precision to modern automotive repair.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
              {leadership.map((member, idx) => (
                <div key={idx} className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between shadow-sm">
                  <div className="space-y-3">
                    <div className="w-16 h-16 rounded-2xl bg-slate-900 text-sky-400 font-extrabold text-xl flex items-center justify-center shadow-md">
                      {member.name.split(' ').map(n => n[0]).slice(0, 2).join('')}
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">{member.name}</h3>
                      <p className="text-xs font-semibold text-sky-600 mt-0.5">{member.role}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">{member.experience}</p>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed pt-1">
                      {member.bio}
                    </p>
                  </div>

                  <div className="pt-4 mt-4 border-t border-slate-100">
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Specialty:</span>
                    <span className="text-xs font-semibold text-slate-800">{member.specialty}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* WORKSHOP HUB LOCATIONS & CONTACT */}
        <section className="py-20 bg-white border-t border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-6 space-y-5">
                <span className="text-xs font-bold uppercase tracking-wider text-sky-600 bg-sky-100 px-3 py-1 rounded-full">
                  Visit Our Central Hub
                </span>
                <h2 className="text-3xl font-extrabold text-slate-900">
                  Main Workshop Facility & Headquarters
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Equipped with 8 high-speed diagnostic bays, comfortable customer work lounges with complimentary high-speed Wi-Fi, fresh artisanal coffee, and dedicated loaner vehicles.
                </p>

                <div className="space-y-3 pt-2 text-sm text-slate-700">
                  <div className="flex items-start gap-3">
                    <MapPin className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold text-slate-900">AutoAssist Central Innovation Hub</p>
                      <p className="text-xs text-slate-500">452 Innovation Blvd, Tech Corridor, Bay 1-8</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Phone className="w-5 h-5 text-sky-600 shrink-0" />
                    <span>+1 (800) 288-6774 &bull; Service Desk & Emergency SOS</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Mail className="w-5 h-5 text-sky-600 shrink-0" />
                    <span>contact@autoassist-system.com</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Clock className="w-5 h-5 text-sky-600 shrink-0" />
                    <span>Mon - Fri: 7:30 AM - 8:00 PM &bull; Sat: 8:00 AM - 6:00 PM</span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6 bg-slate-900 text-white p-8 rounded-3xl shadow-xl space-y-6">
                <h3 className="text-xl font-bold text-white">Experience the AutoAssist Difference</h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Join over 25,000 satisfied car owners who have said goodbye to traditional auto shop stress. Schedule your appointment online or explore our workshop management dashboard.
                </p>

                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  <Link
                    href="/services#booking"
                    className="px-6 py-3.5 bg-sky-500 hover:bg-sky-400 text-white font-bold rounded-xl text-xs text-center shadow-md transition"
                  >
                    Book a Service Appointment &rarr;
                  </Link>
                  <Link
                    href="/dashboard"
                    className="px-6 py-3.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white font-semibold rounded-xl text-xs text-center border border-slate-700 transition"
                  >
                    Open Workshop Portal
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
