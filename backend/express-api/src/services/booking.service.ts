import crypto from 'node:crypto';
import mongoose, { ClientSession } from 'mongoose';
import { BidModel } from '../models/bid.model.js';
import { ComplaintCategory, ComplaintModel } from '../models/complaint.model.js';
import { nextNumber } from '../models/counter.model.js';
import { PaymentModel } from '../models/payment.model.js';
import { getSettings } from '../models/platformSettings.model.js';
import { RepairHistoryModel } from '../models/repairHistory.model.js';
import {
  ACTIVE_JOB_STATUSES,
  IServiceRequest,
  ServiceRequestModel,
  ServiceRequestStatus,
} from '../models/serviceRequest.model.js';
import { UserModel } from '../models/user.model.js';
import { HttpError } from '../utils/httpError.js';
import { logger } from '../utils/logger.js';
import { inTransaction } from '../utils/transaction.js';
import { categoryName, rupees } from '../utils/wording.js';
import { NotificationKey } from '../config/notificationTexts.js';
import { assertOwnFiles } from './file.service.js';
import { emitSocketEvent, notify } from './notification.service.js';
import { idOf } from './requestAccess.service.js';

type Status = ServiceRequestStatus;

/** The steps a mechanic can take. From CONFIRMED straight to ARRIVED: the customer comes to the workshop. */
const NEXT_STEPS: Partial<Record<Status, Status[]>> = {
  ASSIGNED: ['CONFIRMED'],
  CONFIRMED: ['EN_ROUTE', 'ARRIVED'],
  EN_ROUTE: ['ARRIVED'],
  ARRIVED: ['INSPECTION'],
  INSPECTION: ['IN_PROGRESS'],
  IN_PROGRESS: ['COMPLETED'],
};
const STATUS_TEXTS: Partial<Record<Status, NotificationKey>> = {
  CONFIRMED: 'statusConfirmed',
  EN_ROUTE: 'statusEnRoute',
  ARRIVED: 'statusArrived',
  INSPECTION: 'statusInspection',
  IN_PROGRESS: 'statusInProgress',
};
const WORKING: Status[] = ['INSPECTION', 'IN_PROGRESS'];
const MAX_CODE_ATTEMPTS = 5;
const DISPUTE_DAYS = 7;

export const newStartCode = () => crypto.randomInt(1000, 10_000).toString();
const step = (status: string, byId?: unknown, note?: string) => ({ status, at: new Date(), byId, note });
export const carName = (request: IServiceRequest) => request.carModelName || categoryName(request.serviceCategory);

/** Lets every screen that shows this request load it again. */
export function announce(request: Pick<IServiceRequest, '_id' | 'customerId' | 'assignedMechanicId' | 'status'>, event = 'request_updated') {
  const requestId = request._id!.toString();
  const rooms = ['staff', `request_${requestId}`, `user_${idOf(request.customerId)}`];
  if (request.assignedMechanicId) rooms.push(`user_${idOf(request.assignedMechanicId)}`);
  emitSocketEvent(rooms, event, { requestId, status: request.status });
}

/** Lets the mechanics' job lists add or drop an open request. */
export const announceToMechanics = (requestId: unknown, status: string) =>
  emitSocketEvent('mechanics_pool', 'request_updated', { requestId: String(requestId), status });

async function freeMechanic(request: IServiceRequest, session: ClientSession) {
  await UserModel.updateOne(
    { _id: request.assignedMechanicId, activeJobs: { $gt: 0 } },
    { $inc: { activeJobs: -1 } },
    { session }
  );
}

/**
 * Books the mechanic behind an offer. Everything happens in one transaction: the request closes, the offer is
 * accepted, the others are told, and the mechanic's free capacity is used. If two people act at once, one of
 * them gets a clear message and nothing is booked twice.
 */
