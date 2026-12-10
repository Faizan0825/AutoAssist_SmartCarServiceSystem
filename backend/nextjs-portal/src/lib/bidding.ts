import { io, Socket } from 'socket.io-client';
import { API_BASE_URL } from './api';

const BLUE = 'bg-sky-50 text-sky-800 border-sky-200';
const AMBER = 'bg-amber-50 text-amber-800 border-amber-200';
const GREEN = 'bg-emerald-50 text-emerald-800 border-emerald-200';
const GREY = 'bg-slate-100 text-slate-600 border-slate-200';
const RED = 'bg-rose-50 text-rose-700 border-rose-200';

export const STATUS: Record<string, { label: string; style: string }> = {
  OPEN: { label: 'Waiting for offers', style: AMBER },
  BIDDING: { label: 'Offers received', style: AMBER },
  ASSIGNED: { label: 'Mechanic booked', style: BLUE },
  CONFIRMED: { label: 'Confirmed', style: BLUE },
  EN_ROUTE: { label: 'On the way', style: BLUE },
  ARRIVED: { label: 'Arrived', style: BLUE },
  INSPECTION: { label: 'Inspection', style: BLUE },
  IN_PROGRESS: { label: 'Repair in progress', style: BLUE },
  COMPLETED: { label: 'Repair done', style: GREEN },
  CLOSED: { label: 'Paid and closed', style: GREEN },
  CANCELLED: { label: 'Cancelled', style: GREY },
  EXPIRED: { label: 'Time ran out', style: GREY },
  DISPUTED: { label: 'Support is checking', style: RED },
  REFUNDED: { label: 'Refunded', style: GREY },
};

export const JOB_STEPS = ['ASSIGNED', 'CONFIRMED', 'EN_ROUTE', 'ARRIVED', 'INSPECTION', 'IN_PROGRESS', 'COMPLETED', 'CLOSED'];

export const BID_STATUS: Record<string, { label: string; style: string }> = {
  PENDING: { label: 'Waiting', style: 'bg-amber-100 text-amber-800' },
  ACCEPTED: { label: 'Accepted', style: 'bg-emerald-100 text-emerald-800' },
  REJECTED: { label: 'Declined', style: 'bg-slate-200 text-slate-700' },
  NOT_SELECTED: { label: 'Another mechanic was chosen', style: 'bg-slate-200 text-slate-700' },
  WITHDRAWN: { label: 'Withdrawn', style: 'bg-slate-200 text-slate-700' },
  EXPIRED: { label: 'Expired', style: 'bg-slate-200 text-slate-700' },
};

export const CAR_STARTS: Record<string, { answer: string; label: string; style: string }> = {
  YES: { answer: 'Yes', label: 'Car starts', style: 'bg-emerald-100 text-emerald-800' },
  SOMETIMES: { answer: 'Sometimes', label: 'Starts sometimes', style: 'bg-amber-100 text-amber-800' },
  NO: { answer: 'No', label: "Car doesn't start", style: 'bg-rose-100 text-rose-700' },
};

export const WORK_STATUSES = ['ASSIGNED', 'CONFIRMED', 'EN_ROUTE', 'ARRIVED', 'INSPECTION', 'IN_PROGRESS'];
/** What still needs attention from the customer or the mechanic. */
export const ACTIVE_STATUSES = ['OPEN', 'BIDDING', ...WORK_STATUSES, 'COMPLETED', 'DISPUTED'];

export const isBiddingOpen = (status?: string) => status === 'OPEN' || status === 'BIDDING';

export const rupees = (amount: unknown) => `Rs. ${Number(amount || 0).toLocaleString('en-PK')}`;

/** BRAKE_SERVICE becomes "Brake service". */
export const categoryLabel = (value?: string) => {
  const words = (value || 'Repair').replace(/_/g, ' ').toLowerCase().replace(/\b(ac|ecu)\b/g, (word) => word.toUpperCase());
  return words[0].toUpperCase() + words.slice(1);
};

export const carLabel = (request: any): string =>
  request?.carModelName ||
  (request?.vehicleId
    ? `${request.vehicleId.year} ${request.vehicleId.make} ${request.vehicleId.model}`
    : 'Car details not provided');

/** Each customer–mechanic pair has its own chat, so competing mechanics never share a thread. */
export const chatHref = (requestId: string, mechanicId: string) =>
  `/dashboard/chat?conversationId=req_${requestId}_${mechanicId}`;

/** Connects with the newest token each time, including after reconnects. */
export function connectSocket(): Socket {
  return io(API_BASE_URL.replace('/api/v1', ''), {
    auth: (cb) => cb({ token: localStorage.getItem('autoassist_token') }),
  });
}

/** When the customer first noticed the problem. */
export const PROBLEM_STARTED: Record<string, string> = {
  JUST_NOW: 'Just now',
  MINUTES_30: '30 minutes ago',
  HOUR_1: '1 hour ago',
  DAY_1: 'A day ago',
  WEEK_1: 'A week or more ago',
};