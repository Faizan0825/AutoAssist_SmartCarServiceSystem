import { IBid } from '../models/bid.model.js';
import { RepairHistoryModel } from '../models/repairHistory.model.js';
import { IServiceRequest } from '../models/serviceRequest.model.js';
import { IUser } from '../models/user.model.js';
import { distanceBetween } from './requestAccess.service.js';

/** How much each point counts for "Best match". The customer always makes the choice. */
export const BID_WEIGHTS = { price: 0.3, rating: 0.25, distance: 0.2, experience: 0.15, arrival: 0.1 };
const USUAL_PRICE_BONUS = 10;
const ENOUGH_REPAIRS = 5;

/** 1 for the best value in the list, 0 for the worst. */
const share = (value: number, values: number[], lowerIsBetter: boolean) => {
  const [min, max] = [Math.min(...values), Math.max(...values)];
  if (min === max) return 1;
  const position = (value - min) / (max - min);
  return lowerIsBetter ? 1 - position : position;
};

/**
 * Scores the open offers for a request. The offers must be populated with the mechanic, including the location,
 * which is removed from the result.
 */
export async function rankOffers(request: IServiceRequest, bids: IBid[]) {
  const usual = await RepairHistoryModel.find({ serviceCategory: request.serviceCategory })
    .select('totalCost')
    .sort({ serviceDate: -1 })
    .limit(50)
    .lean();
  const usualPrice =
    usual.length >= ENOUGH_REPAIRS ? usual.reduce((sum, repair) => sum + repair.totalCost, 0) / usual.length : null;

  const items = bids.map((bid) => {
    const mechanic = bid.mechanicId as unknown as IUser;
    return {
      bid,
      rating: mechanic?.avgRating || 0,
      experience: (mechanic?.completedJobs || 0) + (mechanic?.experienceYears || 0) * 5,
      distanceKm: mechanic ? distanceBetween(request, mechanic) : undefined,
    };
  });
  const open = items.filter((item) => item.bid.status === 'PENDING');
  const prices = open.map((item) => item.bid.totalCost);
  const arrivals = open.map((item) => item.bid.estimatedArrivalMinutes);
  const experiences = open.map((item) => item.experience);
  const distances = open.flatMap((item) => (item.distanceKm === undefined ? [] : [item.distanceKm]));

  const scored = items.map((item) => {
    if (item.bid.status !== 'PENDING') return { ...item, score: 0 };
    const closeness = usualPrice ? 1 - Math.min(1, Math.abs(item.bid.totalCost - usualPrice) / usualPrice) : 0;
    const score =
      100 *
        (BID_WEIGHTS.price * share(item.bid.totalCost, prices, true) +
          // New mechanics without reviews count as average
          BID_WEIGHTS.rating * ((item.rating || 3.5) / 5) +
          BID_WEIGHTS.distance * (item.distanceKm === undefined ? 0.5 : share(item.distanceKm, distances, true)) +
          BID_WEIGHTS.experience * share(item.experience, experiences, false) +
          BID_WEIGHTS.arrival * share(item.bid.estimatedArrivalMinutes, arrivals, true)) +
      USUAL_PRICE_BONUS * closeness;
    return { ...item, score: Math.round(score * 10) / 10 };
  });

  const candidates = scored.filter((item) => item.bid.status === 'PENDING');
  const first = (value: (item: (typeof scored)[number]) => number) =>
    [...candidates].sort((a, b) => value(a) - value(b))[0];
  // The first matching label wins; with a single offer there is nothing to compare
  const labels: [string, (typeof scored)[number] | undefined][] =
    candidates.length < 2
      ? []
      : [
          ['Best Match', first((item) => -item.score)],
          ['Lowest Price', first((item) => item.bid.totalCost)],
          ['Nearest Mechanic', distances.length ? first((item) => item.distanceKm ?? Infinity) : undefined],
          ['Top Rated', candidates.some((item) => item.rating) ? first((item) => -item.rating) : undefined],
        ];

  return scored
    .sort((a, b) => b.score - a.score)
    .map((item) => {
      const json = item.bid.toJSON() as any;
      if (json.mechanicId) delete json.mechanicId.location;
      return {
        ...json,
        score: item.score,
        distanceKm: item.distanceKm,
        recommendationLabel: labels.find(([, winner]) => winner === item)?.[0],
      };
    });
}