export async function acceptOffer(customerId: string, bidId: string, expectedTotal?: number) {
  const settings = await getSettings();
  const result = await inTransaction(async (session) => {
    const bid = await BidModel.findById(bidId).session(session);
    if (!bid) throw new HttpError(404, 'This offer no longer exists');
    const owner = await ServiceRequestModel.findOne({ _id: bid.requestId, customerId }).session(session);
    if (!owner) throw new HttpError(404, 'This offer no longer exists');
    if (bid.status === 'WITHDRAWN') throw new HttpError(409, 'The mechanic has withdrawn this offer');

    const request = await ServiceRequestModel.findOneAndUpdate(
      {
        _id: bid.requestId,
        status: { $in: ['OPEN', 'BIDDING'] },
        $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
      },
      {
        status: 'ASSIGNED',
        assignedMechanicId: bid.mechanicId,
        acceptedBidId: bid._id,
        bookedAt: new Date(),
        originalPrice: bid.totalCost,
        agreedPrice: bid.totalCost,
        estimatedCost: bid.totalCost,
        agreedScope: bid.partsIncluded ? 'Parts included' : 'Parts not included',
        commissionPercent: settings.commissionPercent,
        serviceFee: settings.serviceFee,
        startCode: newStartCode(),
        startCodeAttempts: 0,
        $push: { statusHistory: step('ASSIGNED', customerId) },
      },
      { new: true, session }
    );
    if (!request) throw new HttpError(409, 'This request is no longer open. A mechanic may already be booked.');
    if (bid.status !== 'PENDING') throw new HttpError(409, 'This offer is no longer available');
    if (expectedTotal !== undefined && expectedTotal !== bid.totalCost) {
      throw new HttpError(409, `The mechanic has changed the price to ${rupees(bid.totalCost)}. Please check the offer again.`);
    }

    const mechanic = await UserModel.findOneAndUpdate(
      {
        _id: bid.mechanicId,
        isApproved: true,
        accountStatus: 'ACTIVE',
        activeJobs: { $lt: settings.maxActiveJobs },
      },
      { $inc: { activeJobs: 1 } },
      { session }
    );
    if (!mechanic) throw new HttpError(409, 'This mechanic cannot take another job right now. Please choose another offer.');

    bid.status = 'ACCEPTED';
    bid.counterAmount = undefined;
    bid.counterNote = undefined;
    await bid.save({ session });
    const others = await BidModel.find({ requestId: bid.requestId, _id: { $ne: bid._id }, status: 'PENDING' })
      .select('mechanicId')
      .session(session);
    await BidModel.updateMany({ _id: { $in: others.map((other) => other._id) } }, { status: 'NOT_SELECTED' }, { session });
    return { bid, request, mechanic, others };
  });

  const { bid, request, mechanic, others } = result;
  const requestId = request._id.toString();
  const data = { requestId, bidId: bid._id.toString() };
  announce(request, 'bid_accepted');
  announceToMechanics(requestId, request.status);
  const values = { car: carName(request), price: rupees(bid.totalCost), name: mechanic.name };
  await Promise.all([
    notify(bid.mechanicId, 'jobWon', values, data),
    notify(customerId, 'mechanicBooked', values, data),
    ...others.map((other) => notify(other.mechanicId, 'offerNotSelected', values, { requestId })),
  ]);
  return { bid, request };
}

async function checkStartCode(requestId: string, mechanicId: string, code?: string) {
  if (!code) throw new HttpError(400, 'Ask the customer for the start code');
  const request = await ServiceRequestModel.findOneAndUpdate(
    { _id: requestId, assignedMechanicId: mechanicId, status: 'ARRIVED', startCodeAttempts: { $lt: MAX_CODE_ATTEMPTS } },
    { $inc: { startCodeAttempts: 1 } }
  ).select('+startCode');
  if (!request) throw new HttpError(429, 'Too many wrong codes. The customer can create a new code in the app.');
  if (request.startCode !== code.trim()) throw new HttpError(400, 'This start code is not correct');
}

/** Moves a job to its next step. Steps can't be skipped, and the price can't be changed here. */
export async function advanceJob(mechanicId: string, requestId: string, next: Status, startCode?: string, confirmedFault?: string) {
  const current = await ServiceRequestModel.findOne({ _id: requestId, assignedMechanicId: mechanicId });
  if (!current) throw new HttpError(404, 'Job not found');
  if (!NEXT_STEPS[current.status]?.includes(next)) {
    throw new HttpError(409, 'This step is not possible now. Please refresh the job.');
  }
  if (next === 'INSPECTION') await checkStartCode(requestId, mechanicId, startCode);
  if (next === 'COMPLETED') return completeJob(mechanicId, current, confirmedFault);

  const request = await ServiceRequestModel.findOneAndUpdate(
    { _id: requestId, assignedMechanicId: mechanicId, status: current.status },
    {
      status: next,
      $push: { statusHistory: step(next, mechanicId) },
      // The mechanic's position is shared only on the way
      $unset: { ...(next !== 'EN_ROUTE' && { mechanicLocation: 1 }), ...(next === 'INSPECTION' && { startCode: 1 }) },
    },
    { new: true }
  );
  if (!request) throw new HttpError(409, 'The job was changed at the same time. Please refresh it.');
  announce(request);
  const mechanic = await UserModel.findById(mechanicId).select('name').lean();
  await notify(request.customerId, STATUS_TEXTS[next]!, { name: mechanic!.name, car: carName(request) }, { requestId });
  return request;
}

