import { PaymentModel } from '../models/payment.model.js';
import { haversineDistanceKm } from '../utils/distance.js';
import { HttpError } from '../utils/httpError.js';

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
 * The lowest price that may be agreed for a repair, so that mechanics don't work at a loss: the price that three
 * of four customers nearby paid more than, rounded down to Rs. 100. Without enough paid repairs there is none.
 */
export const minimumOfferOf = (stats: PriceStats | null): number | null => (stats && Math.floor(stats.low / 100) * 100) || null;

/** Positions about 10 km apart share one price lookup, so the price shown and the price checked are the same. */
export const areaOf = (position?: number[]): number[] | undefined =>
  position?.length === 2 ? position.map((value) => Math.round(value * 10) / 10) : undefined;

export async function minimumOffer(serviceCategory: string, position?: number[]): Promise<number | null> {
  return minimumOfferOf(priceStats(await comparablePrices(serviceCategory, areaOf(position))));
}

/** Refuses a price below the minimum. [who] is the side that named the price. */
export function assertMinimumOffer(amount: number, minimum: number | null, who: 'MECHANIC' | 'CUSTOMER'): void {
  if (!minimum || amount >= minimum) return;
  const price = `Rs. ${minimum.toLocaleString('en-US')}`;
  throw new HttpError(
    400,
    who === 'MECHANIC'
      ? `The lowest price for this repair here is ${price}, from what customers nearby paid. Please offer at least ${price}.`
      : `Mechanics here can't do this repair for less than ${price}. Please suggest at least ${price}.`,
    { minimumOffer: minimum }
  );
}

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
