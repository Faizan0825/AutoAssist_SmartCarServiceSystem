import React from 'react';
import { CAR_STARTS } from '@/lib/bidding';

export function CarStartsBadge({ value }: { value?: string }) {
  const info = value ? CAR_STARTS[value] : undefined;
  if (!info) return null;
  return <span className={`inline-block text-[11px] font-bold px-2 py-0.5 rounded-full ${info.style}`}>{info.label}</span>;
}