async function completeJob(mechanicId: string, current: IServiceRequest, confirmedFault?: string) {
  if (current.priceRevisions.some((revision) => revision.status === 'PENDING')) {
    throw new HttpError(409, 'The customer has not answered your extra cost yet');
  }
  const invoiceNumber = await nextNumber('INV');
  const request = await inTransaction(async (session) => {
    const done = await ServiceRequestModel.findOneAndUpdate(
      {
        _id: current._id,
        assignedMechanicId: mechanicId,
        status: 'IN_PROGRESS',
        priceRevisions: { $not: { $elemMatch: { status: 'PENDING' } } },
      },
      [
        {
          $set: {
            status: 'COMPLETED',
            completedAt: '$$NOW',
            finalCost: '$agreedPrice',
            statusHistory: {
              $concatArrays: [
                '$statusHistory',
                [{ status: 'COMPLETED', at: '$$NOW', byId: new mongoose.Types.ObjectId(mechanicId) }],
              ],
            },
          },
        },
        { $unset: ['mechanicLocation', 'startCode'] },
      ],
      { new: true, session }
    );
    if (!done) throw new HttpError(409, 'The job was changed at the same time. Please refresh it.');

    const bid = await BidModel.findById(done.acceptedBidId).session(session);
    const agreed = done.agreedPrice ?? 0;
    const original = done.originalPrice ?? agreed;
    const commissionPercent = done.commissionPercent ?? 0;
    const commission = Math.round((agreed * commissionPercent) / 100);
    const serviceFee = done.serviceFee ?? 0;
    await PaymentModel.create(
      [
        {
          invoiceNumber,
          requestId: done._id,
          customerId: done.customerId,
          mechanicId,
          originalPrice: original,
          laborCost: bid?.laborCost ?? original,
          partsCost: bid?.partsCost ?? 0,
          inspectionFee: bid?.inspectionFee ?? 0,
          additionalCost: agreed - original,
          serviceFee,
          total: agreed + serviceFee,
          commissionPercent,
          commission,
          mechanicNet: agreed - commission,
        },
      ],
      { session }
    );
    const extras = done.priceRevisions.filter((revision) => revision.status === 'APPROVED');
    const parts = (bid?.partsCost ?? 0) + extras.reduce((sum, revision) => sum + revision.partsCost, 0);
    await RepairHistoryModel.create(
      [
        {
          requestId: done._id,
          customerId: done.customerId,
          vehicleId: done.vehicleId,
          mechanicId,
          serviceCategory: done.serviceCategory,
          description: done.description,
          confirmedFault,
          partsUsed: parts ? [{ name: 'Parts', cost: parts }] : [],
          laborCost: agreed - parts,
          totalCost: agreed,
          serviceDate: new Date(),
        },
      ],
      { session }
    );
    await freeMechanic(done, session);
    await UserModel.updateOne({ _id: mechanicId }, { $inc: { completedJobs: 1 } }, { session });
    return done;
  });

  announce(request);
  const mechanic = await UserModel.findById(mechanicId).select('name').lean();
  await notify(
    request.customerId,
    'statusCompleted',
    { name: mechanic!.name, price: rupees((request.agreedPrice ?? 0) + (request.serviceFee ?? 0)) },
    { requestId: request._id.toString() }
  );
  return request;
}

const CUSTOMER_CANCEL: Record<string, Status[]> = {
  CONFIRMED: ['ASSIGNED', 'CONFIRMED'],
  EN_ROUTE: ['ASSIGNED', 'CONFIRMED', 'EN_ROUTE'],
  ARRIVED: ['ASSIGNED', 'CONFIRMED', 'EN_ROUTE', 'ARRIVED'],
};

