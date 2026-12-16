import mongoose from 'mongoose';
import { ServiceRequestModel } from '../models/serviceRequest.model.js';
import { areaOf, comparablePrices, judgePrice, minimumOfferOf, priceStats, PriceStats } from './pricing.service.js';
import { idOf } from './requestAccess.service.js';

export interface CustomerRating {
  rating: number;
  count: number;
}

/** How mechanics rated these customers after finished jobs. Customers without a rating are left out. */
export async function customerRatings(customerIds: unknown[]): Promise<Map<string, CustomerRating>> {
  const ids = [...new Set(customerIds.map(idOf).filter((id) => mongoose.isValidObjectId(id)))];
  if (!ids.length) return new Map();
  const rows = await ServiceRequestModel.aggregate([
    {
      $match: {
        customerId: { $in: ids.map((id) => new mongoose.Types.ObjectId(id)) },
        'customerFeedback.rating': { $exists: true },
      },
    },
    { $group: { _id: '$customerId', rating: { $avg: '$customerFeedback.rating' }, count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), { rating: Math.round(row.rating * 10) / 10, count: row.count }]));
}

export interface PriceGuide {
  low: number;
  median: number;
  high: number;
  repairs: number;
  /** No offer may be lower than this. */
  minOffer: number | null;
}

const round = (value: number) => Math.round(value / 100) * 100;

/** The usual price in a form for people: rounded to Rs. 100. */
export const toGuide = (stats: PriceStats): PriceGuide => ({
  low: round(stats.low),
  median: round(stats.median),
  high: round(stats.high),
  repairs: stats.repairs,
  minOffer: minimumOfferOf(stats),
});

/**
 * Looks up usual prices for many requests at once. Requests of the same kind in the same part of the city
 * (about 10 km) share one lookup.
 */
export function priceGuideCache() {
  const cache = new Map<string, Promise<PriceStats | null>>();
  return (category: string, position?: number[]) => {
    const near = areaOf(position);
    const key = `${category}|${near ? near.join(',') : ''}`;
    if (!cache.has(key)) cache.set(key, comparablePrices(category, near).then(priceStats));
    return cache.get(key)!;
  };
}

/** Adds the usual price, whether the asked price is fair, and the customer's rating to a request someone may see. */
export async function withInsights(
  view: any,
  request: { serviceCategory: string; location?: { coordinates?: number[] }; offeredBudget?: number; customerId?: unknown },
  lookup: ReturnType<typeof priceGuideCache>,
  ratings?: Map<string, CustomerRating>
) {
  const stats = await lookup(request.serviceCategory, request.location?.coordinates);
  const price = view.agreedPrice ?? request.offeredBudget;
  return {
    ...view,
    ...(stats && { priceGuide: toGuide(stats) }),
    ...(stats && price && { priceCheck: judgePrice(price, stats) }),
    ...(ratings && { customerRating: ratings.get(idOf(request.customerId)) ?? null }),
  };
}
