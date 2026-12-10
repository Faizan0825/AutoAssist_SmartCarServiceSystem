import mongoose from 'mongoose';
import { ReviewModel } from '../models/review.model.js';
import { UserModel } from '../models/user.model.js';

/** A mechanic's rating is always calculated from the visible reviews. */
export async function refreshRating(mechanicId: unknown): Promise<void> {
  const [stats] = await ReviewModel.aggregate([
    { $match: { mechanicId: new mongoose.Types.ObjectId(String(mechanicId)), isHidden: { $ne: true } } },
    { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  await UserModel.updateOne(
    { _id: String(mechanicId) },
    { avgRating: stats ? Math.round(stats.average * 10) / 10 : 0, totalReviews: stats?.count || 0 }
  );
}