export async function cancelRequest(
  actor: { id: string; as: 'CUSTOMER' | 'MECHANIC' | 'ADMIN' },
  requestId: string,
  reason?: string
) {
  const settings = await getSettings();
  const allowed: Status[] =
    actor.as === 'CUSTOMER'
      ? ['OPEN', 'BIDDING', ...CUSTOMER_CANCEL[settings.customerCancelUntil]]
      : actor.as === 'MECHANIC'
        ? ['ASSIGNED', 'CONFIRMED', 'EN_ROUTE', 'ARRIVED', 'INSPECTION']
        : ['OPEN', 'BIDDING', ...ACTIVE_JOB_STATUSES, 'DISPUTED'];

  const { before, bids } = await inTransaction(async (session) => {
    const before = await ServiceRequestModel.findOne({
      _id: requestId,
      ...(actor.as === 'CUSTOMER' && { customerId: actor.id }),
      ...(actor.as === 'MECHANIC' && { assignedMechanicId: actor.id }),
    }).session(session);
    if (!before) throw new HttpError(404, 'Request not found');
    if (!allowed.includes(before.status)) {
      throw new HttpError(
        409,
        ['CANCELLED', 'EXPIRED', 'CLOSED', 'COMPLETED', 'REFUNDED'].includes(before.status)
          ? 'This request is already finished'
          : 'It is too late to cancel in the app. Please report a problem instead.'
      );
    }
    if (before.assignedMechanicId && !reason) throw new HttpError(400, 'Please give a reason for the cancellation');
    const active = before.status === 'DISPUTED' ? before.statusBeforeDispute : before.status;
    if (active === 'COMPLETED' || active === 'CLOSED') {
      throw new HttpError(409, 'The repair is already finished. Use a refund instead.');
    }

    const changed = await ServiceRequestModel.updateOne(
      { _id: requestId, status: before.status },
      {
        status: 'CANCELLED',
        cancelReason: reason,
        cancelledBy: actor.id,
        $push: { statusHistory: step('CANCELLED', actor.id, reason) },
        $unset: { mechanicLocation: 1, startCode: 1 },
      },
      { session }
    );
    if (!changed.modifiedCount) throw new HttpError(409, 'The request was changed at the same time. Please refresh it.');
    if (before.assignedMechanicId) await freeMechanic(before, session);
    const bids = await BidModel.find({ requestId, status: 'PENDING' }).select('mechanicId').session(session);
    await BidModel.updateMany({ requestId, status: 'PENDING' }, { status: 'EXPIRED' }, { session });
    return { before, bids };
  });

  before.status = 'CANCELLED';
  announce(before);
  announceToMechanics(requestId, 'CANCELLED');
  const values = { car: carName(before), reason: reason || '' };
  const told = [before.customerId, before.assignedMechanicId].filter((id) => id && id.toString() !== actor.id);
  await Promise.all([
    ...(before.assignedMechanicId || actor.as === 'ADMIN'
      ? told.map((id) => notify(id, 'bookingCancelled', values, { requestId }))
      : []),
    ...bids.map((bid) => notify(bid.mechanicId, 'requestCancelled', values, { requestId })),
  ]);
}

export async function renewStartCode(customerId: string, requestId: string) {
  const request = await ServiceRequestModel.findOneAndUpdate(
    { _id: requestId, customerId, status: { $in: ['ASSIGNED', 'CONFIRMED', 'EN_ROUTE', 'ARRIVED'] } },
    { startCode: newStartCode(), startCodeAttempts: 0 },
    { new: true }
  ).select('+startCode');
  if (!request) throw new HttpError(409, 'A start code is not needed now');
  return request.startCode!;
}

/** Positions are accepted only while the mechanic is on the way, and only the latest one is kept. */
export async function updateLocation(mechanicId: string, requestId: string, coordinates: number[]) {
  const request = await ServiceRequestModel.findOneAndUpdate(
    { _id: requestId, assignedMechanicId: mechanicId, status: 'EN_ROUTE' },
    { mechanicLocation: { coordinates, at: new Date() } },
    { new: true }
  ).select('customerId mechanicLocation');
  if (!request) throw new HttpError(409, 'Your position is not shared for this job');
  emitSocketEvent([`user_${request.customerId}`, 'staff'], 'mechanic_location', {
    requestId,
    coordinates,
    at: request.mechanicLocation!.at,
  });
}

