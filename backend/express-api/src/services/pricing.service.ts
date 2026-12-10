import { PaymentModel } from '../models/payment.model.js';
import { haversineDistanceKm } from '../utils/distance.js';

/** Fewer paid repairs than this say nothing about a price, so no price is judged. */
export const ENOUGH_PRICES = 10;
const LOCAL_KM = 50;
const OUTLIER_STEP = 1.5;

export interface PriceStats {
  repairs: number;
  median: number;
  /** The middle half of the prices lies between these two. */
  low: number;
  high: number;
  /** Prices outside these two are unusual. */
  lowerFence: number;
  upperFence: number;
}

const quantile = (sorted: number[], share: number) => {
  const at = (sorted.length - 1) * share;
  const below = Math.floor(at);
  return sorted[below] + (sorted[Math.ceil(at)] - sorted[below]) * (at - below);
};

/** Median and inter-quartile range. Returns null when there is not enough to compare with. */
export function priceStats(prices: number[]): PriceStats | null {
  if (prices.length < ENOUGH_PRICES) return null;
  const sorted = [...prices].sort((a, b) => a - b);
  const [low, median, high] = [0.25, 0.5, 0.75].map((share) => quantile(sorted, share));
  const reach = OUTLIER_STEP * (high - low);
  return { repairs: sorted.length, median, low, high, lowerFence: Math.max(0, low - reach), upperFence: high + reach };
}

export const judgePrice = (price: number, stats: PriceStats): 'HIGH' | 'LOW' | 'USUAL' =>
  price > stats.upperFence ? 'HIGH' : price < stats.lowerFence ? 'LOW' : 'USUAL';

/**
 * What customers really paid for this kind of repair in the last year: only payments that were confirmed, without
 * the platform's fee. With a position, only repairs within 50 km count.
 */
export async function comparablePrices(serviceCategory: string, position?: number[]): Promise<number[]> {
  const paid = await PaymentModel.aggregate([
    { $match: { status: 'PAID', paidAt: { $gt: new Date(Date.now() - 365 * 86_400_000) } } },
    { $lookup: { from: 'servicerequests', localField: 'requestId', foreignField: '_id', as: 'request' } },
    { $unwind: '$request' },
    { $match: { 'request.serviceCategory': serviceCategory } },
    { $sort: { paidAt: -1 } },
    { $limit: 2000 },
    { $project: { price: { $subtract: ['$total', '$serviceFee'] }, at: '$request.location.coordinates' } },
  ]);
  const local = position?.length === 2;
  return paid
    .filter((entry) => !local || (entry.at?.length === 2 && haversineDistanceKm(position!, entry.at) <= LOCAL_KM))
    .map((entry) => entry.price);
}
