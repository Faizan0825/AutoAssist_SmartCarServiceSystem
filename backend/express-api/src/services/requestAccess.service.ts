import mongoose from 'mongoose';
import { BidModel } from '../models/bid.model.js';
import { IServiceRequest } from '../models/serviceRequest.model.js';
import { IUser, UserModel } from '../models/user.model.js';
import { haversineDistanceKm } from '../utils/distance.js';

export const idOf = (value: any): string => String(value?._id ?? value ?? '');

const hasPosition = (location?: { coordinates?: number[] }) => location?.coordinates?.length === 2;

export const isOpen = (request: Pick<IServiceRequest, 'status' | 'expiresAt'>): boolean =>
  ['OPEN', 'BIDDING'].includes(request.status) && (!request.expiresAt || request.expiresAt > new Date());

export function distanceBetween(
  request: Pick<IServiceRequest, 'location'>,
  mechanic: Pick<IUser, 'location'>
): number | undefined {
  return hasPosition(request.location) && hasPosition(mechanic.location)
    ? haversineDistanceKm(request.location!.coordinates, mechanic.location!.coordinates)
    : undefined;
}

type Matchable = Pick<
  IUser,
  '_id' | 'location' | 'serviceRadiusKm' | 'serviceCategories' | 'isApproved' | 'accountStatus' | 'blockedUserIds'
>;
export const MATCH_FIELDS =
  'name location serviceRadiusKm serviceCategories isApproved isAvailable accountStatus blockedUserIds activeJobs';

/** Whether a request suits a mechanic: approved, right kind of work and close enough for both of them. */
export function suits(mechanic: Matchable, request: IServiceRequest, radiusKm = request.maxRadiusKm ?? 25): boolean {
  if (!mechanic.isApproved || mechanic.accountStatus !== 'ACTIVE') return false;
  if (mechanic.blockedUserIds?.some((id) => id.toString() === idOf(request.customerId))) return false;
  const categories = mechanic.serviceCategories || [];
  if (categories.length && request.serviceCategory !== 'OTHER' && !categories.includes(request.serviceCategory)) {
    return false;
  }
  // Requests from the website can be without a position; nothing can be said about the distance then
  if (!hasPosition(request.location)) return true;
  const distance = distanceBetween(request, mechanic);
  return distance !== undefined && distance <= Math.min(radiusKm, mechanic.serviceRadiusKm ?? 25);
}

/** Mechanics see matching open requests, their own jobs, and requests they once sent an offer for. */
export async function mechanicCanView(mechanicId: string, request: IServiceRequest): Promise<boolean> {
  if (idOf(request.assignedMechanicId) === mechanicId) return true;
  if (await BidModel.exists({ requestId: request._id, mechanicId })) return true;
  if (!isOpen(request)) return false;
  const [mechanic, customerBlocks] = await Promise.all([
    UserModel.findById(mechanicId).select(MATCH_FIELDS).lean(),
    UserModel.exists({ _id: idOf(request.customerId), blockedUserIds: new mongoose.Types.ObjectId(mechanicId) }),
  ]);
  return !!mechanic && !customerBlocks && suits(mechanic as unknown as IUser, request);
}
