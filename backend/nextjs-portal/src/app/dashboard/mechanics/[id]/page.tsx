'use client';

import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Star, Wrench, Award, CheckCircle2, Images } from 'lucide-react';
import { PrivateFile } from '@/components/PrivateFile';
import { TrustBadges } from '@/components/trust/TrustBadges';
import { categoryLabel } from '@/lib/bidding';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api/v1';

export default function MechanicPublicProfilePage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const [mechanic, setMechanic] = useState<any>(null);
  const [reviews, setReviews] = useState<any[]>([]);
  const [gallery, setGallery] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${API}/auth/mechanics/${id}`)
      .then((r) => r.json())
      .then((d) => {
        setMechanic(d.data?.mechanic || null);
        setReviews(d.data?.reviews || []);
        setGallery(d.data?.gallery || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="h-48 bg-slate-100 rounded-xl animate-pulse" />;
  if (!mechanic) return <div className="p-8 text-center text-slate-500">Mechanic profile not found.</div>;

  return (
    <div className="max-w-3xl space-y-6">
      <button onClick={() => router.back()} className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900">
        <ArrowLeft className="w-4 h-4" /> Back
      </button>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-700 font-extrabold text-2xl flex items-center justify-center">
              {mechanic.name?.[0] || 'M'}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-slate-900">{mechanic.name}</h2>
                {mechanic.isApproved && !mechanic.badges && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                  </span>
                )}
              </div>
              <p className="text-sm font-medium text-slate-600">{mechanic.workshopName || 'Mobile mechanic'}</p>
              <div className="mt-1.5">
                <TrustBadges badges={mechanic.badges} size="md" />
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 pt-4 border-t border-slate-100 text-center">
          <div className="p-3 rounded-xl bg-slate-50">
            <p className="text-lg font-extrabold text-slate-900 flex items-center justify-center gap-1">
              {(mechanic.avgRating || 0).toFixed(1)} <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
            </p>
            <p className="text-xs text-slate-500">{mechanic.totalReviews || 0} Reviews</p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50">
            <p className="text-lg font-extrabold text-slate-900">{mechanic.completedJobs || 0}</p>
            <p className="text-xs text-slate-500">Completed Jobs</p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50">
            <p className="text-lg font-extrabold text-slate-900">{mechanic.experienceYears ? `${mechanic.experienceYears} yrs` : '—'}</p>
            <p className="text-xs text-slate-500">Experience</p>
          </div>
        </div>

        {mechanic.bio && <p className="text-sm text-slate-600">{mechanic.bio}</p>}

        {mechanic.specializations?.length > 0 && (
          <div>
            <p className="text-xs font-bold uppercase text-slate-500 mb-2 flex items-center gap-1">
              <Wrench className="w-3.5 h-3.5" /> Specializations
            </p>
            <div className="flex flex-wrap gap-2">
              {mechanic.specializations.map((s: string) => (
                <span key={s} className="text-xs px-3 py-1 rounded-full bg-slate-100 text-slate-700 font-medium">{s}</span>
              ))}
            </div>
          </div>
        )}
      </div>

      {gallery.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
          <h3 className="font-bold text-slate-800 flex items-center gap-2">
            <Images className="w-4 h-4 text-emerald-600" /> Before and after
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {gallery.map((job) => (
              <figure key={job.before} className="space-y-2">
                <div className="flex gap-2">
                  <PrivateFile id={job.before} label="Before the repair" className="flex-1 h-32 w-full" />
                  <PrivateFile id={job.after} label="After the repair" className="flex-1 h-32 w-full" />
                </div>
                <figcaption className="text-xs text-slate-600">
                  {categoryLabel(job.category)}
                  {job.car ? ` · ${job.car}` : ''}
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
        <h3 className="font-bold text-slate-800 flex items-center gap-2">
          <Award className="w-4 h-4 text-amber-500" /> Customer Reviews ({reviews.length})
        </h3>
        {reviews.length === 0 ? (
          <p className="text-sm text-slate-400">No reviews recorded yet.</p>
        ) : (
          <div className="space-y-3">
            {reviews.map((r) => (
              <div key={r._id} className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm text-slate-800">{r.customerId?.name || 'Customer'}</span>
                  <span className="text-xs font-bold text-amber-600 flex items-center gap-1">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" /> {r.rating}/5
                  </span>
                </div>
                {r.comment && <p className="text-xs text-slate-600">{r.comment}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
