import { Response } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { BidModel, IBid } from '../models/bid.model.js';
import { getSettings } from '../models/platformSettings.model.js';
import { IServiceRequest, ServiceRequestModel } from '../models/serviceRequest.model.js';
import { UserModel } from '../models/user.model.js';
import { acceptOffer, announce, carName } from '../services/booking.service.js';
import { notify } from '../services/notification.service.js';
import { assertMinimumOffer, minimumOffer } from '../services/pricing.service.js';
import { assertContactVerified, objectId, PUBLIC_MECHANIC_FIELDS } from '../services/profile.service.js';
import { rankOffers } from '../services/recommendation.service.js';
import { mechanicCanView, suits } from '../services/requestAccess.service.js';
import { presentRequest, REQUEST_POPULATE } from '../services/requestView.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpError } from '../utils/httpError.js';
import { maskContacts } from '../utils/phone.js';
import { inTransaction } from '../utils/transaction.js';
import { rupees } from '../utils/wording.js';

const cost = z.coerce.number().int('Enter whole rupees').min(0).max(10_000_000).default(0);

const offerFields = z.object({
  laborCost: cost,
  partsCost: cost,
  inspectionFee: cost,
  partsIncluded: z.boolean().default(true),
  estimatedArrivalMinutes: z.coerce.number().int().min(1, 'Enter how soon you can arrive').max(1440),
  estimatedCompletionMinutes: z.coerce.number().int().min(5).max(20_160).default(60),
  acceptCustomerBudget: z.boolean().default(false),
  note: z.string().trim().max(500).optional(),
});
export const submitBidSchema = offerFields.extend({ requestId: objectId });
export const editBidSchema = offerFields;
export const counterSchema = z.object({
  amount: z.coerce.number().int('Enter whole rupees').min(1, 'Enter a price greater than zero').max(10_000_000),
  note: z.string().trim().max(300).optional(),
});

/** The total is always added up here, so the parts and the total can't differ. */
function priced(input: z.infer<typeof offerFields>, request: IServiceRequest) {
  const { acceptCustomerBudget, ...data } = input;
  if (acceptCustomerBudget) {
    if (!request.offeredBudget) throw new HttpError(400, 'The customer did not offer a price');
    Object.assign(data, { laborCost: request.offeredBudget, partsCost: 0, inspectionFee: 0 });
  }
  const totalCost = data.laborCost + data.partsCost + data.inspectionFee;
  if (totalCost < 1) throw new HttpError(400, 'Enter a price greater than zero');
  return {
    ...data,
    note: data.note && maskContacts(data.note),
    totalCost,
    acceptedCustomerBudget: totalCost === request.offeredBudget,
  };
}

const OPEN_FILTER = () => ({
  status: { $in: ['OPEN', 'BIDDING'] as const },
  $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
});

/** Changes an open offer. Fails when the offer or the request was closed in the meantime. */
async function changeOffer(filter: Record<string, unknown>, change: (bid: IBid) => Record<string, any>) {
  return inTransaction(async (session) => {
    const bid = await BidModel.findOne(filter).session(session);
    if (!bid) throw new HttpError(404, 'Offer not found');
    const request = await ServiceRequestModel.findOneAndUpdate(
      { _id: bid.requestId, ...OPEN_FILTER() },
      { updatedAt: new Date() },
      { new: true, session }
    );
    if (!request) throw new HttpError(409, 'This request is no longer open');
    if (bid.status !== 'PENDING') throw new HttpError(409, 'This offer is no longer open');
    const updated = await BidModel.findByIdAndUpdate(bid._id, change(bid), { new: true, runValidators: true, session });
    return { bid: updated!, before: bid, request };
  });
}

/** Tells both sides to load the offer again. */
const announceOffer = (bid: IBid, request: IServiceRequest) =>
  announce({ _id: request._id, customerId: request.customerId, assignedMechanicId: bid.mechanicId, status: request.status }, 'bid_updated');

const ids = (bid: IBid) => ({ requestId: bid.requestId.toString(), bidId: bid._id!.toString() });
const history = (by: 'MECHANIC' | 'CUSTOMER', action: string, amount?: number, note?: string) => ({
  negotiation: { by, action, amount, note, at: new Date() },
});
const nameOf = async (id: unknown) => (await UserModel.findById(id).select('name').lean())?.name || '';

async function ownRequest(customerId: string, bidId: string) {
  const bid = await BidModel.findById(bidId).select('requestId');
  if (!bid || !(await ServiceRequestModel.exists({ _id: bid.requestId, customerId }))) {
    throw new HttpError(404, 'Offer not found');
  }
  return bid.requestId;
}

