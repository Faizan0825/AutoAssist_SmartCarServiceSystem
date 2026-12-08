'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import Link from 'next/link';
import { ArrowLeft, Eye, Package, Edit2, Trash2, Phone, User, ShoppingCart, CheckCircle2 } from 'lucide-react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

const CONDITION_COLOR: Record<string, string> = {
  NEW: 'bg-green-50 text-green-700 border-green-200',
  USED: 'bg-amber-50 text-amber-700 border-amber-200',
  REFURBISHED: 'bg-blue-50 text-blue-700 border-blue-200',
};

export default function PartDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [part, setPart] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [userId, setUserId] = useState('');
  const [userRole, setUserRole] = useState('');

  // Purchase state
  const [showBuyForm, setShowBuyForm] = useState(false);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('CASH_ON_DELIVERY');
  const [purchasing, setPurchasing] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState<any>(null);

  const token = typeof window !== 'undefined' ? localStorage.getItem('autoassist_token') : '';

  useEffect(() => {
    try {
      const u = JSON.parse(localStorage.getItem('autoassist_user') || '{}');
      setUserId(u.id || u._id || '');
      setUserRole(u.role || '');
    } catch {}
  }, []);

  useEffect(() => {
    fetch(`${API}/parts/${id}`)
      .then((r) => r.json())
      .then((d) => {
        setPart(d.data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [id]);

  const handleDelete = async () => {
    if (!confirm('Delete this listing?')) return;
    setDeleting(true);
    await fetch(`${API}/parts/${id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
    router.push('/marketplace');
  };

  const handlePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      router.push('/signin');
      return;
    }
    setPurchasing(true);
    try {
      const res = await fetch(`${API}/parts/${id}/purchase`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ deliveryAddress, buyerPhone, paymentMethod }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Purchase failed');
      setOrderSuccess(data.data);
      setShowBuyForm(false);
      setPart((p: any) => ({ ...p, isAvailable: false }));
    } catch (err: any) {
      alert(err.message);
    } finally {
      setPurchasing(false);
    }
  };

  if (loading) {
    return (
      <>
        <Navbar />
        <div className="min-h-screen bg-slate-50 p-10 flex justify-center">
          <div className="w-full max-w-3xl space-y-4">
            {[1, 2, 3].map((i) => <div key={i} className="h-24 bg-slate-100 rounded-xl animate-pulse" />)}
          </div>
        </div>
        <Footer />
      </>
    );
  }

  if (!part) {
    return (
      <>
        <Navbar />
        <div className="min-h-screen bg-slate-50 p-10 text-center text-slate-500">Part not found.</div>
        <Footer />
      </>
    );
  }

  const isOwner = userId && (part.sellerId?._id === userId || part.sellerId === userId);
  const canManage = isOwner || userRole === 'ADMIN';

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-slate-50 py-10 px-4">
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="flex items-center gap-3">
            <button onClick={() => router.push('/marketplace')} className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition">
              <ArrowLeft className="w-5 h-5" />
            </button>
            <span className="text-sm text-slate-500">Back to Spare Parts Bazaar</span>
          </div>

          {orderSuccess && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-sm text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <div>
                <strong>Order Confirmed!</strong> Payment: {orderSuccess.paymentMethod?.replace(/_/g, ' ')} · Delivery to: {orderSuccess.deliveryAddress}
              </div>
            </div>
          )}

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-2">
                  <span className="text-xs px-2 py-0.5 bg-slate-100 text-slate-600 rounded-full">{part.category}</span>
                  <span className={`text-xs px-2.5 py-0.5 rounded border font-medium ${CONDITION_COLOR[part.condition] || ''}`}>
                    {part.condition}
                  </span>
                  {!part.isAvailable && (
                    <span className="text-xs px-2.5 py-0.5 rounded bg-red-100 text-red-700 font-bold">SOLD</span>
                  )}
                  {part.viewCount !== undefined && (
                    <span className="text-xs text-slate-400 flex items-center gap-1 ml-auto">
                      <Eye className="w-3.5 h-3.5" /> {part.viewCount + 1} views
                    </span>
                  )}
                </div>
                <h1 className="text-xl font-bold text-slate-800 mb-1">{part.title}</h1>
                {part.partNumber && (
                  <p className="text-xs text-slate-400 font-mono mb-3">Part #: {part.partNumber}</p>
                )}
                <p className="text-3xl font-bold text-emerald-700 mb-4">Rs. {Number(part.price).toLocaleString()}</p>
              </div>

              {canManage && (
                <div className="flex gap-2">
                  <Link href={`/marketplace/${id}/edit`} className="p-2 text-slate-400 hover:text-sky-600 hover:bg-sky-50 rounded-lg transition">
                    <Edit2 className="w-5 h-5" />
                  </Link>
                  <button onClick={handleDelete} disabled={deleting} className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition">
                    <Trash2 className="w-5 h-5" />
                  </button>
                </div>
              )}
            </div>

            <hr className="border-slate-100 mb-5" />

            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-700 mb-1.5">Description</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{part.description}</p>
              </div>

              {part.compatibleMakes && part.compatibleMakes.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-slate-700 mb-1.5">Compatible With</h3>
                  <div className="flex flex-wrap gap-2">
                    {part.compatibleMakes.map((m: string, i: number) => (
                      <span key={i} className="text-xs px-2.5 py-1 bg-slate-100 text-slate-600 rounded-full">{m}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Buy Now button */}
            {part.isAvailable && !isOwner && (
              <div className="mt-6 pt-5 border-t border-slate-100">
                {!showBuyForm ? (
                  <button
                    onClick={() => (token ? setShowBuyForm(true) : router.push('/signin'))}
                    className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition"
                  >
                    <ShoppingCart className="w-4 h-4" /> Buy Now — Rs. {Number(part.price).toLocaleString()}
                  </button>
                ) : (
                  <form onSubmit={handlePurchase} className="space-y-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
                    <h4 className="font-semibold text-slate-800 text-sm">Complete Spare Part Purchase</h4>
                    <div>
                      <label className="text-xs font-medium text-slate-600 block mb-1">Delivery Address *</label>
                      <input
                        required
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        placeholder="House 12, Block H, Gulberg III, Lahore"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-medium text-slate-600 block mb-1">Phone Number *</label>
                        <input
                          required
                          value={buyerPhone}
                          onChange={(e) => setBuyerPhone(e.target.value)}
                          placeholder="+92 300 1234567"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-slate-600 block mb-1">Payment Method</label>
                        <select
                          value={paymentMethod}
                          onChange={(e) => setPaymentMethod(e.target.value)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                        >
                          <option value="CASH_ON_DELIVERY">Cash on Delivery</option>
                          <option value="JAZZCASH">JazzCash</option>
                          <option value="EASYPAISA">Easypaisa</option>
                          <option value="CARD">Debit / Credit Card</option>
                        </select>
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setShowBuyForm(false)} className="px-4 py-2 text-xs text-slate-600">Cancel</button>
                      <button type="submit" disabled={purchasing} className="px-5 py-2 bg-emerald-600 text-white rounded-lg text-xs font-bold hover:bg-emerald-700 disabled:opacity-60">
                        {purchasing ? 'Confirming…' : 'Confirm Purchase'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>

          {/* Seller info */}
          {part.sellerId && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5">
              <h3 className="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-2">
                <User className="w-4 h-4 text-slate-400" /> Seller Information
              </h3>
              <div className="flex items-center gap-4">
                <div className="bg-emerald-50 rounded-full w-10 h-10 flex items-center justify-center">
                  <span className="text-emerald-700 font-bold text-sm">{part.sellerId.name?.[0]}</span>
                </div>
                <div>
                  <p className="font-semibold text-slate-800">{part.sellerId.name}</p>
                  {part.sellerId.phone && (
                    <p className="text-sm text-slate-500 flex items-center gap-1 mt-0.5">
                      <Phone className="w-3.5 h-3.5" /> {part.sellerId.phone}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          <Link href="/marketplace" className="inline-flex items-center gap-2 text-sm text-emerald-700 hover:text-emerald-800 font-medium">
            <Package className="w-4 h-4" /> Browse more parts
          </Link>
        </div>
      </div>
      <Footer />
    </>
  );
}