export async function addJobPhotos(mechanicId: string, requestId: string, kind: 'BEFORE' | 'AFTER', fileIds: string[]) {
  await assertOwnFiles(fileIds, mechanicId, 'JOB');
  const field = kind === 'BEFORE' ? 'beforePhotoIds' : 'afterPhotoIds';
  const request = await ServiceRequestModel.findOneAndUpdate(
    {
      _id: requestId,
      assignedMechanicId: mechanicId,
      status: { $in: kind === 'BEFORE' ? ['ARRIVED', ...WORKING] : ['IN_PROGRESS', 'COMPLETED'] },
      // Room for the new photos: at most six of each kind
      [`${field}.${6 - fileIds.length}`]: { $exists: false },
    },
    { $push: { [field]: { $each: fileIds } } },
    { new: true }
  );
  if (!request) throw new HttpError(409, 'Photos cannot be added now. Each job can have six photos of this kind.');
  announce(request);
  return request;
}

/** Asks the customer for more money. The agreed price stays the same until the customer approves. */
export async function askForExtra(
  mechanicId: string,
  requestId: string,
  input: { laborCost: number; partsCost: number; reason: string; photoIds: string[] }
) {
  await assertOwnFiles(input.photoIds, mechanicId, 'JOB');
  const extra = input.laborCost + input.partsCost;
  const current = await ServiceRequestModel.findOne({
    _id: requestId,
    assignedMechanicId: mechanicId,
    status: { $in: WORKING },
  });
  if (!current) throw new HttpError(409, 'Extra costs can be added only during the inspection or the repair');
  const previousTotal = current.agreedPrice ?? 0;
  const request = await ServiceRequestModel.findOneAndUpdate(
    {
      _id: requestId,
      status: { $in: WORKING },
      agreedPrice: previousTotal,
      priceRevisions: { $not: { $elemMatch: { status: 'PENDING' } } },
    },
    { $push: { priceRevisions: { ...input, previousTotal, newTotal: previousTotal + extra, createdAt: new Date() } } },
    { new: true, runValidators: true }
  );
  if (!request) throw new HttpError(409, 'The customer has not answered your last request yet');
  announce(request);
  const mechanic = await UserModel.findById(mechanicId).select('name').lean();
  await notify(
    request.customerId,
    'revisionAsked',
    { name: mechanic!.name, price: rupees(previousTotal + extra), oldPrice: rupees(previousTotal) },
    { requestId }
  );
  return request;
}

export async function answerExtra(customerId: string, requestId: string, revisionId: string, approve: boolean) {
  const current = await ServiceRequestModel.findOne({ _id: requestId, customerId });
  const revision = current?.priceRevisions.id(revisionId);
  if (!current || !revision) throw new HttpError(404, 'This extra cost no longer exists');
  const request = await ServiceRequestModel.findOneAndUpdate(
    {
      _id: requestId,
      customerId,
      status: { $in: WORKING },
      priceRevisions: { $elemMatch: { _id: revisionId, status: 'PENDING' } },
    },
    {
      'priceRevisions.$.status': approve ? 'APPROVED' : 'REJECTED',
      'priceRevisions.$.answeredAt': new Date(),
      ...(approve && { agreedPrice: revision.newTotal }),
    },
    { new: true }
  );
  if (!request) throw new HttpError(409, 'This extra cost was already answered or withdrawn');
  announce(request);
  await notify(
    request.assignedMechanicId,
    approve ? 'revisionApproved' : 'revisionRejected',
    { car: carName(request), price: rupees(request.agreedPrice!) },
    { requestId }
  );
  return request;
}

export async function withdrawExtra(mechanicId: string, requestId: string, revisionId: string) {
  const request = await ServiceRequestModel.findOneAndUpdate(
    {
      _id: requestId,
      assignedMechanicId: mechanicId,
      priceRevisions: { $elemMatch: { _id: revisionId, status: 'PENDING' } },
    },
    { 'priceRevisions.$.status': 'WITHDRAWN', 'priceRevisions.$.answeredAt': new Date() },
    { new: true }
  );
  if (!request) throw new HttpError(409, 'The customer has already answered');
  announce(request);
  return request;
}