/** The lowest price that may be agreed for this request, from what customers nearby paid; null when unknown. */
async function minimumFor(request: unknown): Promise<number | null> {
  const found =
    request && typeof request === 'object' && 'serviceCategory' in request
      ? (request as IServiceRequest)
      : await ServiceRequestModel.findById(request).select('serviceCategory location').lean();
  return found ? minimumOffer(found.serviceCategory, found.location?.coordinates) : null;
}

export class BidController {
  static async submitBid(req: AuthenticatedRequest, res: Response) {
    const mechanicId = req.user!.id;
    const { requestId, ...input } = req.body as z.infer<typeof submitBidSchema>;
    const [mechanic, settings] = await Promise.all([UserModel.findById(mechanicId), getSettings()]);
    if (!mechanic!.isApproved) throw new HttpError(403, 'You can send offers after your profile is approved');
    if (!mechanic!.isAvailable) throw new HttpError(403, 'Go online to send offers');
    if (mechanic!.activeJobs >= settings.maxActiveJobs) {
      throw new HttpError(409, `You already have ${settings.maxActiveJobs} active jobs. Finish one first.`);
    }
    await assertContactVerified(mechanicId);
    const minimum = await minimumFor(requestId);

    const { bid, request } = await inTransaction(async (session) => {
      // Writing to the request makes this wait for, or fail after, a booking made at the same moment
      const request = await ServiceRequestModel.findOneAndUpdate(
        { _id: requestId, ...OPEN_FILTER() },
        { status: 'BIDDING' },
        { new: true, session }
      );
      if (!request) throw new HttpError(409, 'This job is no longer open for offers');
      if (await UserModel.exists({ _id: request.customerId, blockedUserIds: mechanicId })) {
        throw new HttpError(403, 'This job is not available to you');
      }
      const existing = await BidModel.findOne({ requestId, mechanicId }).session(session);
      if (!existing && (!suits(mechanic!, request) || !(await mechanicCanView(mechanicId, request)))) {
        throw new HttpError(403, 'This job is outside your area or your kind of work');
      }
      if (existing?.status === 'PENDING') throw new HttpError(409, 'You have already sent an offer for this job');
      const offer = priced(input, request);
      assertMinimumOffer(offer.totalCost, minimum, 'MECHANIC');
      // After a declined, withdrawn or expired offer a new one can be sent; the history stays
      const bid = await BidModel.findOneAndUpdate(
        { requestId, mechanicId },
        {
          ...offer,
          status: 'PENDING',
          $unset: { counterAmount: 1, counterNote: 1 },
          $push: history('MECHANIC', 'OFFER', offer.totalCost, offer.note),
        },
        { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true, session }
      );
      return { bid: bid!, request };
    });

    announce(request, 'bid_received');
    await notify(
      request.customerId,
      bid.acceptedCustomerBudget ? 'priceAccepted' : 'offerReceived',
      { name: mechanic!.name, price: rupees(bid.totalCost), minutes: bid.estimatedArrivalMinutes },
      ids(bid)
    );
    return ApiResponse.success(res, 'Your offer was sent', bid, 201);
  }

  static async editBid(req: AuthenticatedRequest, res: Response) {
    const current = await BidModel.findOne({ _id: req.params.bidId, mechanicId: req.user!.id }).select('requestId');
    const open = current && (await ServiceRequestModel.findById(current.requestId));
    if (!open) throw new HttpError(404, 'Offer not found');
    const offer = priced(req.body, open);
    assertMinimumOffer(offer.totalCost, await minimumFor(open), 'MECHANIC');
    const { bid, request } = await changeOffer({ _id: req.params.bidId, mechanicId: req.user!.id }, () => ({
      ...offer,
      $unset: { counterAmount: 1, counterNote: 1 },
      $push: history('MECHANIC', 'OFFER', offer.totalCost, offer.note),
    }));
    announceOffer(bid, request);
    await notify(request.customerId, 'offerChanged', { name: await nameOf(bid.mechanicId), price: rupees(bid.totalCost) }, ids(bid));
    return ApiResponse.success(res, 'Your offer was changed', bid);
  }

  static async withdrawBid(req: AuthenticatedRequest, res: Response) {
    const { bid, request } = await changeOffer({ _id: req.params.bidId, mechanicId: req.user!.id }, () => ({
      status: 'WITHDRAWN',
      $unset: { counterAmount: 1, counterNote: 1 },
      $push: history('MECHANIC', 'WITHDRAW'),
    }));
    announceOffer(bid, request);
    await notify(request.customerId, 'offerWithdrawn', { name: await nameOf(bid.mechanicId) }, ids(bid));
    return ApiResponse.success(res, 'Your offer was withdrawn', bid);
  }

