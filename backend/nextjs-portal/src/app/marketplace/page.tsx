'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { Search, SlidersHorizontal, ShoppingBag, Eye, Package } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

const CATEGORIES = ['Engine', 'Brakes', 'Electrical', 'Body', 'Suspension', 'Exhaust', 'Cooling', 'Other'];
const CONDITIONS = ['NEW', 'USED', 'REFURBISHED'];

const CONDITION_COLOR: Record<string, string> = {
  NEW: 'bg-green-50 text-green-700 border-green-200',
  USED: 'bg-amber-50 text-amber-700 border-amber-200',
  REFURBISHED: 'bg-blue-50 text-blue-700 border-blue-200',
};

interface SparePart {
  _id: string;
  title: string;
  description: string;
  category: string;
  condition: string;
  price: number;
  compatibleMakes?: string[];
  viewCount?: number;
  sellerId?: { name: string; phone: string };
}

export default function MarketplacePage() {
  const [parts, setParts] = useState<SparePart[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [condition, setCondition] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState('newest');
  const [total, setTotal] = useState(0);

  const fetchParts = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (category) params.set('category', category);
    if (condition) params.set('condition', condition);
    if (minPrice) params.set('minPrice', minPrice);
    if (maxPrice) params.set('maxPrice', maxPrice);
    params.set('sort', sort);
    try {
      const res = await fetch(`${API}/parts?${params}`);
      const data = await res.json();
      setParts(data.data?.parts || []);
      setTotal(data.data?.total || 0);
    } catch {
      setParts([]);
    } finally {
      setLoading(false);
    }
  }, [search, category, condition, minPrice, maxPrice, sort]);

  useEffect(() => {
    const delay = setTimeout(fetchParts, 400);
    return () => clearTimeout(delay);
  }, [fetchParts]);

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-slate-50">
        {/* Hero */}
        <div className="bg-slate-900 text-white py-10 px-6">
          <div className="max-w-6xl mx-auto">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div>
                <h1 className="text-3xl font-bold flex items-center gap-2">
                  <ShoppingBag className="w-8 h-8 text-sky-400" /> Spare Parts Market
                </h1>
                <p className="text-slate-400 mt-1 text-sm">Browse quality parts from verified sellers</p>
              </div>
              <Link href="/marketplace/orders" className="ml-auto text-sm text-slate-300 hover:text-white underline">My orders</Link>
              <Link href="/marketplace/new"
                className="px-5 py-2.5 bg-emerald-500 text-slate-950 rounded-lg font-bold text-sm hover:bg-emerald-400 transition">
                + Sell Spare Part
              </Link>
            </div>

            {/* Search bar */}
            <div className="mt-5 relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              <input
                type="text" value={search} onChange={e => setSearch(e.target.value)}
                placeholder="Search parts by name, number, or description..."
                className="w-full pl-12 pr-4 py-3 bg-slate-800 border border-slate-700 text-white placeholder-slate-500 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500 text-sm"
              />
            </div>
          </div>
        </div>

        <div className="max-w-6xl mx-auto px-6 py-8 flex gap-8">
          {/* Filters sidebar */}
          <aside className="w-56 flex-shrink-0 space-y-5">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-700 mb-3">
                <SlidersHorizontal className="w-4 h-4" /> Filters
              </div>

              <div className="space-y-4">
                <div>
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-2">Category</p>
                  {CATEGORIES.map(c => (
                    <label key={c} className="flex items-center gap-2 py-1 cursor-pointer text-sm text-slate-600 hover:text-slate-800">
                      <input type="radio" name="category" value={c} checked={category === c}
                        onChange={() => setCategory(prev => prev === c ? '' : c)} className="accent-sky-600" />
                      {c}
                    </label>
                  ))}
                  {category && (
                    <button onClick={() => setCategory('')} className="text-xs text-sky-600 hover:underline mt-1">Clear</button>
                  )}
                </div>

                <div>
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-2">Condition</p>
                  {CONDITIONS.map(c => (
                    <label key={c} className="flex items-center gap-2 py-1 cursor-pointer text-sm text-slate-600 hover:text-slate-800">
                      <input type="radio" name="condition" value={c} checked={condition === c}
                        onChange={() => setCondition(prev => prev === c ? '' : c)} className="accent-sky-600" />
                      {c}
                    </label>
                  ))}
                  {condition && (
                    <button onClick={() => setCondition('')} className="text-xs text-sky-600 hover:underline mt-1">Clear</button>
                  )}
                </div>

                <div>
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wide mb-2">Price Range</p>
                  <div className="flex gap-2">
                    <input type="number" placeholder="Min" value={minPrice} onChange={e => setMinPrice(e.target.value)}
                      className="w-full px-2 py-1.5 border border-slate-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-sky-400" />
                    <input type="number" placeholder="Max" value={maxPrice} onChange={e => setMaxPrice(e.target.value)}
                      className="w-full px-2 py-1.5 border border-slate-200 rounded text-xs focus:outline-none focus:ring-1 focus:ring-sky-400" />
                  </div>
                </div>
              </div>
            </div>
          </aside>

          {/* Parts grid */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between mb-5">
              <p className="text-sm text-slate-500">{loading ? 'Loading…' : `${total} parts found`}</p>
              <select value={sort} onChange={e => setSort(e.target.value)}
                className="px-3 py-1.5 border border-slate-200 rounded-lg text-sm text-slate-600 focus:outline-none focus:ring-1 focus:ring-sky-400">
                <option value="newest">Newest First</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
              </select>
            </div>

            {loading ? (
              <div className="grid grid-cols-2 gap-4">
                {[1,2,3,4].map(i => <div key={i} className="h-48 bg-slate-100 rounded-xl animate-pulse" />)}
              </div>
            ) : parts.length === 0 ? (
              <div className="text-center py-16 bg-white rounded-xl border border-dashed border-slate-300">
                <Package className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                <p className="text-slate-500 font-medium">No parts found</p>
                <p className="text-sm text-slate-400 mt-1">Try different search terms or filters</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4">
                {parts.map(part => (
                  <Link key={part._id} href={`/marketplace/${part._id}`}
                    className="bg-white rounded-xl border border-slate-200 shadow-sm p-4 hover:shadow-md hover:border-sky-200 transition group">
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex gap-2 flex-wrap">
                        <span className="text-xs px-2 py-0.5 bg-slate-100 text-slate-600 rounded-full">{part.category}</span>
                        <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${CONDITION_COLOR[part.condition] || ''}`}>
                          {part.condition}
                        </span>
                      </div>
                      {part.viewCount !== undefined && (
                        <span className="text-xs text-slate-400 flex items-center gap-1 ml-2 flex-shrink-0">
                          <Eye className="w-3 h-3" /> {part.viewCount}
                        </span>
                      )}
                    </div>
                    <h3 className="font-semibold text-slate-800 group-hover:text-sky-700 transition line-clamp-2 mt-1 mb-2 text-sm">{part.title}</h3>
                    <p className="text-xs text-slate-500 line-clamp-2 mb-3">{part.description}</p>
                    {part.compatibleMakes && part.compatibleMakes.length > 0 && (
                      <p className="text-xs text-slate-400 mb-2">Fits: {part.compatibleMakes.slice(0, 3).join(', ')}</p>
                    )}
                    <div className="flex items-center justify-between mt-auto">
                      <span className="text-lg font-bold text-sky-700">Rs. {part.price.toLocaleString()}</span>
                      {part.sellerId && <span className="text-xs text-slate-400 truncate max-w-[100px]">{part.sellerId.name}</span>}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      <Footer />
    </>
  );
}
