import { Response } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { BidModel } from '../models/bid.model.js';
import { emitSocketEvent } from '../services/notification.service.js';
import { DiagnosisSessionModel } from '../models/diagnosisSession.model.js';
import { nextNumber } from '../models/counter.model.js';
import { PaymentModel } from '../models/payment.model.js';
import { getSettings } from '../models/platformSettings.model.js';
import { ReviewModel } from '../models/review.model.js';
import { PROBLEM_STARTED, REQUEST_STATUSES, ServiceRequestModel } from '../models/serviceRequest.model.js';
import { IUser, UserModel } from '../models/user.model.js';
import { VehicleModel } from '../models/vehicle.model.js';
import * as booking from '../services/booking.service.js';
import { findArea, findCategory } from '../services/catalog.service.js';
import { assertOwnFiles, inspectFile } from '../services/file.service.js';
import { broadcastRequest } from '../services/matching.service.js';
import { customerRatings, priceGuideCache, toGuide, withInsights } from '../services/insights.service.js';
import * as trust from '../services/trust.service.js';
import { comparablePrices, priceStats } from '../services/pricing.service.js';
import { assertContactVerified, coordinatesSchema, objectId, PUBLIC_MECHANIC_FIELDS } from '../services/profile.service.js';
import { idOf, isOpen, MATCH_FIELDS, mechanicCanView, suits } from '../services/requestAccess.service.js';
import { presentRequest, REQUEST_POPULATE } from '../services/requestView.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { haversineDistanceKm } from '../utils/distance.js';
import { HttpError } from '../utils/httpError.js';
import { phoneSchema } from '../utils/phone.js';
import { PriorityQueue } from '../utils/priorityQueue.js';
import { vehicleSchema } from '../routes/vehicle.routes.js';

const MAX_OPEN_REQUESTS = 5;
const emptyToUndefined = (value: unknown) => (value === '' || value === null ? undefined : value);
const optional = <T extends z.ZodTypeAny>(schema: T) => z.preprocess(emptyToUndefined, schema.optional());
export const money = z.coerce
  .number('Enter an amount in rupees')
  .int('Enter a whole number of rupees')
  .max(10_000_000, 'Enter a smaller amount');
const price = money.min(1, 'Enter a price greater than zero');

const details = {
  description: z.string().trim().min(1, 'Please describe the problem').max(2000),
  carStarts: optional(z.enum(['YES', 'SOMETIMES', 'NO'])),
  canDrive: optional(z.boolean()),
  problemStarted: optional(z.enum(PROBLEM_STARTED)),
  urgency: z.enum(['NORMAL', 'URGENT']).default('NORMAL'),
  address: optional(z.string().trim().max(250)),
  area: optional(z.string().trim().max(120)),
  landmark: optional(z.string().trim().max(200)),
  coordinates: optional(coordinatesSchema),
  contactPhone: optional(phoneSchema),
  attachmentIds: z.array(objectId).max(6, 'You can add up to six photos or videos').default([]),
  scheduledDate: optional(z.coerce.date()),
};

export const createRequestSchema = z.object({
  ...details,
  vehicleId: optional(objectId),
  vehicle: z.unknown().optional(),
  serviceCategory: z.string('Please choose the type of problem').min(1, 'Please choose the type of problem'),
  carModelName: optional(z.string().trim().max(100)),
  diagnosisId: optional(objectId),
  isEmergency: z.boolean().default(false),
  offeredBudget: optional(price),
  mediaUrls: z.array(z.string().max(1_500_000)).max(5).default([]),
  expiresInMinutes: optional(z.coerce.number().int()),
  maxRadiusKm: optional(z.coerce.number().min(1).max(200)),
});

export const editRequestSchema = z.object({
  description: details.description.optional(),
  carStarts: details.carStarts,
  canDrive: details.canDrive,
  problemStarted: details.problemStarted,
  urgency: z.enum(['NORMAL', 'URGENT']).optional(),
  landmark: details.landmark,
  contactPhone: details.contactPhone,
  attachmentIds: z.array(objectId).max(6).optional(),
  scheduledDate: details.scheduledDate,
});

export const offerSchema = z.object({ offeredBudget: optional(price), expiresInMinutes: optional(z.coerce.number().int()) });