  /** The customer suggests another price. The offer itself changes only when the mechanic agrees. */
  static async counterOffer(req: AuthenticatedRequest, res: Response) {
    const { amount } = req.body;
    const note = req.body.note && maskContacts(req.body.note);
    const requestId = await ownRequest(req.user!.id, req.params.bidId);
    assertMinimumOffer(amount, await minimumFor(requestId), 'CUSTOMER');
    const { bid, request } = await changeOffer({ _id: req.params.bidId }, (current) => {
      if (amount === current.totalCost) throw new HttpError(400, 'This is already the price of the offer');
      return { counterAmount: amount, counterNote: note, $push: history('CUSTOMER', 'COUNTER', amount, note) };
    });
    announceOffer(bid, request);
    await notify(
      bid.mechanicId,
      'counterOffer',
      { car: carName(request), price: rupees(amount), oldPrice: rupees(bid.totalCost) },
      ids(bid)
    );
    return ApiResponse.success(res, 'Your price was sent to the mechanic', bid);
  }

  static async answerCounter(req: AuthenticatedRequest, res: Response) {
    const { accept, amount } = req.body as { accept: boolean; amount: number };
    if (accept) {
      const own = await BidModel.findOne({ _id: req.params.bidId, mechanicId: req.user!.id }).select('requestId');
      if (own) assertMinimumOffer(amount, await minimumFor(own.requestId), 'MECHANIC');
    }
    const { bid, request } = await changeOffer({ _id: req.params.bidId, mechanicId: req.user!.id }, (current) => {
      if (!current.counterAmount) throw new HttpError(409, 'There is no suggested price to answer');
      if (current.counterAmount !== amount) {
        throw new HttpError(409, 'The customer has changed the suggested price. Please check it again.');
      }
      const clear = { $unset: { counterAmount: 1, counterNote: 1 } };
      if (!accept) return { ...clear, $push: history('MECHANIC', 'DECLINE_COUNTER', current.totalCost) };
      const fixed = current.partsCost + current.inspectionFee;
      return {
        ...clear,
        totalCost: amount,
        // The discount comes off the labour; when that is not enough, the price becomes one sum
        ...(amount >= fixed ? { laborCost: amount - fixed } : { laborCost: amount, partsCost: 0, inspectionFee: 0 }),
        $push: history('MECHANIC', 'ACCEPT_COUNTER', amount),
      };
    });
    announceOffer(bid, request);
    await notify(
      request.customerId,
      accept ? 'counterAccepted' : 'counterDeclined',
      { name: await nameOf(bid.mechanicId), price: rupees(bid.totalCost) },
      ids(bid)
    );
    return ApiResponse.success(res, accept ? 'You agreed to the new price' : 'The customer will be told', bid);
  }

  static async rejectBid(req: AuthenticatedRequest, res: Response) {
    await ownRequest(req.user!.id, req.params.bidId);
    const { bid, request } = await changeOffer({ _id: req.params.bidId }, () => ({
      status: 'REJECTED',
      $unset: { counterAmount: 1, counterNote: 1 },
      $push: history('CUSTOMER', 'DECLINE'),
    }));
    announceOffer(bid, request);
    await notify(bid.mechanicId, 'offerDeclined', { car: carName(request) }, ids(bid));
    return ApiResponse.success(res, 'Offer declined', bid);
  }

  static async acceptBid(req: AuthenticatedRequest, res: Response) {
    const { bid, request } = await acceptOffer(req.user!.id, req.body.bidId, req.body.expectedTotal);
    const populated = await ServiceRequestModel.findById(request._id).populate(REQUEST_POPULATE);
    return ApiResponse.success(res, 'Mechanic booked', { bid, request: presentRequest(populated!, req.user!) });
  }

  /** Customers and staff see all offers, mechanics only their own. */
  static async listBidsForRequest(req: AuthenticatedRequest, res: Response) {
    const user = req.user!;
    const request = await ServiceRequestModel.findById(req.params.requestId);
    if (!request || (user.role === 'CUSTOMER' && request.customerId.toString() !== user.id)) {
      throw new HttpError(404, 'Request not found');
    }
    const bids = await BidModel.find({
      requestId: request._id,
      ...(user.role === 'MECHANIC' && { mechanicId: user.id }),
    }).populate('mechanicId', `${PUBLIC_MECHANIC_FIELDS} location`);
    return ApiResponse.success(res, 'Offers', await rankOffers(request, bids));
  }

  static async getMyBids(req: AuthenticatedRequest, res: Response) {
    const bids = await BidModel.find({ mechanicId: req.user!.id })
      .populate({ path: 'requestId', populate: REQUEST_POPULATE })
      .sort({ updatedAt: -1 })
      .limit(200);
    return ApiResponse.success(
      res,
      'My offers',
      bids
        .filter((bid) => bid.requestId)
        .map((bid) => ({
          ...(bid.toJSON() as any),
          requestId: presentRequest(bid.requestId as unknown as IServiceRequest, req.user!),
        }))
    );
  }
}
