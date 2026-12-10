'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { fetchFromApi } from '@/lib/api';
import { rupees } from '@/lib/bidding';

interface Person { _id: string; name: string; phone?: string }
interface Order {
  _id: string;
  status: string;
  price: number;
  deliveryAddress: string;
  buyerPhone?: string;
  partId?: { title: string };
  buyerId?: Person;
  sellerId?: Person;
  createdAt: string;
}

const STATUS_TEXT: Record<string, string> = {
  REQUESTED: 'Waiting for the seller', CONFIRMED: 'Accepted', SHIPPED: 'On the way',
  DELIVERED: 'Delivered', CANCELLED: 'Cancelled', DECLINED: 'Declined',
};

/** The steps the seller or the buyer may take from each status. */
const ACTIONS: Record<'seller' | 'buyer', Record<string, [string, string][]>> = {
  seller: {
    REQUESTED: [['CONFIRMED', 'Accept'], ['DECLINED', 'Decline']],
    CONFIRMED: [['SHIPPED', 'Mark as sent'], ['DELIVERED', 'Mark as delivered'], ['CANCELLED', 'Cancel']],
    SHIPPED: [['DELIVERED', 'Mark as delivered'], ['CANCELLED', 'Cancel']],
  },
  buyer: { REQUESTED: [['CANCELLED', 'Cancel request']], CONFIRMED: [['CANCELLED', 'Cancel order']] },
};

export default function PartOrdersPage() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [userId, setUserId] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setOrders(await fetchFromApi<Order[]>('/parts/orders/my'));
      setError('');
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  useEffect(() => {
    try {
      const user = JSON.parse(localStorage.getItem('autoassist_user') || '{}');
      setUserId(user.id || user._id || '');
    } catch {}
    load();
  }, [load]);

  const move = async (order: Order, status: string) => {
    try {
      await fetchFromApi(`/parts/orders/${order._id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
    } catch (err) {
      alert((err as Error).message);
    }
    load();
  };

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-slate-50 py-10 px-4">
        <div className="max-w-3xl mx-auto space-y-4">
          <h1 className="text-2xl font-bold text-slate-800">Spare part orders</h1>
          <p className="text-sm text-slate-500">Payment is cash on delivery.</p>
          {error && <p className="text-sm text-red-600">{error}</p>}
          {orders === null && !error && <div className="h-24 bg-slate-100 rounded-xl animate-pulse" />}
          {orders?.length === 0 && (
            <p className="bg-white rounded-xl border border-dashed border-slate-300 p-8 text-center text-slate-500">
              No orders yet. <Link href="/marketplace" className="text-emerald-700 font-medium">Browse parts</Link>
            </p>
          )}
          {orders?.map((order) => {
            const selling = order.sellerId?._id === userId;
            const other = selling ? order.buyerId : order.sellerId;
            const phone = selling ? order.buyerPhone : other?.phone;
            return (
              <div key={order._id} className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 space-y-2">
                <div className="flex justify-between gap-3">
                  <h2 className="font-semibold text-slate-800">{order.partId?.title || 'Removed listing'}</h2>
                  <span className="font-bold text-emerald-700">{rupees(order.price)}</span>
                </div>
                <p className="text-xs text-slate-500">
                  {selling ? 'You are selling' : 'You are buying'} · {STATUS_TEXT[order.status] || order.status} ·{' '}
                  {new Date(order.createdAt).toLocaleDateString()}
                </p>
                <p className="text-sm text-slate-600">
                  {selling ? 'Buyer' : 'Seller'}: {other?.name}
                  {phone ? ` · ${phone}` : ''}
                </p>
                <p className="text-sm text-slate-600">Deliver to: {order.deliveryAddress}</p>
                <div className="flex gap-2 flex-wrap">
                  {(ACTIONS[selling ? 'seller' : 'buyer'][order.status] || []).map(([status, label]) => (
                    <button key={status} onClick={() => move(order, status)}
                      className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-100">
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <Footer />
    </>
  );
}