/** Uses a car from the customer's garage, or saves the car details typed into the request form. */
async function resolveVehicle(userId: string, vehicleId?: string, input?: unknown) {
  if (vehicleId) {
    const owned = await VehicleModel.findOne({ _id: vehicleId, userId, isDeleted: { $ne: true } });
    if (!owned) throw new HttpError(400, 'This car is not in your garage');
    return owned;
  }
  if (!input) throw new HttpError(400, 'Please choose a car');
  const data = vehicleSchema.parse(input);
  const existing = await VehicleModel.findOne({ userId, licensePlate: data.licensePlate, isDeleted: { $ne: true } });
  if (existing) return existing;
  const isFirst = !(await VehicleModel.exists({ userId, isDeleted: { $ne: true } }));
  return VehicleModel.create({ ...data, photoId: data.photoId ?? undefined, userId, isDefault: isFirst });
}

async function deadline(minutes?: number): Promise<Date> {
  const { minOfferMinutes, maxOfferMinutes } = await getSettings();
  const clamped = Math.min(Math.max(minutes || 15, minOfferMinutes), maxOfferMinutes);
  return new Date(Date.now() + clamped * 60_000);
}

/** The website sends small photos inside the request; they are checked like every other upload. */
function checkInlinePhotos(urls: string[]): string[] {
  return urls.map((url) => {
    const match = /^data:image\/[a-z]+;base64,([A-Za-z0-9+/=]+)$/.exec(url);
    if (!match) throw new HttpError(400, 'A photo could not be read. Please add it again.');
    const { contentType, data } = inspectFile(Buffer.from(match[1], 'base64'), 'VEHICLE');
    return `data:${contentType};base64,${data.toString('base64')}`;
  });
}

function assertSchedule(date?: Date) {
  if (!date) return;
  const ahead = date.getTime() - Date.now();
  if (ahead < 30 * 60_000) throw new HttpError(400, 'Choose a time at least 30 minutes from now');
  if (ahead > 60 * 86_400_000) throw new HttpError(400, 'Choose a date within the next 60 days');
}

const load = (id: unknown) => ServiceRequestModel.findById(id).populate(REQUEST_POPULATE);

const positionOf = async (userId: string) =>
  (await UserModel.findById(userId).select('location').lean())?.location?.coordinates;

export class ServiceRequestController {
  static async createRequest(req: AuthenticatedRequest, res: Response) {
    const userId = req.user!.id;
    const input = req.body as z.infer<typeof createRequestSchema>;
    await assertContactVerified(userId);
    const category = await findCategory(input.serviceCategory);
    const isEmergency = input.isEmergency || category.isEmergency;
    assertSchedule(input.scheduledDate);
    if (isEmergency && input.scheduledDate) throw new HttpError(400, 'An emergency cannot be scheduled');

    let area = input.area;
    if (input.coordinates) {
      const covered = await findArea(input.coordinates);
      if (!covered) throw new HttpError(400, 'AutoAssist is not available at this place yet');
      if (isEmergency && !covered.emergencyEnabled) {
        throw new HttpError(400, 'Roadside emergency help is not available in this area yet');
      }
      area ||= [covered.zone, covered.city].filter(Boolean).join(', ');
    } else if (isEmergency && !input.address) {
      throw new HttpError(400, 'Please tell us where you are');
    }
    if ((await ServiceRequestModel.countDocuments({ customerId: userId, status: { $in: ['OPEN', 'BIDDING'] } })) >= MAX_OPEN_REQUESTS) {
      throw new HttpError(409, `You already have ${MAX_OPEN_REQUESTS} open requests`);
    }
    await assertOwnFiles(input.attachmentIds, userId, 'REQUEST');
    if (input.diagnosisId && !(await DiagnosisSessionModel.exists({ _id: input.diagnosisId, customerId: userId }))) {
      throw new HttpError(400, 'This car check was not found');
    }
    const mediaUrls = checkInlinePhotos(input.mediaUrls);
    const car = await resolveVehicle(userId, input.vehicleId, input.vehicle);

    const { coordinates, vehicle: _vehicle, expiresInMinutes, ...data } = input;
    const request = await ServiceRequestModel.create({
      ...data,
      mediaUrls,
      area,
      isEmergency,
      urgency: isEmergency ? 'URGENT' : data.urgency,
      customerId: userId,
      vehicleId: car._id,
      requestNumber: await nextNumber('AA'),
      carModelName: data.carModelName || [car.year, car.make, car.model].filter(Boolean).join(' '),
      ...(coordinates && { location: { type: 'Point', coordinates } }),
      expiresAt: await deadline(expiresInMinutes),
      statusHistory: [{ status: 'OPEN', at: new Date(), byId: userId }],
    });
    const notified = await broadcastRequest(request);
    // Staff screens show the new request at once
    emitSocketEvent('staff', 'request_updated', { requestId: String(request._id), status: request.status });
    return ApiResponse.success(
      res,
      'Your request was sent to mechanics',
      {
        ...presentRequest((await load(request._id))!, req.user!),
        eligibleMechanicsCount: notified,
        dispatchedMechanicsCount: notified,
      },
      201
    );
  }

