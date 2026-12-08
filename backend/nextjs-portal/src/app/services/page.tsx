'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import {
  Wrench,
  ShieldCheck,
  Clock,
  CheckCircle2,
  PhoneCall,
  Calendar,
  Sparkles,
  AlertTriangle,
  ArrowRight,
  Filter,
  Check,
  ChevronDown,
  Info,
  Car,
  Zap,
  HelpCircle
} from 'lucide-react';

interface ServiceItem {
  id: string;
  category: 'maintenance' | 'brakes' | 'engine' | 'electrical' | 'sos';
  name: string;
  badge: string;
  badgeColor: string;
  price: string;
  duration: string;
  description: string;
  includes: string[];
}

export default function ServicesPage() {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedPackage, setSelectedPackage] = useState<string>('scheduled-basic');
  const [bookingSuccess, setBookingSuccess] = useState<boolean>(false);
  const [ticketId, setTicketId] = useState<string>('');

  // Booking Form State
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    makeModel: '',
    plateNumber: '',
    servicePkg: 'Comprehensive 40-pt Scheduled Service ($189)',
    preferredDate: '',
    timeSlot: '09:00 AM - 10:30 AM',
    notes: '',
  });

  const allServices: ServiceItem[] = [
    {
      id: 'scheduled-basic',
      category: 'maintenance',
      name: 'Comprehensive 40-pt Scheduled Service',
      badge: 'Best Value',
      badgeColor: 'bg-sky-100 text-sky-700 border-sky-200',
      price: '$189',
      duration: '60 mins',
      description: 'Ideal for 5,000 - 10,000 km regular service intervals to preserve engine longevity and fuel efficiency.',
      includes: [
        'Premium Full Synthetic Engine Oil (up to 5L)',
        'OEM Oil Filter & Air Filter Replacement',
        '40-Point Electronic Diagnostic Checklist',
        'Brake Fluid, Coolant & Washer Fluid Top-Up',
        'Battery Health & Alternator Voltage Test',
      ],
    },
    {
      id: 'scheduled-major',
      category: 'maintenance',
      name: 'Major Milestone Service (30k / 60k km)',
      badge: 'Recommended',
      badgeColor: 'bg-emerald-100 text-emerald-700 border-emerald-200',
      price: '$349',
      duration: '2.5 hours',
      description: 'Thorough factory-scheduled overhaul with spark plugs, cabin HEPA filters, transmission inspection, and brake flush.',
      includes: [
        'Everything in Comprehensive Scheduled Service',
        'Iridium/Platinum Spark Plugs Replacement',
        'Brake Fluid System Flush & Bleed',
        'Cabin Micro-HEPA Filter Replacement',
        'Throttle Body Cleaning & Idle RPM Reset',
        'Full Chassis & Underbody Suspension Torque Check',
      ],
    },
    {
      id: 'brake-pads',
      category: 'brakes',
      name: 'Ceramic Brake Pads & Rotor Refacing',
      badge: 'Safety Essential',
      badgeColor: 'bg-rose-100 text-rose-700 border-rose-200',
      price: '$239',
      duration: '90 mins',
      description: 'Restore factory stopping power. Ceramic low-dust pads eliminate squeals and reduce rotor wear.',
      includes: [
        'Front or Rear Ceramic Low-Dust Brake Pads',
        'Laser Rotor Thickness & Runout Inspection',
        'Rotor Surface Deglaze or Machining',
        'Caliper Slide Pins Cleaning & High-Temp Grease',
        'Electronic Parking Brake (EPB) Recalibration',
      ],
    },
    {
      id: 'brake-full',
      category: 'brakes',
      name: 'Complete Brake System Overhaul',
      badge: 'Comprehensive',
      badgeColor: 'bg-amber-100 text-amber-700 border-amber-200',
      price: '$480',
      duration: '3 hours',
      description: 'Full 4-wheel brake overhaul including brand new coated rotors, OEM ceramic pads, and DOT 4 synthetic fluid flush.',
      includes: [
        '4x Coated Rust-Resistant Performance Rotors',
        'Front & Rear Premium Ceramic Pads',
        'Complete Hydraulic Line Bleed with DOT 4 Fluid',
        'Master Cylinder & Booster Pressure Testing',
        'Live Deceleration G-Force Road Test',
      ],
    },
    {
      id: 'obd-diagnostics',
      category: 'engine',
      name: 'Deep OBD-II Computer Diagnostics',
      badge: 'High Precision',
      badgeColor: 'bg-indigo-100 text-indigo-700 border-indigo-200',
      price: '$89',
      duration: '45 mins',
      description: 'Pinpoint elusive check engine lights, rough idling, fuel trims, transmission shift anomalies, and sensor faults.',
      includes: [
        'Complete OEM Scanner Module Interrogation',
        'Live Sensor Graphing (O2, MAF, Fuel Trims, Knock)',
        'Misfire Counter & Ignition Coil Telemetry',
        'EVAP Emissions System Smoke Pressure Test',
        'Printed & Digital Repair Action Plan',
      ],
    },
    {
      id: 'engine-tuneup',
      category: 'engine',
      name: 'Fuel System & Carbon Intake Decarb',
      badge: 'Performance',
      badgeColor: 'bg-purple-100 text-purple-700 border-purple-200',
      price: '$210',
      duration: '2 hours',
      description: 'Restore lost horsepower and sluggish throttle response caused by direct-injection carbon build-up.',
      includes: [
        'Intake Valve Chemical Decarbonization',
        'Fuel Injector Ultrasonic Ultrasonic Cleaner',
        'Throttle Plate Chemical Scrub',
        'ECU Fuel Trim Learning Reset',
      ],
    },
    {
      id: 'ac-service',
      category: 'electrical',
      name: 'Climate Control & AC Antibacterial Overhaul',
      badge: 'Comfort',
      badgeColor: 'bg-cyan-100 text-cyan-700 border-cyan-200',
      price: '$139',
      duration: '45 mins',
      description: 'Stay cool with ice-cold air. Refrigerant vacuum, leak detection, and hospital-grade antibacterial fogging.',
      includes: [
        'Full Refrigerant Evacuation & Weigh-In (R134a/R1234yf)',
        'UV Dye Injection for Micro-Leak Detection',
        'Condenser Fin Cleaning & High-Pressure Wash',
        'Evaporator Core Ozone Disinfection',
        'Vent Temp Drop Test (Guaranteed < 6°C at vent)',
      ],
    },
    {
      id: 'battery-electrical',
      category: 'electrical',
      name: 'Battery Diagnostics & AGM Replacement',
      badge: 'Quick In-Bay',
      badgeColor: 'bg-yellow-100 text-yellow-700 border-yellow-200',
      price: '$175',
      duration: '30 mins',
      description: 'Heavy-duty cranking test, alternator ripple check, and premium battery install with memory saver.',
      includes: [
        'Conductance Load Cranking Amp Test',
        'Alternator Diode Ripple & Ground Voltage Drop Test',
        'OBD-II Memory Saver Plug-in (Zero Settings Lost)',
        'New Heavy-Duty AGM/EFB Battery with 3-Yr Warranty',
        'Terminal Anti-Corrosion Sealant Application',
      ],
    },
    {
      id: 'roadside-sos',
      category: 'sos',
      name: 'Emergency Roadside Dispatch & Tow',
      badge: '24/7 Rapid',
      badgeColor: 'bg-rose-100 text-rose-700 border-rose-200',
      price: '$99',
      duration: '15-25 min arrival',
      description: 'Immediate mobile unit dispatch for flat tires, sudden battery drain, fuel starvation, or flatbed recovery.',
      includes: [
        'GPS-Tracked Mobile Response Vehicle',
        'High-Amperage 12V/24V Jumpstart or Fuel Delivery',
        'Spare Tire Mount & High-Pressure Inflator',
        'On-site OBD Error Code Clearing',
        'Flatbed Towing to Workshop Bay (Free up to 15 miles)',
      ],
    },
  ];

  const filteredServices = selectedCategory === 'all'
    ? allServices
    : allServices.filter((s) => s.category === selectedCategory);

  const handleSelectPackage = (pkg: ServiceItem) => {
    setSelectedPackage(pkg.id);
    setFormData((prev) => ({
      ...prev,
      servicePkg: `${pkg.name} (${pkg.price})`,
    }));
    // Scroll smoothly to booking form
    const elem = document.getElementById('booking');
    if (elem) {
      elem.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const generatedTicket = `BK-${Math.floor(100 + Math.random() * 900)}`;
    setTicketId(generatedTicket);
    setBookingSuccess(true);
  };

  const faqs = [
    {
      q: 'How does AutoAssist real-time bay tracking work?',
      a: 'Once your vehicle is checked in at one of our workshop bays, our technicians update the job pipeline live via digital tablets. You can monitor the exact progress (Inspection, Disassembly, Part Fitting, QA Road Test) directly on this portal without having to call.',
    },
    {
      q: 'Are all replacement parts authentic and warranted?',
      a: 'Yes, 100%. We source exclusively OEM and certified tier-1 supplier components (Bosch, Brembo, Mobil 1, Denso). Every part and labor hour is backed by our 12-Month / 15,000 km warranty.',
    },
    {
      q: 'Will I be asked to approve additional repairs before work starts?',
      a: 'Absolutely. We operate on a strict Zero-Surprise policy. If our technicians discover unexpected wear during the 40-point inspection, you receive an itemized digital estimate with photos. Nothing is touched without your explicit approval.',
    },
    {
      q: 'What is included in the 24/7 Roadside SOS?',
      a: 'Our roadside fleet covers jumpstarts, flat tire swaps, emergency fuel top-up, lockout assistance, and flatbed recovery within a 35-mile radius of any AutoAssist workshop hub.',
    },
  ];

  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="flex flex-col min-h-screen">
      <Navbar />

      <main className="flex-1">
        {/* HEADER */}
        <section className="bg-slate-900 text-white py-16 border-b border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-4">
            <span className="text-xs font-bold uppercase tracking-wider text-sky-400 bg-sky-500/10 border border-sky-400/20 px-3.5 py-1.5 rounded-full inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              Transparent Pricing & Certified Craftsmanship
            </span>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight">
              AutoAssist Service Catalog
            </h1>
            <p className="text-base text-slate-300 max-w-2xl mx-auto leading-relaxed">
              Select from factory-scheduled tune-ups, precision brake overhauls, advanced OBD-II diagnostics, and 24/7 emergency roadside recovery.
            </p>
          </div>
        </section>

        {/* CATEGORY FILTER TABS */}
        <section className="sticky top-20 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 py-4 shadow-sm">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider flex items-center gap-1 mr-2 shrink-0">
                <Filter className="w-3.5 h-3.5" /> Filter:
              </span>
              {[
                { id: 'all', label: 'All Services (9)' },
                { id: 'maintenance', label: 'Periodic Maintenance' },
                { id: 'brakes', label: 'Brakes & Suspension' },
                { id: 'engine', label: 'Engine & Diagnostics' },
                { id: 'electrical', label: 'Electrical & AC' },
                { id: 'sos', label: '24/7 Roadside SOS' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setSelectedCategory(tab.id)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                    selectedCategory === tab.id
                      ? 'bg-sky-600 text-white shadow-md shadow-sky-600/25'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* SERVICES GRID */}
        <section className="py-16 bg-slate-50">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {filteredServices.map((service) => (
                <div
                  key={service.id}
                  className={`bg-white rounded-2xl border p-7 flex flex-col justify-between hover:shadow-xl transition-all duration-300 ${
                    selectedPackage === service.id
                      ? 'border-sky-500 ring-2 ring-sky-500/20'
                      : 'border-slate-200 hover:border-sky-300'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${service.badgeColor}`}>
                        {service.badge}
                      </span>
                      <span className="text-xs font-medium text-slate-400 flex items-center gap-1 shrink-0">
                        <Clock className="w-3.5 h-3.5" />
                        {service.duration}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-xl font-bold text-slate-900">{service.name}</h3>
                      <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                        {service.description}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-100">
                      <span className="text-3xl font-black text-slate-900">{service.price}</span>
                      <span className="text-xs text-slate-400 ml-1.5">fixed quote (parts + labor)</span>
                    </div>

                    <div className="space-y-2 pt-2">
                      <p className="text-xs font-semibold text-slate-700 uppercase tracking-wider">What&apos;s Included:</p>
                      <ul className="space-y-2 text-xs text-slate-600">
                        {service.includes.map((inc, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                            <span>{inc}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="pt-6 mt-6 border-t border-slate-100">
                    <button
                      onClick={() => handleSelectPackage(service)}
                      className={`w-full py-3 px-4 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 ${
                        selectedPackage === service.id
                          ? 'bg-sky-600 text-white shadow-md'
                          : 'bg-slate-900 hover:bg-sky-600 text-white'
                      }`}
                    >
                      <span>{selectedPackage === service.id ? 'Selected - Proceed to Book' : 'Select Package & Book'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* INTERACTIVE BOOKING FORM */}
        <section id="booking" className="py-20 bg-white border-t border-slate-200">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center space-y-3 mb-12">
              <span className="text-xs font-bold uppercase tracking-wider text-sky-600 bg-sky-100 px-3 py-1 rounded-full">
                Fast Online Reservation
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
                Book Your Workshop Service Bay
              </h2>
              <p className="text-sm text-slate-500">
                Reserve your slot with zero upfront payment required. Pay only after service inspection and QA completion.
              </p>
            </div>

            {bookingSuccess ? (
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-8 text-center space-y-5 animate-in zoom-in-95 duration-300">
                <div className="w-16 h-16 bg-emerald-500 text-white rounded-full flex items-center justify-center mx-auto shadow-lg shadow-emerald-500/25">
                  <Check className="w-8 h-8" />
                </div>
                <div>
                  <h3 className="text-2xl font-bold text-emerald-900">Appointment Confirmed!</h3>
                  <p className="text-sm text-emerald-700 mt-1">
                    Your workshop ticket has been generated and dispatched to the service coordinator.
                  </p>
                </div>

                <div className="bg-white rounded-xl p-5 border border-emerald-200 max-w-md mx-auto text-left space-y-2.5 text-xs text-slate-700">
                  <div className="flex justify-between border-b pb-2">
                    <span className="text-slate-400">Ticket Reference:</span>
                    <span className="font-mono font-bold text-slate-900 text-sm">{ticketId}</span>
                  </div>
                  <div className="flex justify-between border-b pb-2">
                    <span className="text-slate-400">Customer Name:</span>
                    <span className="font-semibold">{formData.name || 'John Customer'}</span>
                  </div>
                  <div className="flex justify-between border-b pb-2">
                    <span className="text-slate-400">Vehicle:</span>
                    <span className="font-semibold">{formData.makeModel || '2023 Vehicle'} ({formData.plateNumber || 'XYZ-123'})</span>
                  </div>
                  <div className="flex justify-between border-b pb-2">
                    <span className="text-slate-400">Selected Package:</span>
                    <span className="font-semibold text-sky-700">{formData.servicePkg}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Bay Arrival Window:</span>
                    <span className="font-semibold">{formData.preferredDate || 'Tomorrow'} at {formData.timeSlot}</span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row justify-center gap-3 pt-2">
                  <Link
                    href="/dashboard"
                    className="px-6 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs shadow-md transition"
                  >
                    View in Workshop Tracking Portal &rarr;
                  </Link>
                  <button
                    onClick={() => setBookingSuccess(false)}
                    className="px-6 py-3 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold text-xs transition"
                  >
                    Book Another Service
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="bg-slate-50 border border-slate-200 rounded-2xl p-8 sm:p-10 shadow-sm space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">Your Full Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Marcus Vance"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">Phone Number *</label>
                    <input
                      type="tel"
                      required
                      placeholder="+1 (555) 000-0000"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">Vehicle Make & Model *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 2022 Toyota RAV4"
                      value={formData.makeModel}
                      onChange={(e) => setFormData({ ...formData, makeModel: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">License Plate / VIN (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. ABC-4589"
                      value={formData.plateNumber}
                      onChange={(e) => setFormData({ ...formData, plateNumber: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2 space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">Selected Service Package *</label>
                    <select
                      value={formData.servicePkg}
                      onChange={(e) => setFormData({ ...formData, servicePkg: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none"
                    >
                      {allServices.map((s) => (
                        <option key={s.id} value={`${s.name} (${s.price})`}>
                          {s.name} — {s.price} ({s.duration})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">Preferred Date *</label>
                    <input
                      type="date"
                      required
                      value={formData.preferredDate}
                      onChange={(e) => setFormData({ ...formData, preferredDate: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">Preferred Arrival Time Window</label>
                    <select
                      value={formData.timeSlot}
                      onChange={(e) => setFormData({ ...formData, timeSlot: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none"
                    >
                      <option>08:00 AM - 09:30 AM (Early Bird)</option>
                      <option>09:30 AM - 11:00 AM</option>
                      <option>11:00 AM - 12:30 PM</option>
                      <option>01:30 PM - 03:00 PM</option>
                      <option>03:00 PM - 05:00 PM</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2 space-y-1.5">
                    <label className="text-xs font-bold text-slate-700">Vehicle Symptoms or Specific Requests</label>
                    <textarea
                      rows={3}
                      placeholder="e.g. Squeaking noise when turning left, check tire pressure light on dashboard..."
                      value={formData.notes}
                      onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm focus:ring-2 focus:ring-sky-500 focus:outline-none"
                    ></textarea>
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>No prepayment required. Free cancellation anytime.</span>
                  </div>

                  <button
                    type="submit"
                    className="px-8 py-3.5 rounded-xl bg-sky-600 hover:bg-sky-700 active:bg-sky-800 text-white font-bold text-sm shadow-md transition"
                  >
                    Confirm Booking Reservation
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>

        {/* 24/7 ROADSIDE SOS SECTION */}
        <section id="sos" className="py-20 bg-slate-900 text-white border-t border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="bg-gradient-to-r from-rose-950/80 to-slate-900 rounded-3xl p-8 sm:p-12 border border-rose-900/60 shadow-2xl">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-8 space-y-4">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/20 text-rose-300 text-xs font-bold border border-rose-500/30">
                    <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping"></span>
                    24/7 Instant Emergency SOS
                  </div>
                  <h2 className="text-3xl sm:text-4xl font-extrabold text-white">
                    Stranded or Need Immediate Roadside Dispatch?
                  </h2>
                  <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
                    Our rapid-response mobile units operate 24 hours a day, 7 days a week. Equipped with booster packs, mobile tire compressors, emergency fuel canisters, and heavy flatbed recovery haulers.
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 text-xs text-slate-300">
                    <div className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-rose-400" />
                      <span>Dead Battery Jump</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-rose-400" />
                      <span>Spare Tire Mount</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-rose-400" />
                      <span>Lockout Retrieval</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-rose-400" />
                      <span>Flatbed Towing</span>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-4 flex flex-col gap-3">
                  <a
                    href="tel:+18002886774"
                    className="w-full py-4 px-6 bg-rose-600 hover:bg-rose-500 text-white font-black text-center rounded-2xl shadow-xl shadow-rose-600/30 text-base transition flex items-center justify-center gap-2"
                  >
                    <PhoneCall className="w-5 h-5" />
                    <span>Call 1-800-AUTO-SOS</span>
                  </a>
                  <p className="text-[11px] text-center text-slate-400">
                    Average technician arrival time: <strong>18 minutes</strong>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ ACCORDION */}
        <section className="py-20 bg-slate-50 border-t border-slate-200">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center space-y-3 mb-12">
              <span className="text-xs font-bold uppercase tracking-wider text-sky-600 bg-sky-100 px-3 py-1 rounded-full">
                Got Questions?
              </span>
              <h2 className="text-3xl font-extrabold text-slate-900">Frequently Asked Questions</h2>
            </div>

            <div className="space-y-4">
              {faqs.map((faq, idx) => (
                <div
                  key={idx}
                  className="bg-white rounded-2xl border border-slate-200 overflow-hidden transition"
                >
                  <button
                    onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                    className="w-full p-5 text-left font-bold text-slate-900 flex justify-between items-center text-sm hover:text-sky-600 transition"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                        openFaq === idx ? 'rotate-180 text-sky-600' : ''
                      }`}
                    />
                  </button>
                  {openFaq === idx && (
                    <div className="px-5 pb-5 text-xs text-slate-600 leading-relaxed border-t border-slate-100 pt-3">
                      {faq.a}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
