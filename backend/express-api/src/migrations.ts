import crypto from 'node:crypto';
import mongoose from 'mongoose';
import './models/index.js';
import { DIAGNOSIS_RULES } from './config/diagnosisRules.js';
import { DiagnosisRuleModel } from './models/diagnosisRule.model.js';
import { BidModel } from './models/bid.model.js';
import { nextNumber } from './models/counter.model.js';
import { ReviewModel } from './models/review.model.js';
import { ACTIVE_JOB_STATUSES, ServiceRequestModel } from './models/serviceRequest.model.js';
import { UserModel } from './models/user.model.js';
import { VehicleModel } from './models/vehicle.model.js';
import { logger } from './utils/logger.js';
import { normalizePhone } from './utils/phone.js';

/** Each migration runs once. All of them can safely be started again after an interruption. */
const MIGRATIONS: Record<string, () => Promise<void>> = {
  async '001-marketplace-upgrade'() {
    const db = mongoose.connection.db!;

    // Accounts: who could do everything before can still do everything
    await UserModel.updateMany({ role: 'ADMIN', adminRole: null }, { adminRole: 'SUPER_ADMIN' });
    await UserModel.updateMany({ accountStatus: null }, { accountStatus: 'ACTIVE' });
    await UserModel.updateMany({ role: 'MECHANIC', isApproved: true }, { verificationStatus: 'VERIFIED' });
    await db.collection('users').updateMany({}, { $unset: { refreshTokenHash: 1, resetTokenHash: 1, resetTokenExpires: 1 } });
    for await (const user of UserModel.find().select('phone').cursor()) {
      const phone = normalizePhone(user.phone || '');
      if (phone && phone !== user.phone) await UserModel.updateOne({ _id: user._id }, { phone });
    }

    // Ratings come from the reviews that really exist
    for await (const mechanic of UserModel.find({ role: 'MECHANIC' }).select('_id').cursor()) {
      const [stats] = await ReviewModel.aggregate([
        { $match: { mechanicId: mechanic._id, isHidden: { $ne: true } } },
        { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } },
      ]);
      await UserModel.updateOne(
        { _id: mechanic._id },
        {
          avgRating: stats ? Math.round(stats.average * 10) / 10 : 0,
          totalReviews: stats?.count || 0,
          activeJobs: await ServiceRequestModel.countDocuments({
            assignedMechanicId: mechanic._id,
            status: { $in: ACTIVE_JOB_STATUSES },
          }),
        }
      );
    }

    // One offer per mechanic and request: older duplicates move to a separate collection
    const duplicates = await BidModel.aggregate([
      { $sort: { createdAt: -1 } },
      { $group: { _id: { r: '$requestId', m: '$mechanicId' }, bids: { $push: { id: '$_id', status: '$status' } } } },
      { $match: { 'bids.1': { $exists: true } } },
    ]);
    for (const { bids } of duplicates) {
      const keep = bids.find((bid: any) => bid.status === 'ACCEPTED') || bids[0];
      for (const bid of bids.filter((b: any) => b !== keep)) {
        const old = await db.collection('bids').findOne({ _id: bid.id });
        if (!old) continue;
        await db.collection('bids_archive').replaceOne({ _id: old._id }, old, { upsert: true });
        await db.collection('bids').deleteOne({ _id: old._id });
      }
    }

    // Requests
    for await (const request of ServiceRequestModel.find({ requestNumber: null }).sort({ createdAt: 1 }).cursor()) {
      const set: Record<string, unknown> = { requestNumber: await nextNumber('AA') };
      if (request.assignedMechanicId) {
        const accepted = await BidModel.findOne({ requestId: request._id, status: 'ACCEPTED' });
        const price = request.finalCost ?? accepted?.totalCost ?? request.estimatedCost ?? request.offeredBudget ?? 0;
        Object.assign(set, {
          acceptedBidId: accepted?._id,
          originalPrice: accepted?.totalCost ?? price,
          agreedPrice: price,
          commissionPercent: 0, // agreed before commission existed
          serviceFee: 0,
          bookedAt: accepted?.updatedAt ?? request.updatedAt,
        });
        if (request.status === 'ASSIGNED') set.startCode = crypto.randomInt(1000, 10000).toString();
        // Finished before invoices existed, so there is no payment left to confirm
        if (request.status === 'COMPLETED') Object.assign(set, { status: 'CLOSED', completedAt: request.updatedAt });
      }
      await ServiceRequestModel.updateOne({ _id: request._id }, set);
    }

    // The newest car becomes the default one
    for (const userId of await VehicleModel.distinct('userId', { isDeleted: { $ne: true } })) {
      if (await VehicleModel.exists({ userId, isDefault: true })) continue;
      const newest = await VehicleModel.findOne({ userId, isDeleted: { $ne: true } }).sort({ createdAt: -1 });
      if (newest) await VehicleModel.updateOne({ _id: newest._id }, { isDefault: true });
    }
  },

  // The car check needs its rules in every database; rules that staff changed are left alone
  async '002-diagnosis-rules'() {
    for (const rule of DIAGNOSIS_RULES) {
      await DiagnosisRuleModel.updateOne({ question: rule.question }, { $setOnInsert: rule }, { upsert: true });
    }
  },

  // Accounts from before approval existed have no isApproved field. The API read it as approved in some places and
  // as not approved in others, so such a mechanic was blocked while staff saw no Approve button.
  async '003-approval-field'() {
    const users = mongoose.connection.db!.collection('users');
    const missing = { isApproved: { $exists: false } };
    await users.updateMany({ ...missing, role: 'MECHANIC', verificationStatus: 'VERIFIED' }, { $set: { isApproved: true } });
    await users.updateMany({ ...missing, role: 'MECHANIC' }, { $set: { isApproved: false } });
    await users.updateMany(missing, { $set: { isApproved: true } });
  },
};

export async function runMigrations(): Promise<void> {
  const done = mongoose.connection.db!.collection<{ _id: string; finishedAt: Date }>('migrations');
  for (const [name, migrate] of Object.entries(MIGRATIONS)) {
    if (await done.findOne({ _id: name })) continue;
    logger.info(`[Migration] ${name}`);
    await migrate();
    await done.updateOne({ _id: name }, { $set: { finishedAt: new Date() } }, { upsert: true });
  }
}
