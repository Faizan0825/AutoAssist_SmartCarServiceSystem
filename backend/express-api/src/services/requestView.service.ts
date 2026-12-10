import { AuthenticatedUser, can } from '../middlewares/auth.middleware.js';
import { ACTIVE_JOB_STATUSES, IServiceRequest } from '../models/serviceRequest.model.js';
import { haversineDistanceKm, roughPosition } from '../utils/distance.js';
import { maskContacts } from '../utils/phone.js';
import { firstName } from '../utils/wording.js';
import { idOf } from './requestAccess.service.js';

export const REQUEST_POPULATE = [
  { path: 'customerId', select: 'name email phone avatarId' },
  { path: 'vehicleId', select: 'make model year licensePlate fuelType transmission mileage photoId' },
  {
    path: 'assignedMechanicId',
    select:
      'name email phone avatarId avgRating totalReviews workshopName workMode address location experienceYears completedJobs specializations verificationStatus',
  },
];

/** Contact details are shared from the booking until the job is settled. */
const CONTACT_STATUSES = [...ACTIVE_JOB_STATUSES, 'COMPLETED', 'DISPUTED'];

/** The city, when the customer gave no area: the last part of "House 12, Johar Town, Lahore". */
function areaOf(request: any): string {
  if (request.area) return request.area;
  const parts = String(request.address || '').split(',').map((part) => part.trim()).filter(Boolean);
  const last = parts.length > 1 ? parts[parts.length - 1] : '';
  return /\d/.test(last) ? '' : last;
}

/** Only these fields reach a mechanic who has not been booked. */
function forOtherMechanic(request: any, position?: number[]) {
  const fields = [
    '_id', 'requestNumber', 'serviceCategory', 'carModelName', 'status', 'offeredBudget', 'isEmergency', 'urgency',
    'carStarts', 'canDrive', 'problemStarted', 'attachmentIds', 'mediaUrls', 'scheduledDate', 'expiresAt', 'createdAt', 'updatedAt',
  ];
  const rough = request.location?.coordinates?.length === 2 ? roughPosition(request.location.coordinates) : undefined;
  const area = areaOf(request);
  const car = request.vehicleId;
  return {
    ...Object.fromEntries(fields.map((field) => [field, request[field]])),
    id: request._id,
    description: maskContacts(request.description),
    area,
    address: area,
    location: rough && { type: 'Point', coordinates: rough },
    distanceKm: rough && position ? haversineDistanceKm(position, rough) : undefined,
    customerId: { name: firstName(request.customerId?.name) },
    vehicleId: car && {
      make: car.make, model: car.model, year: car.year, fuelType: car.fuelType, transmission: car.transmission,
    },
    isRestricted: true,
  };
}

/** What one person may see of a request. The request must be populated with REQUEST_POPULATE. */
export function presentRequest(
  request: IServiceRequest,
  viewer: AuthenticatedUser,
  options: { mechanicPosition?: number[]; startCode?: string } = {}
) {
  const json = request.toJSON() as any;
  delete json.startCode;
  delete json.startCodeAttempts;
  const isCustomer = idOf(json.customerId) === viewer.id;
  const isMechanic = idOf(json.assignedMechanicId) === viewer.id;
  if (can(viewer, 'requests.read')) return json;
  if (!isCustomer && !isMechanic) return forOtherMechanic(json, options.mechanicPosition);

  const showContact = CONTACT_STATUSES.includes(json.status);
  if (isMechanic) {
    delete json.serviceFee;
    if (json.customerId) delete json.customerId.email;
    if (!showContact) {
      if (json.customerId) delete json.customerId.phone;
      delete json.contactPhone;
      delete json.location;
      json.address = areaOf(json);
      delete json.landmark;
    }
  } else {
    if (json.assignedMechanicId) {
      delete json.assignedMechanicId.email;
      if (!showContact) {
        delete json.assignedMechanicId.phone;
        delete json.assignedMechanicId.address;
        delete json.assignedMechanicId.location;
      }
    }
    if (['ASSIGNED', 'CONFIRMED', 'EN_ROUTE', 'ARRIVED'].includes(json.status)) json.startCode = options.startCode;
  }
  return json;
}