  static async editRequest(req: AuthenticatedRequest, res: Response) {
    const input = req.body as z.infer<typeof editRequestSchema>;
    assertSchedule(input.scheduledDate);
    if (input.attachmentIds) await assertOwnFiles(input.attachmentIds, req.user!.id, 'REQUEST');
    const request = await ServiceRequestModel.findOneAndUpdate(
      { _id: req.params.id, customerId: req.user!.id, status: 'OPEN' },
      input,
      { new: true, runValidators: true }
    ).populate(REQUEST_POPULATE);
    if (!request) throw new HttpError(409, 'The request cannot be changed after the first offer. You can cancel it and send a new one.');
    booking.announce(request);
    booking.announceToMechanics(request._id, request.status);
    return ApiResponse.success(res, 'Request changed', presentRequest(request, req.user!));
  }

  /** Changes the price, gives mechanics more time, or opens an expired request again. */
  static async updateOffer(req: AuthenticatedRequest, res: Response) {
    const { offeredBudget, expiresInMinutes } = req.body as z.infer<typeof offerSchema>;
    const userId = req.user!.id;
    const before = await ServiceRequestModel.findOne({ _id: req.params.id, customerId: userId });
    if (!before || !['OPEN', 'BIDDING', 'EXPIRED'].includes(before.status)) {
      throw new HttpError(409, 'This request is no longer open');
    }
    const reopen = before.status === 'EXPIRED';
    if (before.scheduledDate && before.scheduledDate < new Date()) {
      throw new HttpError(409, 'The planned time has passed. Please send a new request.');
    }
    const request = await ServiceRequestModel.findOneAndUpdate(
      { _id: before._id, status: before.status },
      {
        ...(offeredBudget && { offeredBudget }),
        expiresAt: await deadline(expiresInMinutes),
        ...(reopen && { status: 'OPEN', $push: { statusHistory: { status: 'OPEN', at: new Date(), byId: userId } } }),
      },
      { new: true }
    );
    if (!request) throw new HttpError(409, 'The request was changed at the same time. Please refresh it.');
    const eligibleMechanicsCount = await broadcastRequest(request);
    booking.announce(request);
    return ApiResponse.success(res, 'Sent to mechanics again', {
      ...presentRequest((await load(request._id))!, req.user!),
      eligibleMechanicsCount,
    });
  }

  /** Sends the same request again after a cancelled booking. The old one stays in the history. */
  static async repost(req: AuthenticatedRequest, res: Response) {
    const old = await ServiceRequestModel.findOne({
      _id: req.params.id,
      customerId: req.user!.id,
      status: { $in: ['CANCELLED', 'EXPIRED'] },
    }).lean();
    if (!old) throw new HttpError(409, 'Only cancelled or expired requests can be sent again');
    const car = await VehicleModel.exists({ _id: old.vehicleId, isDeleted: { $ne: true } });
    if (!car) throw new HttpError(409, 'This car is no longer in your garage');
    await findCategory(old.serviceCategory);
    const request = await ServiceRequestModel.create({
      customerId: old.customerId, vehicleId: old.vehicleId, serviceCategory: old.serviceCategory,
      carModelName: old.carModelName, description: old.description, location: old.location, address: old.address,
      area: old.area, landmark: old.landmark, contactPhone: old.contactPhone, carStarts: old.carStarts,
      canDrive: old.canDrive, problemStarted: old.problemStarted, urgency: old.urgency, attachmentIds: old.attachmentIds, mediaUrls: old.mediaUrls,
      offeredBudget: old.offeredBudget, isEmergency: old.isEmergency,
      scheduledDate: old.scheduledDate && old.scheduledDate > new Date() ? old.scheduledDate : undefined,
      requestNumber: await nextNumber('AA'),
      expiresAt: await deadline(req.body.expiresInMinutes),
      statusHistory: [{ status: 'OPEN', at: new Date(), byId: req.user!.id }],
    });
    await broadcastRequest(request);
    return ApiResponse.success(res, 'Your request was sent again', presentRequest((await load(request._id))!, req.user!), 201);
  }

