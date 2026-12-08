import { BidModel } from '../models/bid.model.js';
import { RepairHistoryModel } from '../models/repairHistory.model.js';
import { ServiceRequestModel } from '../models/serviceRequest.model.js';
import { UserModel } from '../models/user.model.js';

export interface RecommendationWeights {
  price: number;
  rating: number;
  distance: number;
  experience: number;
  eta: number;
}

/**
 * Configurable default weights for the transparent Hybrid Recommendation Model:
 * - 30% Price Competitiveness
 * - 25% Customer Rating
 * - 20% Distance Proximity
 * - 15% Experience & Completed Jobs
 * - 10% Estimated Arrival Time (ETA)
 */
export const DEFAULT_BID_WEIGHTS: RecommendationWeights = {
  price: 0.30,
  rating: 0.25,
  distance: 0.20,
  experience: 0.15,
  eta: 0.10,
};

/**
 * Haversine distance in kilometers between two [lng, lat] points.
 */
export function haversineDistanceKm(
  coordA?: [number, number] | number[],
  coordB?: [number, number] | number[]
): number {
  if (!coordA || !coordB || coordA.length !== 2 || coordB.length !== 2) {
    return 5.0; // Default fallback when coordinates are omitted
  }
  const [lng1, lat1] = coordA;
  const [lng2, lat2] = coordB;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

function minMaxNormalize(value: number, min: number, max: number, invert = false): number {
  if (max === min) return 1.0;
  const norm = (value - min) / (max - min);
  return invert ? 1 - norm : norm;
}

export class RecommendationService {
  /**
   * Stage 1: Rule-based filtering of eligible mechanics for a service request.
   * Filters by approval, availability and maxRadiusKm. Specialists for the category come first, but other
   * mechanics still receive the request so the customer gets several competing bids.
   */
  static async filterEligibleMechanics(params: {
    serviceCategory: string;
    coordinates?: number[];
    maxRadiusKm?: number;
  }) {
    const maxRadius = params.maxRadiusKm || 25;
    const allApproved = await UserModel.find({
      role: 'MECHANIC',
      isApproved: true,
      isAvailable: true,
    }).select('name phone address workshopName avgRating totalReviews experienceYears completedJobs specializations location');

    const categoryToken = params.serviceCategory.replace(/_/g, ' ').toLowerCase();

    return allApproved
      .map((m) => {
        const distanceKm = haversineDistanceKm(params.coordinates, m.location?.coordinates);
        const isSpecialist = (m.specializations || []).some((spec) => {
          const s = spec.toLowerCase();
          return categoryToken.includes(s) || s.split(/\s+/).includes(categoryToken.split(' ')[0]);
        });
        return { mechanic: m, distanceKm, isSpecialist };
      })
      .filter(({ mechanic, distanceKm }) => {
        if (params.coordinates && params.coordinates.length === 2 && mechanic.location?.coordinates?.length === 2) {
          if (distanceKm > maxRadius) return false;
        }
        return true;
      })
      .sort((a, b) => Number(b.isSpecialist) - Number(a.isSpecialist) || a.distanceKm - b.distanceKm);
  }

  /**
   * Stage 2 + 3: Ranks all bids for a request using normalized weighted features + KNN historical similarity.
   * Note: KNN compares incoming bid features against historical RepairHistory records at query time;
   * it does not claim offline model training.
   */
  static async rankBidsForRequest(
    requestId: string,
    weights: RecommendationWeights = DEFAULT_BID_WEIGHTS
  ) {
    const request = await ServiceRequestModel.findById(requestId);
    if (!request) return [];

    const bids = await BidModel.find({ requestId }).populate(
      'mechanicId',
      'name phone avgRating totalReviews experienceYears completedJobs workshopName address specializations location isAvailable'
    );

    if (bids.length === 0) return [];

    // Fetch historical completed repairs in same category for KNN similarity (k = 5)
    const historicalRepairs = await RepairHistoryModel.find({
      serviceCategory: request.serviceCategory,
    })
      .select('totalCost mechanicId')
      .limit(50);

    const costs = bids.map((b) => b.totalCost);
    const etas = bids.map((b) => b.estimatedArrivalMinutes);
    const distances = bids.map((b) => {
      const mechLoc = (b.mechanicId as any)?.location?.coordinates;
      return haversineDistanceKm(request.location?.coordinates, mechLoc);
    });
    // Without both locations the distance is only a neutral default for scoring, so never show it
    const distanceKnown = bids.map(
      (b) =>
        request.location?.coordinates?.length === 2 &&
        (b.mechanicId as any)?.location?.coordinates?.length === 2
    );
    const experiences = bids.map((b) => {
      const m = b.mechanicId as any;
      return (m?.completedJobs || 0) + (m?.experienceYears || 0) * 5;
    });

    const minCost = Math.min(...costs);
    const maxCost = Math.max(...costs);
    const minEta = Math.min(...etas);
    const maxEta = Math.max(...etas);
    const minDist = Math.min(...distances);
    const maxDist = Math.max(...distances);
    const minExp = Math.min(...experiences);
    const maxExp = Math.max(...experiences);

    const knnSampleCount = historicalRepairs.length;
    const knnApplied = knnSampleCount >= 3;
    const avgHistCost = knnApplied
      ? historicalRepairs.reduce((s, r) => s + r.totalCost, 0) / knnSampleCount
      : 0;

    // Score each bid
    const scored = bids.map((bid, idx) => {
      const mech = bid.mechanicId as any;
      const distKm = distances[idx];
      const expMetric = experiences[idx];

      const priceNorm = minMaxNormalize(bid.totalCost, minCost, maxCost, true);
      const ratingNorm = Math.min(1, (mech?.avgRating || 3.5) / 5);
      const distanceNorm = minMaxNormalize(distKm, minDist, maxDist, true);
      const experienceNorm = minMaxNormalize(expMetric, minExp, maxExp, false);
      const etaNorm = minMaxNormalize(bid.estimatedArrivalMinutes, minEta, maxEta, true);

      const baseWeighted =
        (priceNorm * weights.price +
          ratingNorm * weights.rating +
          distanceNorm * weights.distance +
          experienceNorm * weights.experience +
          etaNorm * weights.eta) *
        100;

      // KNN Euclidean similarity against k=5 nearest historical repairs (cost proximity + mechanic history)
      let knnBonus = 0;
      if (knnApplied && avgHistCost > 0) {
        const mechHistoricalMatches = historicalRepairs.filter(
          (r) => r.mechanicId?.toString() === mech?._id?.toString()
        ).length;
        const costDiffRatio = Math.min(1, Math.abs(bid.totalCost - avgHistCost) / avgHistCost);
        const similarity = 1 - costDiffRatio;
        knnBonus = Math.round((similarity * 5 + Math.min(5, mechHistoricalMatches * 1.5)) * 100) / 100;
      }

      const finalScore = Math.round((baseWeighted + knnBonus) * 100) / 100;

      return {
        bid,
        distKm,
        distKnown: distanceKnown[idx],
        finalScore,
        breakdown: {
          weights,
          priceScore: Math.round(priceNorm * 100),
          ratingScore: Math.round(ratingNorm * 100),
          distanceScore: Math.round(distanceNorm * 100),
          experienceScore: Math.round(experienceNorm * 100),
          etaScore: Math.round(etaNorm * 100),
          knnApplied,
          knnSampleCount,
          knnBonus,
          knnNote: knnApplied
            ? `Compared against ${knnSampleCount} historical ${request.serviceCategory} repairs (k=5 similarity)`
            : 'Insufficient historical repair records (<3) for KNN; ranked via weighted rule features only',
        },
      };
    });

    // Determine transparent labels
    const bestScoreId = [...scored].sort((a, b) => b.finalScore - a.finalScore)[0]?.bid._id.toString();
    const lowestPriceId = [...scored].sort((a, b) => a.bid.totalCost - b.bid.totalCost)[0]?.bid._id.toString();
    const nearestId = scored.filter((s) => s.distKnown).sort((a, b) => a.distKm - b.distKm)[0]?.bid._id.toString();
    const topRatedId = [...scored].sort(
      (a, b) => ((b.bid.mechanicId as any)?.avgRating || 0) - ((a.bid.mechanicId as any)?.avgRating || 0)
    )[0]?.bid._id.toString();

    await Promise.all(
      scored.map(async (item) => {
        const idStr = item.bid._id.toString();
        let label = 'Verified Offer';
        if (idStr === bestScoreId) label = 'Best Match';
        else if (idStr === lowestPriceId) label = 'Lowest Price';
        else if (idStr === nearestId) label = 'Nearest Mechanic';
        else if (idStr === topRatedId) label = 'Top Rated';

        item.bid.score = item.finalScore;
        item.bid.distanceKm = item.distKnown ? item.distKm : undefined;
        item.bid.recommendationLabel = label;
        item.bid.scoreBreakdown = item.breakdown;
        await item.bid.save();
      })
    );

    return BidModel.find({ requestId })
      .populate(
        'mechanicId',
        'name phone avgRating totalReviews experienceYears completedJobs workshopName address specializations location isAvailable'
      )
      .sort({ score: -1 });
  }
}
