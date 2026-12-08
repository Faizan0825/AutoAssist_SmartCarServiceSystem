import { io, Socket } from 'socket.io-client';
import { API_BASE_URL } from './api';

export const CATEGORIES = [
  { value: 'ENGINE_DIAGNOSTIC', label: 'Engine', baseMin: 3000, baseMax: 6000, suggested: 4000 },
  { value: 'BRAKE_SERVICE', label: 'Brakes', baseMin: 7500, baseMax: 11500, suggested: 9000 },
  { value: 'BATTERY_REPLACEMENT', label: 'Battery', baseMin: 12000, baseMax: 18000, suggested: 14500 },
  { value: 'AC_SERVICE', label: 'AC / Cooling', baseMin: 5500, baseMax: 9500, suggested: 6500 },
  { value: 'ROUTINE_MAINTENANCE', label: 'Oil & Tuning', baseMin: 6500, baseMax: 10000, suggested: 8000 },
  { value: 'WHEEL_ALIGNMENT', label: 'Wheels', baseMin: 2500, baseMax: 4500, suggested: 3200 },
];

export const SYMPTOMS: Record<string, string[]> = {
  ENGINE_DIAGNOSTIC: ['Overheating', 'Loss of power', 'Check engine light', 'Strange noise', 'Smoke', 'Oil leak'],
  BRAKE_SERVICE: ['Squeaking', 'Grinding noise', 'Soft pedal', 'Car pulls to one side', 'Brake warning light'],
  BATTERY_REPLACEMENT: ['Clicking sound', 'Dim lights', 'Battery drains overnight', 'Battery warning light'],
  AC_SERVICE: ['Blowing hot air', 'Weak airflow', 'Bad smell', 'Noise when AC is on'],
  ROUTINE_MAINTENANCE: ['Oil change due', 'Filter change', 'Poor mileage', 'Rough idle'],
  WHEEL_ALIGNMENT: ['Flat tyre', 'Steering vibration', 'Car pulls to one side', 'Uneven tyre wear'],
};

export const CAR_STARTS: Record<string, { answer: string; label: string; style: string }> = {
  YES: { answer: 'Yes', label: 'Car starts', style: 'bg-emerald-100 text-emerald-800' },
  SOMETIMES: { answer: 'Sometimes', label: 'Starts sometimes', style: 'bg-amber-100 text-amber-800' },
  NO: { answer: 'No', label: "Car doesn't start", style: 'bg-rose-100 text-rose-700' },
};

export const ACTIVE_STATUSES = ['OPEN', 'BIDDING', 'ASSIGNED', 'IN_PROGRESS'];

export const isBiddingOpen = (status?: string) => status === 'OPEN' || status === 'BIDDING';

export const rupees = (amount: unknown) => `Rs. ${Number(amount || 0).toLocaleString()}`;

export const categoryLabel = (value?: string) =>
  CATEGORIES.find((c) => c.value === value)?.label || value?.replace(/_/g, ' ') || 'Repair';

export const carLabel = (request: any): string =>
  request?.carModelName ||
  (request?.vehicleId
    ? `${request.vehicleId.year} ${request.vehicleId.make} ${request.vehicleId.model}`
    : 'Car details not provided');

/** Each customer–mechanic pair has its own chat, so competing mechanics never share a thread. */
export const chatHref = (requestId: string, mechanicId: string, receiverId: string) =>
  `/dashboard/chat?conversationId=req_${requestId}_${mechanicId}&receiverId=${receiverId}`;

/** Rough price guide by problem type and car size; mechanics set the real price in their bids. */
export function estimatePrice(car: string, category: string) {
  const cat = CATEGORIES.find((c) => c.value === category) || CATEGORIES[0];
  let multiplier = 1;
  if (/sportage|tucson|civic|fortuner|prado/i.test(car)) multiplier = 1.25;
  else if (/alto|cultus|mehran|wagon/i.test(car)) multiplier = 0.8;
  const round = (n: number) => Math.round((n * multiplier) / 500) * 500;
  return { min: round(cat.baseMin), max: round(cat.baseMax), suggested: round(cat.suggested) };
}

/** Connects with the newest token each time, including after reconnects. */
export function connectSocket(): Socket {
  return io(API_BASE_URL.replace('/api/v1', ''), {
    auth: (cb) => cb({ token: localStorage.getItem('autoassist_token') }),
  });
}
