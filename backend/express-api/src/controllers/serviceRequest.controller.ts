import { Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { AuthenticatedRequest } from '../middlewares/auth.middleware.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { IServiceRequest, ServiceRequestModel } from '../models/serviceRequest.model.js';
import { VehicleModel } from '../models/vehicle.model.js';
import { UserModel } from '../models/user.model.js';
import { NotificationService, emitSocketEvent } from '../services/notification.service.js';
import { RecommendationService } from '../services/recommendation.service.js';
import { categoryName, rupees } from '../utils/wording.js';

const EXPANDING_RADII_KM = [5, 15, 30, 50];

async function findNearbyMechanicsWithExpansion(params: {
  lng: number;
  lat: number;
  initialRadiusKm?: number;
  specialization?: string;
}) {
  const radii = params.initialRadiusKm
    ? [params.initialRadiusKm, ...EXPANDING_RADII_KM.filter((r) => r > params.initialRadiusKm!)]
    : EXPANDING_RADII_KM;

  for (let i = 0; i < radii.length; i++) {
    const radiusKm = radii[i];
    const query: any = {
      role: 'MECHANIC',
      isApproved: true,
      isAvailable: true,
      location: {
        $near: {
          $geometry: { type: 'Point', coordinates: [params.lng, params.lat] },
          $maxDistance: radiusKm * 1000,
        },
      },
    };
    if (params.specialization) {
      query.specializations = { $regex: new RegExp(params.specialization, 'i') };
    }

    const mechanics = await UserModel.find(query)
      .select('name phone address avgRating totalReviews specializations location isAvailable')
      .limit(20);

    if (mechanics.length > 0) {
      return { mechanics, searchRadiusKm: radiusKm, expanded: i > 0 };
    }
  }

  return { mechanics: [], searchRadiusKm: radii[radii.length - 1], expanded: true };
}

const newVehicleSchema = z.object({
  make: z.string().trim().min(1),
  model: z.string().trim().min(1),
  year: z.coerce.number().int().min(1950).max(2030),
  licensePlate: z.string().trim().min(2),
  mileage: z.coerce.number().nonnegative().default(0),
  fuelType: z.enum(['PETROL', 'DIESEL', 'ELECTRIC', 'HYBRID']).default('PETROL'),
});

/** Uses a car from the customer's garage, or saves the car details typed into the request form. */
async function resolveVehicle(userId: string, vehicleId?: string, details?: unknown) {
  if (vehicleId) {
    const owned = await VehicleModel.findOne({ _id: vehicleId, userId });
    if (!owned) throw new Error('Selected car was not found in your garage');
    return owned;
  }

  const parsed = newVehicleSchema.safeParse(details);
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map((i) => i.path.join('.')).filter(Boolean))];
    throw new Error(`Please provide valid car details${fields.length ? `: ${fields.join(', ')}` : ''}`);
  }

  const licensePlate = parsed.data.licensePlate.toUpperCase();
  const existing = await VehicleModel.findOne({ userId, licensePlate });
  return existing || VehicleModel.create({ ...parsed.data, licensePlate, userId });
}

function parseOffer(value: unknown): number {
  const offer = Number(value);
  if (!Number.isFinite(offer) || offer <= 0) throw new Error('Offered price must be greater than zero');
  return offer;
}

function biddingDeadline(minutes: unknown): Date {
  const clamped = Math.min(Math.max(Number(minutes) || 15, 5), 120);
  return new Date(Date.now() + clamped * 60 * 1000);
}

/** Sends an open request to every eligible mechanic so that several can bid on it. */
async function broadcastToMechanics(request: IServiceRequest): Promise<number> {
  const coordinates = request.location?.coordinates;
  const hasLocation = coordinates?.length === 2;
  const eligible = await RecommendationService.filterEligibleMechanics({
    serviceCategory: request.serviceCategory,
    coordinates: hasLocation ? coordinates : undefined,
    maxRadiusKm: request.maxRadiusKm,
  });

  // Only a signal: mechanics load the details through the API, which checks their approval
  emitSocketEvent('mechanics_pool', 'new_bidding_request', { requestId: request._id.toString() });

  await Promise.all(
    eligible.slice(0, 15).map(({ mechanic, distanceKm }) => {
      const details = [
        request.carModelName,
        categoryName(request.serviceCategory),
        hasLocation && mechanic.location?.coordinates?.length === 2 ? `${distanceKm} km away` : undefined,
        request.offeredBudget ? `Customer offers ${rupees(request.offeredBudget)}` : undefined,
      ];
      return NotificationService.sendToUser({
        userId: mechanic._id.toString(),
        title: request.isEmergency ? 'Emergency: car needs help' : 'New repair job',
        body: details.filter(Boolean).join(' · '),
        type: request.isEmergency ? 'EMERGENCY_DISPATCH' : 'GENERAL',
        data: { requestId: request._id.toString(), isEmergency: request.isEmergency },
      });
    })
  );

  return eligible.length;
}

/** Tells the customer's open page and the mechanics' request list to reload. */
function emitRequestUpdated(requestId: string, status: string) {
  emitSocketEvent(`request_${requestId}`, 'request_updated', { requestId, status });
  emitSocketEvent('mechanics_pool', 'request_updated', { requestId, status });
}

