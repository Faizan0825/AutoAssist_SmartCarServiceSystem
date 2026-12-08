'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { GoogleMapView } from '@/components/GoogleMapView';
import { chatHref } from '@/lib/bidding';
import {
  Wrench,
  ShieldCheck,
  Car,
  CheckCircle2,
  ArrowRight,
  Zap,
  Star,
  Stethoscope,
  MapPin,
  Users,
  Award,
  Clock,
  HelpCircle,
  PhoneCall,
  MessageSquare,
  Navigation,
  RefreshCw,
  Send,
} from 'lucide-react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

const SERVICE_CATEGORIES = [
  { value: 'BRAKE_SERVICE', label: 'Brake Service' },
  { value: 'ENGINE_DIAGNOSTIC', label: 'Engine Diagnostic' },
  { value: 'ROUTINE_MAINTENANCE', label: 'Oil Change & Tuning' },
  { value: 'AC_SERVICE', label: 'AC Service' },
  { value: 'BATTERY_REPLACEMENT', label: 'Battery Replacement' },
  { value: 'WHEEL_ALIGNMENT', label: 'Wheel Alignment' },
];

export default function HomePage() {
  const [token, setToken] = useState<string>('');
  const [user, setUser] = useState<any>(null);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [selectedReqId, setSelectedReqId] = useState<string>('');
  const [bids, setBids] = useState<any[]>([]);
  const [nearbyMechanics, setNearbyMechanics] = useState<any[]>([]);

  // Request Form
  const [vehicleId, setVehicleId] = useState('');
  const [serviceCategory, setServiceCategory] = useState('BRAKE_SERVICE');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('Gulberg III, Main Boulevard, Lahore');
  const [coords, setCoords] = useState<[number, number]>([74.3487, 31.5102]);
  const [submitting, setSubmitting] = useState(false);
  const [acceptingBidId, setAcceptingBidId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');

  const loadWorkspaceData = useCallback(async (authToken: string) => {
    const headers = { Authorization: `Bearer ${authToken}` };
    try {
      const [vRes, rRes, nRes] = await Promise.all([
        fetch(`${API}/vehicles`, { headers }).then((r) => r.json()).catch(() => ({ data: [] })),
        fetch(`${API}/requests`, { headers }).then((r) => r.json()).catch(() => ({ data: { requests: [] } })),
        fetch(`${API}/requests/nearby`, { headers }).then((r) => r.json()).catch(() => ({ data: { mechanics: [] } })),
      ]);

      const vList = vRes.data || [];
      setVehicles(vList);
      if (vList.length > 0 && !vehicleId) {
        setVehicleId(vList[0]._id || vList[0].id);
      }

      const rList = rRes.data?.requests || [];
      setRequests(rList);
      if (rList.length > 0 && !selectedReqId) {
        setSelectedReqId(rList[0]._id || rList[0].id);
      }

      setNearbyMechanics(nRes.data?.mechanics || []);
    } catch {}
  }, [vehicleId, selectedReqId]);

  const loadBids = useCallback(async (reqId: string, authToken: string) => {
    if (!reqId || !authToken) return;
    try {
      const res = await fetch(`${API}/bids/request/${reqId}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      setBids(data.data || []);
    } catch {}
  }, []);

  useEffect(() => {
    const t = localStorage.getItem('autoassist_token') || '';
    const rawU = localStorage.getItem('autoassist_user');
    if (t && rawU) {
      setToken(t);
      try {
        setUser(JSON.parse(rawU));
      } catch {}
      loadWorkspaceData(t);
    }
  }, [loadWorkspaceData]);

  useEffect(() => {
    if (selectedReqId && token) {
      loadBids(selectedReqId, token);
    }
  }, [selectedReqId, token, loadBids]);

  const handleSendRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      window.location.href = '/signin';
      return;
    }
    if (!vehicleId) {
      setFeedback('Please add a vehicle in My Garage first.');
      return;
    }
    setSubmitting(true);
    setFeedback('');
    try {
      const res = await fetch(`${API}/requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          vehicleId,
          serviceCategory,
          description,
          address,
          coordinates: coords,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to send request');
      setDescription('');
      setSelectedReqId(data.data._id || data.data.id);
      setFeedback('Bidding request sent! Nearby mechanics can now submit quotes.');
      await loadWorkspaceData(token);
    } catch (err: any) {
      setFeedback(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcceptBid = async (bidId: string) => {
    setAcceptingBidId(bidId);
    try {
      const res = await fetch(`${API}/bids/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ bidId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setFeedback('Bid accepted! Mechanic can now call you or navigate to your location on Google Maps.');
      await loadWorkspaceData(token);
      await loadBids(selectedReqId, token);
    } catch (err: any) {
      setFeedback(err.message);
    } finally {
      setAcceptingBidId(null);
    }
  };

  const activeRequest = requests.find((r) => (r._id || r.id) === selectedReqId);
  const reqLat = activeRequest?.location?.coordinates?.[1] || coords[1];
  const reqLng = activeRequest?.location?.coordinates?.[0] || coords[0];
  const mapsDirectionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${reqLat},${reqLng}`;

  // Remaining sections data
  const popularServices = [
    { id: '1', name: 'Periodic Oil & Filter Tuning', tag: 'Most Popular', price: 'Rs. 8,500', duration: '45 mins', description: '5W-30 synthetic engine oil, genuine OEM oil & air filters, and 40-point inspection.' },
    { id: '2', name: 'Brake Pad & Disc Service', tag: 'Safety Critical', price: 'Rs. 12,000', duration: '75 mins', description: 'Low-dust ceramic brake pad installation, disc check, and brake fluid bleed.' },
    { id: '3', name: 'OBD-II Computer & EFI Scan', tag: 'Smart Scan', price: 'Rs. 3,500', duration: '30 mins', description: 'Complete ECU fault-code readout, sensor telemetry, and battery health test.' },
    { id: '4', name: 'Summer AC Gas & Cooling', tag: 'Summer Essential', price: 'Rs. 6,500', duration: '50 mins', description: 'R134a refrigerant recharge, condenser wash, leak pressure test, and cabin filter.' },
  ];

  const steps = [
    { step: '01', title: 'Send Bidding Request', desc: 'Select your vehicle, describe the problem, and pin your location on Google Maps.', icon: Send },
    { step: '02', title: 'Mechanics Send Quotes', desc: 'Multiple verified mechanics receive your request and submit competitive PKR bids.', icon: Users },
    { step: '03', title: 'Contact, Call & Accept', desc: 'Call or chat with mechanics, compare price/rating/ETA, and accept the best bid.', icon: PhoneCall },
    { step: '04', title: 'Mechanic Navigates via Maps', desc: 'The assigned mechanic uses Google Maps directions to reach your exact location.', icon: Navigation },
  ];

  const whyChoose = [
    { title: 'Multiple Competing Bids', desc: 'Compare itemized quotes from verified mechanics before committing.', icon: Award },
    { title: 'Direct Call & Chat', desc: 'Call mechanics directly or chat in real time inside AutoAssist.', icon: PhoneCall },
    { title: 'Google Maps Navigation', desc: 'Pin your location and let the mechanic navigate straight to you.', icon: MapPin },
    { title: 'Digital Service History', desc: 'Track every completed repair, replaced part, and invoice in PKR.', icon: CheckCircle2 },
  ];

  const featuredMechanics = [
    { name: 'Ustad Tariq Mahmood', specialty: 'EFI Engine & Japanese Hybrid Specialist', city: 'Gulberg III, Lahore', rating: '4.8', reviews: 42 },
    { name: 'Sanaullah Khan', specialty: 'AC Cooling, Electrical & ECU Diagnostics', city: 'DHA Phase 6, Karachi', rating: '4.9', reviews: 58 },
    { name: 'Kamran Qureshi', specialty: 'Suspension, Brakes & 4-Wheel Alignment', city: 'F-10 Markaz, Islamabad', rating: '4.7', reviews: 31 },
  ];

  const testimonials = [
    { name: 'Bilal Ahmed', city: 'Lahore', car: '2022 Honda Civic Oriel', comment: 'Sent one request and received 3 quotes in 10 minutes. Saved Rs. 4,500 and the mechanic reached me using Google Maps.', rating: 5 },
    { name: 'Ayesha Siddiqui', city: 'Karachi', car: '2021 Toyota Corolla Altis', comment: 'Called the mechanic directly before accepting the bid. Super transparent pricing.', rating: 5 },
    { name: 'Usman Tariq', city: 'Islamabad', car: '2023 Kia Sportage AWD', comment: 'Live bidding and GPS directions made the whole car service effortless.', rating: 5 },
  ];

  const faqs = [
    { q: 'How do multiple mechanics receive my request?', a: 'When you submit a request, it is broadcast immediately to all approved, available mechanics who can view it and submit bids.' },
    { q: 'How can I contact or call a mechanic?', a: 'Each mechanic bid card includes direct Call and Chat buttons so you can speak before or after accepting a bid.' },
    { q: 'How does the mechanic reach my location?', a: 'Your GPS pin is attached to the request and shown on Google Maps with one-click turn-by-turn directions.' },
  ];

  return (
    <div className="flex flex-col min-h-screen bg-white">
      {/* 1. Navigation Bar */}
      <Navbar />

      {/* 2. FIRST SCREEN: LIVE BIDDING REQUEST HUB (SEND REQUEST + RECEIVE BIDS + CALL + GOOGLE MAPS) */}
      <section className="relative bg-slate-950 text-white py-10 lg:py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-emerald-400">
                <Zap className="w-3.5 h-3.5" /> Live Mechanic Bidding &amp; Dispatch
              </span>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight mt-1">
                Send a Bidding Request &amp; Connect with Mechanics
              </h1>
              <p className="text-sm text-slate-300 mt-1">
                Submit your car issue, receive bids from multiple mechanics, call/chat directly, and let the mechanic navigate to you on Google Maps.
              </p>
            </div>
            {!token && (
              <Link
                href="/signin"
                className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm shrink-0 transition"
              >
                Sign In to Send / Bid
              </Link>
            )}
          </div>

          {feedback && (
            <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-sm">
              {feedback}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT: SEND BIDDING REQUEST + GOOGLE MAP PIN */}
            <form onSubmit={handleSendRequest} className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-bold text-lg text-white flex items-center gap-2">
                  <Send className="w-4 h-4 text-emerald-400" /> 1. Send Service Request
                </h2>
                {user?.role && (
                  <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-emerald-400 font-semibold">
                    Signed in: {user.name} ({user.role})
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Your Vehicle</label>
                  <select
                    value={vehicleId}
                    onChange={(e) => setVehicleId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-sm text-white"
                  >
                    {vehicles.length === 0 ? (
                      <option value="">{token ? 'No vehicles (add in User Portal)' : 'Sign in to load vehicles'}</option>
                    ) : (
                      vehicles.map((v) => (
                        <option key={v._id || v.id} value={v._id || v.id}>
                          {v.year} {v.make} {v.model} ({v.licensePlate})
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Service Needed</label>
                  <select
                    value={serviceCategory}
                    onChange={(e) => setServiceCategory(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-sm text-white"
                  >
                    {SERVICE_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-400 block mb-1">Describe Your Car Issue *</label>
                <textarea
                  required
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Brakes are squeaking and steering vibrates at 80 km/h..."
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-sm text-white resize-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs text-slate-400">Pickup Location / Address *</label>
                  <button
                    type="button"
                    onClick={() =>
                      navigator.geolocation?.getCurrentPosition((pos) =>
                        setCoords([pos.coords.longitude, pos.coords.latitude])
                      )
                    }
                    className="text-xs text-emerald-400 hover:underline flex items-center gap-1"
                  >
                    <Navigation className="w-3 h-3" /> Use My GPS
                  </button>
                </div>
                <input
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-sm text-white mb-3"
                />

                {/* Google Map */}
                <GoogleMapView
                  lat={reqLat}
                  lng={reqLng}
                  queryText={activeRequest?.address || address}
                  heightClass="h-44"
                  markers={nearbyMechanics
                    .filter((m) => m.location?.coordinates?.length === 2)
                    .map((m) => ({
                      lat: m.location.coordinates[1],
                      lng: m.location.coordinates[0],
                      label: m.name,
                      subtitle: m.phone,
                    }))}
                  onSelectLocation={(lat, lng) => setCoords([lng, lat])}
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm transition disabled:opacity-60"
              >
                {submitting ? 'Sending Request…' : token ? 'Broadcast Bidding Request to Mechanics' : 'Sign In & Send Request'}
              </button>
            </form>

            {/* RIGHT: RECEIVE MULTIPLE MECHANIC BIDS + CALL + CHAT + GOOGLE MAPS ROUTE */}
            <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h2 className="font-bold text-lg text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-sky-400" /> 2. Mechanic Bids ({bids.length})
                </h2>
                <div className="flex items-center gap-2">
                  {requests.length > 0 && (
                    <select
                      value={selectedReqId}
                      onChange={(e) => setSelectedReqId(e.target.value)}
                      className="px-2.5 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-white max-w-[200px]"
                    >
                      {requests.map((r) => (
                        <option key={r._id || r.id} value={r._id || r.id}>
                          {r.serviceCategory?.replace(/_/g, ' ')} ({r.status})
                        </option>
                      ))}
                    </select>
                  )}
                  {selectedReqId && token && (
                    <button
                      type="button"
                      onClick={() => loadBids(selectedReqId, token)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                      title="Refresh bids"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {!token ? (
                <div className="p-8 rounded-xl border border-slate-800 bg-slate-950/60 text-center space-y-3">
                  <p className="text-sm text-slate-300">
                    Sign in as a <strong>User</strong> to view incoming mechanic quotes, or as a <strong>Mechanic</strong> to submit bids and navigate via Google Maps.
                  </p>
                  <Link href="/signin" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold">
                    Sign In Now <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ) : !activeRequest ? (
                <div className="p-8 rounded-xl border border-slate-800 bg-slate-950/60 text-center text-sm text-slate-400">
                  Submit a bidding request on the left to start receiving quotes from nearby mechanics.
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Active Request Summary + Google Maps Navigate */}
                  <div className="p-3.5 rounded-xl bg-slate-800/70 border border-slate-700 flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-sky-500/20 text-sky-300">
                        {activeRequest.status}
                      </span>
                      <p className="text-sm font-semibold text-white mt-1">{activeRequest.description}</p>
                      <p className="text-xs text-slate-400">{activeRequest.address}</p>
                    </div>
                    <a
                      href={mapsDirectionsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shrink-0"
                    >
                      <Navigation className="w-3.5 h-3.5" /> Go via Google Maps
                    </a>
                  </div>

                  {/* Bids List */}
                  {bids.length === 0 ? (
                    <div className="p-6 rounded-xl border border-slate-800 text-center space-y-2">
                      <p className="text-sm text-slate-300">Waiting for mechanics to submit bids…</p>
                      {user?.role === 'MECHANIC' && (
                        <Link
                          href={`/dashboard/requests/${selectedReqId}`}
                          className="inline-block px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold"
                        >
                          Submit Bid as Mechanic
                        </Link>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
                      {bids.map((bid) => (
                        <div
                          key={bid._id || bid.id}
                          className={`p-4 rounded-xl border ${
                            bid.status === 'ACCEPTED'
                              ? 'bg-emerald-950/40 border-emerald-500/50'
                              : 'bg-slate-950/60 border-slate-800'
                          } space-y-3`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <p className="font-bold text-white text-sm">{bid.mechanicId?.name || 'Verified Mechanic'}</p>
                                <span className="text-xs text-amber-400 flex items-center gap-0.5">
                                  <Star className="w-3 h-3 fill-amber-400" /> {(bid.mechanicId?.avgRating || 4.8).toFixed(1)}
                                </span>
                                {bid.status === 'ACCEPTED' && (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500 text-slate-950">ACCEPTED</span>
                                )}
                              </div>
                              <p className="text-xs text-slate-400 mt-0.5">
                                ETA: {bid.estimatedArrivalMinutes} mins · Score: {bid.score}
                              </p>
                              {bid.note && <p className="text-xs text-slate-300 italic mt-1">&ldquo;{bid.note}&rdquo;</p>}
                            </div>
                            <div className="text-right">
                              <p className="text-lg font-extrabold text-emerald-400">Rs. {Number(bid.totalCost).toLocaleString()}</p>
                              <p className="text-[11px] text-slate-400">Labour Rs.{bid.laborCost} · Parts Rs.{bid.partsCost || 0}</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 flex-wrap pt-1 border-t border-slate-800/80">
                            {bid.mechanicId?.phone && (
                              <a
                                href={`tel:${bid.mechanicId.phone}`}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                              >
                                <PhoneCall className="w-3.5 h-3.5" /> Call ({bid.mechanicId.phone})
                              </a>
                            )}
                            <Link
                              href={chatHref(selectedReqId, bid.mechanicId?._id || '', bid.mechanicId?._id || '')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold"
                            >
                              <MessageSquare className="w-3.5 h-3.5" /> Chat
                            </Link>
                            {user?.role === 'CUSTOMER' && bid.status === 'PENDING' && ['OPEN', 'BIDDING'].includes(activeRequest.status) && (
                              <button
                                type="button"
                                onClick={() => handleAcceptBid(bid._id || bid.id)}
                                disabled={acceptingBidId === (bid._id || bid.id)}
                                className="ml-auto px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold disabled:opacity-50"
                              >
                                {acceptingBidId === (bid._id || bid.id) ? 'Accepting…' : 'Accept Bid'}
                              </button>
                            )}
                            {bid.status === 'ACCEPTED' && (
                              <a
                                href={mapsDirectionsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="ml-auto inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold"
                              >
                                <Navigation className="w-3.5 h-3.5" /> Mechanic Google Map Route
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 3. About AutoAssist */}
      <section className="py-16 bg-white border-b border-slate-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
          <div className="space-y-4">
            <span className="text-xs font-bold uppercase tracking-widest text-emerald-600">About AutoAssist</span>
            <h2 className="text-3xl font-extrabold text-slate-900">AUTO ASSIST SMART CAR SERVICE SYSTEM</h2>
            <p className="text-slate-600 leading-relaxed">
              Connecting vehicle owners, verified mechanics, and workshop admins across Pakistan with live bidding, direct calling, Google Maps navigation, and digital service history.
            </p>
            <Link href="/about" className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700 hover:underline">
              Learn more <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200">
              <p className="text-2xl font-extrabold text-slate-900">Live Bidding</p>
              <p className="text-xs text-slate-500 mt-1">Multiple competing mechanic quotes</p>
            </div>
            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200">
              <p className="text-2xl font-extrabold text-emerald-600">Direct Call</p>
              <p className="text-xs text-slate-500 mt-1">Instant phone &amp; chat contact</p>
            </div>
            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200">
              <p className="text-2xl font-extrabold text-sky-600">Google Maps</p>
              <p className="text-xs text-slate-500 mt-1">Turn-by-turn dispatch to user</p>
            </div>
            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200">
              <p className="text-2xl font-extrabold text-amber-600">Verified</p>
              <p className="text-xs text-slate-500 mt-1">Admin-approved mechanics</p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Our Services */}
      <section className="py-16 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-emerald-600">Our Services</span>
              <h2 className="text-3xl font-extrabold text-slate-900 mt-1">Popular Workshop Packages (PKR)</h2>
            </div>
            <Link href="/services" className="text-sm font-semibold text-emerald-700 hover:underline flex items-center gap-1">
              View all services <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {popularServices.map((pkg) => (
              <div key={pkg.id} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-col">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700">{pkg.tag}</span>
                  <span className="text-xs text-slate-400">{pkg.duration}</span>
                </div>
                <h3 className="font-bold text-slate-900 text-lg">{pkg.name}</h3>
                <p className="text-2xl font-extrabold text-slate-900 mt-2">{pkg.price}</p>
                <p className="text-xs text-slate-500 mt-2 flex-1">{pkg.description}</p>
                <Link href="/services#booking" className="mt-5 w-full py-2.5 rounded-xl bg-slate-900 hover:bg-emerald-600 text-white text-xs font-semibold text-center transition">
                  Book Package
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. How It Works */}
      <section className="py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-xs font-bold uppercase tracking-widest text-sky-600">Bidding &amp; Dispatch Flow</span>
            <h2 className="text-3xl font-extrabold text-slate-900 mt-1">How It Works</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {steps.map((s) => {
              const Icon = s.icon;
              return (
                <div key={s.step} className="rounded-2xl border border-slate-200 p-6 bg-slate-50/60">
                  <div className="flex items-center justify-between mb-4">
                    <div className="w-11 h-11 rounded-xl bg-slate-900 text-emerald-400 flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-2xl font-black text-slate-200">{s.step}</span>
                  </div>
                  <h3 className="font-bold text-slate-900 mb-2">{s.title}</h3>
                  <p className="text-sm text-slate-500">{s.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. Why Choose AutoAssist */}
      <section className="py-16 bg-slate-900 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">Platform Benefits</span>
            <h2 className="text-3xl font-extrabold mt-1">Why Choose AutoAssist</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {whyChoose.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="rounded-2xl border border-slate-800 bg-slate-950/60 p-6 space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-bold text-white">{item.title}</h3>
                  <p className="text-xs text-slate-400">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 7. Featured Mechanics */}
      <section className="py-16 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-xs font-bold uppercase tracking-widest text-sky-600">Top Rated Technicians</span>
            <h2 className="text-3xl font-extrabold text-slate-900 mt-1">Featured Mechanics</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {featuredMechanics.map((m) => (
              <div key={m.name} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold px-2.5 py-1 rounded bg-emerald-50 text-emerald-700">Verified</span>
                  <span className="text-xs font-bold text-amber-600 flex items-center gap-1">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" /> {m.rating} ({m.reviews})
                  </span>
                </div>
                <h3 className="font-bold text-lg text-slate-900">{m.name}</h3>
                <p className="text-sm text-slate-600">{m.specialty}</p>
                <p className="text-xs text-slate-400 flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {m.city}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 8. Smart Maintenance Recommendations */}
      <section className="py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
          <div className="space-y-4">
            <span className="text-xs font-bold uppercase tracking-widest text-sky-600">Rule-Based Diagnosis</span>
            <h2 className="text-3xl font-extrabold text-slate-900">Smart Maintenance Recommendations</h2>
            <p className="text-slate-600">Run symptom checks before requesting bids to know possible causes and severity.</p>
            <Link href="/dashboard/diagnosis" className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-sky-600 text-white text-sm font-bold">
              <Stethoscope className="w-4 h-4" /> Open Diagnosis Wizard
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[
              { title: 'Engine Oil & Filter', note: 'Every 5,000 km' },
              { title: 'Brake Pad Check', note: 'On squeal or vibration' },
              { title: 'Battery & Alternator', note: 'Load test check' },
              { title: 'Coolant & Radiator', note: 'Overheating prevention' },
            ].map((rec) => (
              <div key={rec.title} className="p-4 rounded-xl border border-slate-200 bg-slate-50">
                <p className="font-bold text-sm text-slate-800">{rec.title}</p>
                <p className="text-xs text-slate-500 mt-1">{rec.note}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 9. Customer Reviews */}
      <section className="py-16 bg-slate-950 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">Customer Reviews</span>
            <h2 className="text-3xl font-extrabold mt-1">Trusted Across Pakistan</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {testimonials.map((t) => (
              <div key={t.name} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
                <div className="flex gap-1">
                  {Array.from({ length: t.rating }).map((_, idx) => (
                    <Star key={idx} className="w-4 h-4 fill-amber-400 text-amber-400" />
                  ))}
                </div>
                <p className="text-sm text-slate-300">&ldquo;{t.comment}&rdquo;</p>
                <div className="pt-3 border-t border-slate-800">
                  <p className="font-bold text-white text-sm">{t.name}</p>
                  <p className="text-xs text-emerald-400">{t.car} · {t.city}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 10. FAQ */}
      <section className="py-16 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <span className="text-xs font-bold uppercase tracking-widest text-sky-600">FAQ</span>
            <h2 className="text-3xl font-extrabold text-slate-900 mt-1">Frequently Asked Questions</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {faqs.map((item) => (
              <div key={item.q} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-2">
                <div className="flex items-center gap-2 text-sky-700 font-bold text-sm">
                  <HelpCircle className="w-4 h-4 shrink-0" /> {item.q}
                </div>
                <p className="text-sm text-slate-600">{item.a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 11. Footer */}
      <Footer />
    </div>
  );
}