/** Stops the booking and opens a ticket for the support team. */
export async function openDispute(
  user: { id: string; role: string },
  requestId: string,
  input: { category: ComplaintCategory; description: string; evidenceIds: string[] }
) {
  await assertOwnFiles(input.evidenceIds, user.id, 'COMPLAINT');
  const ticketNumber = await nextNumber('TKT');
  const { request, ticket } = await inTransaction(async (session) => {
    const before = await ServiceRequestModel.findOne({
      _id: requestId,
      $or: [{ customerId: user.id }, { assignedMechanicId: user.id }],
    }).session(session);
    if (!before?.assignedMechanicId) throw new HttpError(404, 'Booking not found');
    const recent = before.completedAt && Date.now() - before.completedAt.getTime() < DISPUTE_DAYS * 86_400_000;
    if (![...ACTIVE_JOB_STATUSES, 'COMPLETED'].includes(before.status) && !(before.status === 'CLOSED' && recent)) {
      throw new HttpError(409, `Problems can be reported until ${DISPUTE_DAYS} days after the repair`);
    }
    const request = await ServiceRequestModel.findOneAndUpdate(
      { _id: requestId, status: before.status },
      {
        status: 'DISPUTED',
        statusBeforeDispute: before.status,
        $push: { statusHistory: step('DISPUTED', user.id) },
        $unset: { mechanicLocation: 1 },
      },
      { new: true, session }
    );
    if (!request) throw new HttpError(409, 'The booking was changed at the same time. Please refresh it.');
    const other = before.customerId.toString() === user.id ? before.assignedMechanicId : before.customerId;
    const [ticket] = await ComplaintModel.create(
      [
        {
          ...input,
          ticketNumber,
          userId: user.id,
          aboutUserId: other,
          requestId,
          subject: `Problem with booking ${before.requestNumber}`,
          priority: 'HIGH',
          activity: [{ byId: user.id, action: 'OPENED', at: new Date() }],
        },
      ],
      { session }
    );
    return { request, ticket };
  });
  announce(request);
  await Promise.all(
    [request.customerId, request.assignedMechanicId].map((id) =>
      notify(id, 'disputeOpened', { car: carName(request) }, { requestId, ticketId: ticket._id.toString() })
    )
  );
  return ticket;
}

/** Staff end a dispute: the booking goes on as before, or it is cancelled. Refunds are recorded by finance. */
export async function resolveDispute(adminId: string, requestId: string, outcome: 'CONTINUE' | 'CANCEL', reason: string) {
  if (outcome === 'CANCEL') return cancelRequest({ id: adminId, as: 'ADMIN' }, requestId, reason);
  const before = await ServiceRequestModel.findOne({ _id: requestId, status: 'DISPUTED' });
  if (!before) throw new HttpError(409, 'This booking has no open dispute');
  const status = before.statusBeforeDispute || 'COMPLETED';
  const request = await ServiceRequestModel.findOneAndUpdate(
    { _id: requestId, status: 'DISPUTED' },
    { status, $unset: { statusBeforeDispute: 1 }, $push: { statusHistory: step(status, adminId, reason) } },
    { new: true }
  );
  if (!request) throw new HttpError(409, 'This booking has no open dispute');
  announce(request);
  await Promise.all(
    [request.customerId, request.assignedMechanicId].map((id) =>
      notify(id, 'disputeSolved', { car: carName(request), reason }, { requestId })
    )
  );
}

/** Ends requests whose time for offers is over. */
export async function expireRequests(): Promise<number> {
  const overdue = await ServiceRequestModel.find({
    status: { $in: ['OPEN', 'BIDDING'] },
    expiresAt: { $lte: new Date() },
  })
    .select('_id')
    .limit(200)
    .lean();
  let count = 0;
  for (const { _id } of overdue) {
    const request = await inTransaction(async (session) => {
      // The customer may have extended the time since the search
      const expired = await ServiceRequestModel.findOneAndUpdate(
        { _id, status: { $in: ['OPEN', 'BIDDING'] }, expiresAt: { $lte: new Date() } },
        { status: 'EXPIRED', $push: { statusHistory: step('EXPIRED') } },
        { new: true, session }
      );
      if (expired) await BidModel.updateMany({ requestId: _id, status: 'PENDING' }, { status: 'EXPIRED' }, { session });
      return expired;
    });
    if (!request) continue;
    count++;
    announce(request);
    announceToMechanics(_id, 'EXPIRED');
    await notify(request.customerId, 'requestExpired', { car: carName(request) }, { requestId: _id.toString() });
  }
  return count;
}

export function startExpiryTimer(): NodeJS.Timeout {
  let running = false;
  return setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await expireRequests();
    } catch (error: any) {
      logger.error(`[Expiry] ${error.message}`);
    } finally {
      running = false;
    }
  }, 30_000);
}