  static async getNearbyMechanics(req: AuthenticatedRequest, res: Response) {
    const [lng, lat] = [Number(req.query.lng), Number(req.query.lat)];
    const hasPosition = !!req.query.lng && !!req.query.lat && coordinatesSchema.safeParse([lng, lat]).success;
    const radiusKm = Math.min(Number(req.query.radiusKm) || 25, 100);
    const specialization = typeof req.query.specialization === 'string' ? req.query.specialization.slice(0, 60) : '';
    const mechanics = await UserModel.find({
      role: 'MECHANIC',
      isApproved: true,
      isAvailable: true,
      accountStatus: 'ACTIVE',
      ...(specialization && {
        specializations: { $regex: specialization.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' },
      }),
      ...(hasPosition && { location: { $geoWithin: { $centerSphere: [[lng, lat], radiusKm / 6371] } } }),
    })
      .select(`${PUBLIC_MECHANIC_FIELDS} location`)
      .sort({ avgRating: -1 })
      .limit(20);
    return ApiResponse.success(res, 'Available mechanics', {
      mechanics: mechanics.map((mechanic) => {
        const { location, ...json } = mechanic.toJSON() as any;
        const distanceKm =
          hasPosition && location?.coordinates?.length === 2 ? haversineDistanceKm([lng, lat], location.coordinates) : undefined;
        return { ...json, distanceKm };
      }),
      searchRadiusKm: hasPosition ? radiusKm : null,
      expanded: false,
    });
  }

  static async listRequests(req: AuthenticatedRequest, res: Response) {
    const user = req.user!;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const status = REQUEST_STATUSES.find((value) => value === req.query.status);

    if (user.role === 'MECHANIC') {
      const mechanic = await UserModel.findById(user.id).select(MATCH_FIELDS).lean();
      if (!mechanic?.isApproved) throw new HttpError(403, 'Mechanic account is pending admin approval');
      const [open, mine] = await Promise.all([
        mechanic.isAvailable && (!status || status === 'OPEN' || status === 'BIDDING')
          ? ServiceRequestModel.find({
              status: status || { $in: ['OPEN', 'BIDDING'] },
              declinedByMechanicIds: { $ne: user.id },
              $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
            })
              .populate(REQUEST_POPULATE)
              .sort({ isEmergency: -1, createdAt: -1 })
              .limit(300)
          : [],
        ServiceRequestModel.find({ assignedMechanicId: user.id, ...(status && { status }) })
          .populate(REQUEST_POPULATE)
          .sort({ updatedAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit),
      ]);
      const blockers = await UserModel.find({
        _id: { $in: open.map((request) => idOf(request.customerId)) },
        blockedUserIds: user.id,
      }).distinct('_id');
      const blocked = new Set(blockers.map(String));
      // Emergencies first, then urgent repairs, then the nearest, then who has waited longest
      const position = mechanic.location?.coordinates;
      const away = (request: (typeof open)[number]) =>
        position?.length === 2 && request.location?.coordinates?.length === 2
          ? haversineDistanceKm(position, request.location.coordinates)
          : Number.MAX_SAFE_INTEGER;
      const queued = PriorityQueue.take(
        open.filter((request) => !blocked.has(idOf(request.customerId)) && suits(mechanic as unknown as IUser, request)),
        (a, b) =>
          Number(b.isEmergency) - Number(a.isEmergency) ||
          Number(b.urgency === 'URGENT') - Number(a.urgency === 'URGENT') ||
          away(a) - away(b) ||
          +a.createdAt - +b.createdAt,
        limit
      );
      const all = [...queued, ...mine];
      // Mechanics see how fair the customer's price is and how other mechanics rated the customer
      const [lookup, ratings] = [priceGuideCache(), await customerRatings(all.map((request) => request.customerId))];
      const requests = await Promise.all(
        all.map((request) =>
          withInsights(presentRequest(request, user, { mechanicPosition: mechanic.location?.coordinates }), request, lookup, ratings)
        )
      );
      return ApiResponse.success(res, 'Jobs', { requests, total: requests.length });
    }

    const filter = { ...(user.role === 'CUSTOMER' && { customerId: user.id }), ...(status && { status }) };
    const [requests, total] = await Promise.all([
      ServiceRequestModel.find(filter)
        .populate(REQUEST_POPULATE)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      ServiceRequestModel.countDocuments(filter),
    ]);
    const counts = await BidModel.aggregate([
      { $match: { requestId: { $in: requests.map((request) => request._id) }, status: 'PENDING' } },
      { $group: { _id: '$requestId', count: { $sum: 1 } } },
    ]);
    const offers = new Map(counts.map((entry) => [String(entry._id), entry.count]));
    const lookup = priceGuideCache();
    return ApiResponse.success(res, 'Service requests', {
      requests: await Promise.all(
        requests.map((request) =>
          withInsights({ ...presentRequest(request, user), offersCount: offers.get(String(request._id)) || 0 }, request, lookup)
        )
      ),
      total,
    });
  }

  static async getRequest(req: AuthenticatedRequest, res: Response) {
    const user = req.user!;
    const request = await load(req.params.id).select('+startCode');
    if (!request) throw new HttpError(404, 'Request not found');
    const isCustomer = idOf(request.customerId) === user.id;
    const isAssigned = idOf(request.assignedMechanicId) === user.id;
    if (user.role !== 'ADMIN' && !isCustomer && !(user.role === 'MECHANIC' && (await mechanicCanView(user.id, request)))) {
      throw new HttpError(404, 'Request not found');
    }
    const ratings = user.role === 'CUSTOMER' ? undefined : await customerRatings([request.customerId]);
    const view = await withInsights(
      presentRequest(request, user, {
        startCode: request.startCode,
        mechanicPosition: user.role === 'MECHANIC' ? await positionOf(user.id) : undefined,
      }),
      request,
      priceGuideCache(),
      ratings
    );
    if (view.isRestricted) return ApiResponse.success(res, 'Service request', view);

    const [payment, review, offersCount] = await Promise.all([
      PaymentModel.findOne({ requestId: request._id }),
      ReviewModel.findOne({ requestId: request._id, isHidden: { $ne: true } }).select('-reportedBy -reportReason'),
      BidModel.countDocuments({ requestId: request._id, status: 'PENDING' }),
    ]);
    const paymentView = payment?.toJSON() as any;
    if (paymentView && isCustomer) {
      for (const field of ['commission', 'commissionPercent', 'mechanicNet', 'commissionSettledAt']) delete paymentView[field];
    }
    const feedbackGiven = isAssigned && !!(await ServiceRequestModel.exists({ _id: request._id, customerFeedback: { $exists: true } }));
    const { warrantyDays } = await getSettings();
    return ApiResponse.success(res, 'Service request', {
      ...view,
      assignedMechanicId: trust.withBadges(view.assignedMechanicId),
      payment: paymentView, review, offersCount, feedbackGiven, isExpired: !isOpen(request) && ['OPEN', 'BIDDING'].includes(request.status),
      warrantyUntil: trust.warrantyUntil(request, warrantyDays),
    });
  }

  /** A mechanic passes on an open request: it disappears from their list, the customer is not bothered. */
  static async declineRequest(req: AuthenticatedRequest, res: Response) {
    const userId = req.user!.id;
    if (await BidModel.exists({ requestId: req.params.id, mechanicId: userId, status: 'PENDING' })) {
      throw new HttpError(409, 'Withdraw your offer first');
    }
    const updated = await ServiceRequestModel.updateOne(
      { _id: req.params.id, status: { $in: ['OPEN', 'BIDDING'] } },
      { $addToSet: { declinedByMechanicIds: userId } }
    );
    if (!updated.matchedCount) throw new HttpError(404, 'This request is no longer open');
    return ApiResponse.success(res, 'The request is hidden from your list');
  }

  static async cancelRequest(req: AuthenticatedRequest, res: Response) {
    await booking.cancelRequest({ id: req.user!.id, as: req.user!.role }, req.params.id, req.body.reason);
    return ApiResponse.success(res, 'Cancelled');
  }

  static async updateRequestStatus(req: AuthenticatedRequest, res: Response) {
    await booking.advanceJob(req.user!.id, req.params.id, req.body.status, req.body.startCode, req.body.confirmedFault);
    return ApiResponse.success(res, 'Job updated', presentRequest((await load(req.params.id))!, req.user!));
  }

  static async renewStartCode(req: AuthenticatedRequest, res: Response) {
    return ApiResponse.success(res, 'New start code', { startCode: await booking.renewStartCode(req.user!.id, req.params.id) });
  }

  static async updateLocation(req: AuthenticatedRequest, res: Response) {
    await booking.updateLocation(req.user!.id, req.params.id, req.body.coordinates);
    return ApiResponse.success(res, 'Position updated');
  }

  static async addPhotos(req: AuthenticatedRequest, res: Response) {
    await booking.addJobPhotos(req.user!.id, req.params.id, req.body.kind, req.body.fileIds);
    return ApiResponse.success(res, 'Photos added', presentRequest((await load(req.params.id))!, req.user!));
  }

  static async askForExtra(req: AuthenticatedRequest, res: Response) {
    await booking.askForExtra(req.user!.id, req.params.id, req.body);
    return ApiResponse.success(res, 'Sent to the customer', presentRequest((await load(req.params.id))!, req.user!), 201);
  }

  static async answerExtra(req: AuthenticatedRequest, res: Response) {
    await booking.answerExtra(req.user!.id, req.params.id, req.params.revisionId, req.body.approve);
    return ApiResponse.success(res, 'Answer sent', presentRequest((await load(req.params.id))!, req.user!));
  }

  static async withdrawExtra(req: AuthenticatedRequest, res: Response) {
    await booking.withdrawExtra(req.user!.id, req.params.id, req.params.revisionId);
    return ApiResponse.success(res, 'Withdrawn', presentRequest((await load(req.params.id))!, req.user!));
  }

  static async openDispute(req: AuthenticatedRequest, res: Response) {
    const ticket = await booking.openDispute(req.user!, req.params.id, req.body);
    return ApiResponse.success(res, 'Our support team will look at this', ticket, 201);
  }

  static async rateCustomer(req: AuthenticatedRequest, res: Response) {
    const result = await ServiceRequestModel.updateOne(
      {
        _id: req.params.id,
        assignedMechanicId: req.user!.id,
        status: { $in: ['COMPLETED', 'CLOSED'] },
        customerFeedback: { $exists: false },
      },
      { customerFeedback: req.body }
    );
    if (!result.modifiedCount) throw new HttpError(409, 'You can rate a customer once, after the repair');
    return ApiResponse.success(res, 'Thank you');
  }

  static async claimWarranty(req: AuthenticatedRequest, res: Response) {
    const request = await trust.claimWarranty(req.params.id, req.user!.id, req.body.description, req.body.photoIds);
    return ApiResponse.success(res, 'Warranty claim sent to the mechanic', { warrantyClaim: request.warrantyClaim });
  }

  static async answerWarranty(req: AuthenticatedRequest, res: Response) {
    const request = await trust.answerWarranty(req.params.id, req.user!, req.body.status, req.body.note);
    return ApiResponse.success(res, 'Warranty claim updated', { warrantyClaim: request.warrantyClaim });
  }

  static async setShowcase(req: AuthenticatedRequest, res: Response) {
    return ApiResponse.success(res, 'Gallery updated', await trust.setShowcase(req.params.id, req.user!.id, req.body.show));
  }

  /** Usual prices come from paid invoices only; without enough of them there is no range. */
  static async priceGuide(req: AuthenticatedRequest, res: Response) {
    const position = [Number(req.query.lng), Number(req.query.lat)];
    const near = req.query.lng && req.query.lat && coordinatesSchema.safeParse(position).success ? position : undefined;
    const stats = priceStats(await comparablePrices(String(req.query.category || ''), near));
    return ApiResponse.success(res, 'Usual price', stats && toGuide(stats));
  }
}
