import { BidModel } from '../models/bid.model.js';
import { IServiceRequest, ServiceRequestModel } from '../models/serviceRequest.model.js';
import { UserModel } from '../models/user.model.js';
import { HttpError } from '../utils/httpError.js';
import { isOpen } from './requestAccess.service.js';

const DAYS_AFTER_JOB = 7;

export interface Conversation {
  id: string;
  request: IServiceRequest;
  otherId: string;
  /** Photos, positions and phone numbers are allowed only after booking. */
  isBooked: boolean;
  canWrite: boolean;
}

/**
 * A conversation belongs to one request and one mechanic: req_<request>_<mechanic>. It exists for the customer of
 * the request and for a mechanic who sent an offer or was booked, and for nobody else.
 */
export async function openConversation(id: string, userId: string): Promise<Conversation> {
  const match = /^req_([a-f\d]{24})_([a-f\d]{24})$/.exec(id);
  const request = match && (await ServiceRequestModel.findById(match[1]));
  const mechanicId = match?.[2];
  const customerId = request?.customerId.toString();
  if (!request || !mechanicId || !customerId || ![customerId, mechanicId].includes(userId)) {
    throw new HttpError(404, 'Conversation not found');
  }
  const isBooked = request.assignedMechanicId?.toString() === mechanicId;
  const bid = await BidModel.findOne({ requestId: request._id, mechanicId }).select('status').lean();
  if (!bid && !isBooked) throw new HttpError(404, 'Conversation not found');

  const otherId = userId === customerId ? mechanicId : customerId;
  const blocked = await UserModel.exists({
    $or: [
      { _id: userId, blockedUserIds: otherId },
      { _id: otherId, blockedUserIds: userId },
    ],
  });
  const isFinished = ['CLOSED', 'CANCELLED', 'REFUNDED'].includes(request.status);
  const recent = Date.now() - request.updatedAt.getTime() < DAYS_AFTER_JOB * 86_400_000;
  const canWrite = !blocked && (isBooked ? !isFinished || recent : isOpen(request) && bid?.status === 'PENDING');
  return { id, request, otherId, isBooked, canWrite };
}