export class ServiceRequestController {
  static async createRequest(req: AuthenticatedRequest, res: Response) {
    try {
      const {
        vehicleId,
        vehicle,
        serviceCategory,
        carModelName,
        contactPhone,
        carStarts,
        description,
        address,
        coordinates,
        diagnosisId,
        isEmergency,
        offeredBudget,
        mediaUrls,
        expiresInMinutes = 15,
        maxRadiusKm = 25,
      } = req.body;

      if (!serviceCategory || !description?.trim()) {
        return ApiResponse.error(res, 'Please select a problem type and describe the issue', 400);
      }
      const budget =
        offeredBudget !== undefined && offeredBudget !== '' ? parseOffer(offeredBudget) : undefined;
      const car = await resolveVehicle(req.user!.id, vehicleId, vehicle);

      const requestData: any = {
        customerId: new mongoose.Types.ObjectId(req.user!.id),
        vehicleId: car._id,
        serviceCategory,
        carModelName: carModelName?.trim() || `${car.year} ${car.make} ${car.model}`,
        description,
        address,
        contactPhone: contactPhone?.trim() || undefined,
        carStarts: carStarts || undefined,
        offeredBudget: budget,
        isEmergency: !!isEmergency,
        status: 'OPEN',
        maxRadiusKm: Number(maxRadiusKm) || 25,
        expiresAt: biddingDeadline(expiresInMinutes),
      };

      if (Array.isArray(mediaUrls) && mediaUrls.length > 0) {
        requestData.mediaUrls = mediaUrls.slice(0, 5);
      }
      if (diagnosisId) requestData.diagnosisId = new mongoose.Types.ObjectId(diagnosisId);
      if (coordinates && Array.isArray(coordinates) && coordinates.length === 2) {
        requestData.location = { type: 'Point', coordinates };
      }

      const request = await ServiceRequestModel.create(requestData);

      const eligibleCount = await broadcastToMechanics(request);

      const populated = await ServiceRequestModel.findById(request._id)
        .populate('customerId', 'name phone')
        .populate('vehicleId', 'make model year licensePlate fuelType');

      return ApiResponse.success(
        res,
        'Service request created & broadcast to nearby mechanics',
        {
          ...(populated?.toJSON() || request.toJSON()),
          eligibleMechanicsCount: eligibleCount,
          dispatchedMechanicsCount: eligibleCount,
        },
        201
      );
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }

  static async updateOffer(req: AuthenticatedRequest, res: Response) {
    try {
      const request = await ServiceRequestModel.findOneAndUpdate(
        { _id: req.params.id, customerId: req.user!.id, status: { $in: ['OPEN', 'BIDDING'] } },
        {
          offeredBudget: parseOffer(req.body.offeredBudget),
          expiresAt: biddingDeadline(req.body.expiresInMinutes),
        },
        { new: true }
      );
      if (!request) return ApiResponse.error(res, 'This request is no longer open for bidding', 400);

      const eligibleMechanicsCount = await broadcastToMechanics(request);
      return ApiResponse.success(res, 'Offer updated and sent to mechanics again', {
        ...request.toJSON(),
        eligibleMechanicsCount,
      });
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }

  static async getNearbyMechanics(req: AuthenticatedRequest, res: Response) {
    try {
      const { lng, lat, radiusKm, specialization } = req.query as Record<string, string>;
      if (!lng || !lat) {
        // Fallback: return approved & available mechanics sorted by rating when coordinates aren't provided
        const filter: any = { role: 'MECHANIC', isApproved: true, isAvailable: true };
        if (specialization) filter.specializations = { $regex: new RegExp(specialization, 'i') };
        const mechanics = await UserModel.find(filter)
          .select('name phone address avgRating totalReviews specializations location isAvailable')
          .sort({ avgRating: -1 })
          .limit(20);
        return ApiResponse.success(res, 'Available approved mechanics', {
          mechanics,
          searchRadiusKm: null,
          expanded: false,
        });
      }

      const result = await findNearbyMechanicsWithExpansion({
        lng: parseFloat(lng),
        lat: parseFloat(lat),
        initialRadiusKm: radiusKm ? parseFloat(radiusKm) : undefined,
        specialization,
      });

      return ApiResponse.success(res, 'Nearby mechanics found', result);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }

  static async listRequests(req: AuthenticatedRequest, res: Response) {
    try {
      const { status, page = '1', limit = '20' } = req.query as Record<string, string>;
      const filter: any = {};

      if (req.user!.role === 'CUSTOMER') {
        filter.customerId = new mongoose.Types.ObjectId(req.user!.id);
      } else if (req.user!.role === 'MECHANIC') {
        const mechanic = await UserModel.findById(req.user!.id).select('isApproved');
        if (!mechanic?.isApproved) {
          return ApiResponse.error(res, 'Mechanic account is pending admin approval', 403);
        }
        if (!status) {
          filter.$or = [
            {
              status: { $in: ['OPEN', 'BIDDING'] },
              // Bids on expired requests are refused, so don't offer them
              $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
            },
            { assignedMechanicId: new mongoose.Types.ObjectId(req.user!.id) },
          ];
        }
      }

      if (status) filter.status = status;

      const skip = (parseInt(page) - 1) * parseInt(limit);
      const requests = await ServiceRequestModel.find(filter)
        .populate('customerId', 'name email phone')
        .populate('vehicleId', 'make model year licensePlate fuelType mileage')
        .populate('assignedMechanicId', 'name phone avgRating totalReviews workshopName address')
        .sort({ isEmergency: -1, createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit));

      const total = await ServiceRequestModel.countDocuments(filter);
      return ApiResponse.success(res, 'Service requests', { requests, total });
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  static async getRequest(req: AuthenticatedRequest, res: Response) {
    try {
      const request = await ServiceRequestModel.findById(req.params.id)
        .populate('customerId', 'name email phone')
        .populate('vehicleId', 'make model year licensePlate fuelType mileage')
        .populate(
          'assignedMechanicId',
          'name email phone avgRating totalReviews workshopName experienceYears completedJobs specializations'
        )
        .populate('diagnosisId');

      if (!request) return ApiResponse.error(res, 'Request not found', 404);

      if (
        req.user!.role === 'CUSTOMER' &&
        request.customerId._id.toString() !== req.user!.id
      ) {
        return ApiResponse.error(res, 'Access denied', 403);
      }

      return ApiResponse.success(res, 'Service request', request);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  static async cancelRequest(req: AuthenticatedRequest, res: Response) {
    try {
      const request = await ServiceRequestModel.findById(req.params.id);
      if (!request) return ApiResponse.error(res, 'Request not found', 404);

      if (request.customerId.toString() !== req.user!.id && req.user!.role !== 'ADMIN') {
        return ApiResponse.error(res, 'Access denied', 403);
      }

      if (!['OPEN', 'BIDDING'].includes(request.status)) {
        return ApiResponse.error(res, `Cannot cancel a request with status: ${request.status}`, 400);
      }

      request.status = 'CANCELLED';
      await request.save();
      emitRequestUpdated(request._id.toString(), request.status);
      return ApiResponse.success(res, 'Request cancelled');
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 500);
    }
  }

  static async updateRequestStatus(req: AuthenticatedRequest, res: Response) {
    try {
      const { status, finalCost } = req.body;
      const request = await ServiceRequestModel.findById(req.params.id);
      if (!request) return ApiResponse.error(res, 'Request not found', 404);

      if (
        req.user!.role === 'MECHANIC' &&
        request.assignedMechanicId?.toString() !== req.user!.id
      ) {
        return ApiResponse.error(res, 'Only the assigned mechanic can update status', 403);
      }

      const justCompleted = status === 'COMPLETED' && request.status !== 'COMPLETED';
      request.status = status;
      if (finalCost !== undefined) request.finalCost = finalCost;
      await request.save();
      if (justCompleted && request.assignedMechanicId) {
        await UserModel.findByIdAndUpdate(request.assignedMechanicId, { $inc: { completedJobs: 1 } });
      }
      emitRequestUpdated(request._id.toString(), request.status);

      await NotificationService.sendToUser({
        userId: request.customerId.toString(),
        ...(status === 'IN_PROGRESS'
          ? { title: 'Repair started', body: `The mechanic has started work on your ${request.carModelName || 'car'}.` }
          : status === 'COMPLETED'
            ? { title: 'Repair finished', body: `Your ${request.carModelName || 'car'} is ready. Please rate the mechanic.` }
            : { title: 'Your request was updated', body: `${categoryName(request.serviceCategory)}: ${status.replace(/_/g, ' ').toLowerCase()}` }),
        type: 'STATUS_UPDATED',
        data: { requestId: request._id.toString(), status },
      });

      return ApiResponse.success(res, 'Request status updated', request);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }

  static async acceptRequestByMechanic(req: AuthenticatedRequest, res: Response) {
    try {
      const mechanic = await UserModel.findById(req.user!.id);
      if (!mechanic?.isApproved) {
        return ApiResponse.error(res, 'Your mechanic account must be approved before accepting jobs', 403);
      }

      const request = await ServiceRequestModel.findById(req.params.id);
      if (!request) return ApiResponse.error(res, 'Request not found', 404);
      if (!['OPEN', 'BIDDING'].includes(request.status)) {
        return ApiResponse.error(res, `Request is already ${request.status}`, 400);
      }

      request.status = 'ASSIGNED';
      request.assignedMechanicId = new mongoose.Types.ObjectId(req.user!.id);
      await request.save();
      emitRequestUpdated(request._id.toString(), request.status);

      await NotificationService.sendToUser({
        userId: request.customerId.toString(),
        title: 'A mechanic accepted your request',
        body: `${mechanic.name} accepted your request: ${categoryName(request.serviceCategory)}.`,
        type: 'BID_ACCEPTED',
        data: { requestId: request._id.toString() },
      });

      return ApiResponse.success(res, 'Service request accepted', request);
    } catch (error: any) {
      return ApiResponse.error(res, error.message, 400);
    }
  }
}
