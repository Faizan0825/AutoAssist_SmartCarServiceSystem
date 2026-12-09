'use client';

import React from 'react';
import { Printer } from 'lucide-react';
import { rupees } from '@/lib/bidding';

export const PAYMENT_STATUS: Record<string, string> = {
  PENDING: 'Not paid yet',
  AWAITING_MECHANIC: 'Waiting for the mechanic to confirm',
  PAID: 'Paid',
  REFUNDED: 'Refunded',
};

export function Invoice({ payment, isMechanic = false }: { payment: any; isMechanic?: boolean }) {
  const lines: [string, number][] = [
    ['Labour', payment.laborCost],
    ['Parts', payment.partsCost],
    ['Inspection', payment.inspectionFee],
    ['Approved extra costs', payment.additionalCost],
    ['Service fee', payment.serviceFee],
    ['Discount', -payment.discount],
  ];

  return (
    <div className="print-area space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-bold text-slate-900">Invoice {payment.invoiceNumber}</h3>
          <p className="text-xs text-slate-500">{new Date(payment.createdAt).toLocaleString('en-PK')}</p>
        </div>
        <button type="button" onClick={() => window.print()} className="no-print text-sm font-semibold text-emerald-700 flex items-center gap-1 hover:underline">
          <Printer className="w-4 h-4" /> Print or save as PDF
        </button>
      </div>
      <dl className="text-sm divide-y divide-slate-100">
        {lines.filter(([, amount]) => amount).map(([label, amount]) => (
          <Row key={label} label={label} value={rupees(amount)} />
        ))}
        <Row label="Total" value={rupees(payment.total)} strong />
        {isMechanic && payment.commission > 0 && <Row label={`AutoAssist commission (${payment.commissionPercent}%)`} value={rupees(payment.commission)} />}
        {isMechanic && <Row label="You keep" value={rupees(payment.mechanicNet)} strong />}
        <Row label="Payment" value={PAYMENT_STATUS[payment.status]} />
        {payment.refund && <Row label="Refund" value={rupees(payment.refund.amount)} />}
      </dl>
    </div>
  );
}

const Row = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => (
  <div className={`flex justify-between gap-4 py-1.5 ${strong ? 'font-bold text-slate-900' : 'text-slate-600'}`}>
    <dt>{label}</dt>
    <dd className="text-right tabular-nums">{value}</dd>
  </div>
);
