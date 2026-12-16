import { BidModel } from '../models/bid.model.js';
import { ReviewModel } from '../models/review.model.js';
import { ServiceRequestModel } from '../models/serviceRequest.model.js';
import { UserModel } from '../models/user.model.js';
import type { Range } from './overview.service.js';

const TIMEZONE = 'Asia/Karachi';
/** Requests are grouped into squares of about 1 km for the heat map. */
const CELL = 0.01;

const median = (values: number[]): number | null => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return Math.round(sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2);
};

/**
 * How the marketplace works in a period, for the admin analytics page: how many requests get as far as a paid repair,
 * how fast mechanics answer, when and where people need help, and which mechanics do the most work.
 */
export async function analytics(range: Range) {
  const created = { createdAt: { $gte: range.from, $lte: range.to } };

  const [funnelRows, firstOffers, repairTimes, peak, heat, top, reviews, warranty] = await Promise.all([
    ServiceRequestModel.aggregate([
      { $match: created },
      {
        $lookup: { from: BidModel.collection.name, localField: '_id', foreignField: 'requestId', as: 'bids', pipeline: [{ $limit: 1 }, { $project: { _id: 1 } }] },
      },
      {
        $group: {
          _id: null,
          requests: { $sum: 1 },
          offered: { $sum: { $cond: [{ $gt: [{ $size: '$bids' }, 0] }, 1, 0] } },
          booked: { $sum: { $cond: [{ $ifNull: ['$bookedAt', false] }, 1, 0] } },
          finished: { $sum: { $cond: [{ $in: ['$status', ['COMPLETED', 'CLOSED']] }, 1, 0] } },
          paid: { $sum: { $cond: [{ $eq: ['$status', 'CLOSED'] }, 1, 0] } },
        },
      },
    ]),
    // Minutes from a request to its first offer
    BidModel.aggregate([
      { $match: created },
      { $group: { _id: '$requestId', first: { $min: '$createdAt' } } },
      { $lookup: { from: ServiceRequestModel.collection.name, localField: '_id', foreignField: '_id', as: 'request', pipeline: [{ $project: { createdAt: 1 } }] } },
      { $unwind: '$request' },
      { $project: { minutes: { $divide: [{ $subtract: ['$first', '$request.createdAt'] }, 60_000] } } },
      { $match: { minutes: { $gte: 0 } } },
      { $limit: 5000 },
    ]),
    // Minutes from the booking to the finished repair
    ServiceRequestModel.aggregate([
      { $match: { completedAt: { $gte: range.from, $lte: range.to }, bookedAt: { $ne: null } } },
      { $project: { minutes: { $divide: [{ $subtract: ['$completedAt', '$bookedAt'] }, 60_000] } } },
      { $match: { minutes: { $gte: 0 } } },
      { $limit: 5000 },
    ]),
    ServiceRequestModel.aggregate([
      { $match: created },
      {
        $group: {
          _id: { day: { $dayOfWeek: { date: '$createdAt', timezone: TIMEZONE } }, hour: { $hour: { date: '$createdAt', timezone: TIMEZONE } } },
          requests: { $sum: 1 },
        },
      },
    ]),
    ServiceRequestModel.aggregate([
      { $match: { ...created, 'location.coordinates.1': { $exists: true } } },
      {
        $group: {
          _id: {
            lng: { $multiply: [{ $round: [{ $divide: [{ $arrayElemAt: ['$location.coordinates', 0] }, CELL] }, 0] }, CELL] },
            lat: { $multiply: [{ $round: [{ $divide: [{ $arrayElemAt: ['$location.coordinates', 1] }, CELL] }, 0] }, CELL] },
          },
          requests: { $sum: 1 },
          emergencies: { $sum: { $cond: ['$isEmergency', 1, 0] } },
        },
      },
      { $sort: { requests: -1 } },
      { $limit: 500 },
    ]),
    ServiceRequestModel.aggregate([
      { $match: { assignedMechanicId: { $ne: null }, $or: [{ completedAt: { $gte: range.from, $lte: range.to } }, { bookedAt: { $gte: range.from, $lte: range.to }, status: 'CANCELLED' }] } },
      {
        $group: {
          _id: '$assignedMechanicId',
          jobs: { $sum: { $cond: [{ $in: ['$status', ['COMPLETED', 'CLOSED']] }, 1, 0] } },
          cancelled: { $sum: { $cond: [{ $eq: ['$status', 'CANCELLED'] }, 1, 0] } },
          earned: { $sum: { $cond: [{ $in: ['$status', ['COMPLETED', 'CLOSED']] }, { $ifNull: ['$agreedPrice', 0] }, 0] } },
          warrantyClaims: { $sum: { $cond: [{ $ifNull: ['$warrantyClaim', false] }, 1, 0] } },
        },
      },
      { $sort: { jobs: -1, earned: -1 } },
      { $limit: 10 },
    ]),
    ReviewModel.aggregate([
      { $match: { ...created, isHidden: { $ne: true } } },
      { $group: { _id: '$rating', reviews: { $sum: 1 } } },
    ]),
    ServiceRequestModel.aggregate([
      { $match: { completedAt: { $gte: range.from, $lte: range.to } } },
      { $group: { _id: null, repairs: { $sum: 1 }, claims: { $sum: { $cond: [{ $ifNull: ['$warrantyClaim', false] }, 1, 0] } } } },
    ]),
  ]);

  const mechanics = new Map(
    (await UserModel.find({ _id: { $in: top.map((row) => row._id) } }).select('name workshopName avgRating totalReviews').lean()).map((m) => [String(m._id), m])
  );

  // Monday first, as people in Pakistan read a week; MongoDB counts Sunday as 1
  const hours = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const row of peak) hours[(row._id.day + 5) % 7][row._id.hour] = row.requests;

  const stars = [1, 2, 3, 4, 5].map((rating) => ({ rating, reviews: reviews.find((row) => row._id === rating)?.reviews ?? 0 }));
  const reviewCount = stars.reduce((sum, row) => sum + row.reviews, 0);
  const funnel = funnelRows[0] ?? { requests: 0, offered: 0, booked: 0, finished: 0, paid: 0 };
  const { repairs = 0, claims = 0 } = warranty[0] ?? {};

  return {
    funnel: [
      { step: 'REQUESTED', count: funnel.requests },
      { step: 'GOT_OFFERS', count: funnel.offered },
      { step: 'BOOKED', count: funnel.booked },
      { step: 'FINISHED', count: funnel.finished },
      { step: 'PAID', count: funnel.paid },
    ],
    speed: {
      firstOfferMinutes: median(firstOffers.map((row) => row.minutes)),
      repairMinutes: median(repairTimes.map((row) => row.minutes)),
    },
    hours,
    heat: heat.map((row) => ({ lat: +row._id.lat.toFixed(2), lng: +row._id.lng.toFixed(2), requests: row.requests, emergencies: row.emergencies })),
    topMechanics: top.map((row) => {
      const mechanic = mechanics.get(String(row._id));
      return {
        id: row._id,
        name: mechanic?.name ?? 'Deleted',
        workshopName: mechanic?.workshopName,
        rating: mechanic?.avgRating ?? 0,
        reviews: mechanic?.totalReviews ?? 0,
        jobs: row.jobs,
        cancelled: row.cancelled,
        earned: row.earned,
        warrantyClaims: row.warrantyClaims,
      };
    }),
    satisfaction: {
      stars,
      reviews: reviewCount,
      average: reviewCount ? +(stars.reduce((sum, row) => sum + row.rating * row.reviews, 0) / reviewCount).toFixed(2) : null,
      warrantyRate: repairs ? +((claims / repairs) * 100).toFixed(1) : null,
    },
  };
}
