'use client';

import React from 'react';
import { Award, BadgeCheck, Hammer, Star } from 'lucide-react';

/** The badges the API gives a mechanic (services/trust.service.ts). They follow from the record, never set by hand. */
const BADGES: Record<string, { label: string; hint: string; icon: React.ElementType; style: string }> = {
  VERIFIED: { label: 'Verified', hint: 'Staff checked the CNIC and the workshop', icon: BadgeCheck, style: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  TOP_RATED: { label: 'Top rated', hint: '4.5 stars or more from at least 5 reviews', icon: Star, style: 'bg-amber-50 text-amber-800 border-amber-200' },
  JOBS_50: { label: '50+ jobs', hint: 'At least 50 jobs done through AutoAssist', icon: Hammer, style: 'bg-sky-50 text-sky-800 border-sky-200' },
  EXPERIENCED: { label: '10+ years', hint: 'At least 10 years of experience', icon: Award, style: 'bg-violet-50 text-violet-800 border-violet-200' },
};

export function TrustBadges({ badges, size = 'sm' }: { badges?: string[]; size?: 'sm' | 'md' }) {
  const known = (badges || []).filter((badge) => BADGES[badge]);
  if (!known.length) return null;
  const text = size === 'md' ? 'text-xs px-2.5 py-1' : 'text-[11px] px-2 py-0.5';
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Badges">
      {known.map((badge) => {
        const { label, hint, icon: Icon, style } = BADGES[badge];
        return (
          <li key={badge} title={hint} className={`inline-flex items-center gap-1 rounded-full border font-semibold ${text} ${style}`}>
            <Icon className="w-3.5 h-3.5" aria-hidden /> {label}
          </li>
        );
      })}
    </ul>
  );
}
