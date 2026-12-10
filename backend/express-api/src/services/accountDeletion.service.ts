import { BidModel } from '../models/bid.model.js';
import { ChatMessageModel } from '../models/chatMessage.model.js';
import { NotificationModel } from '../models/notification.model.js';
import { OtpModel } from '../models/otp.model.js';
import { PartOrderModel } from '../models/partOrder.model.js';
import { SparePartModel } from '../models/sparePart.model.js';
import { ServiceRequestModel } from '../models/serviceRequest.model.js';
import { StoredFileModel } from '../models/storedFile.model.js';
import { UserModel } from '../models/user.model.js';
import { VehicleModel } from '../models/vehicle.model.js';
import { HttpError } from '../utils/httpError.js';
import { endSessions } from './auth.service.js';

/**
 * Removes the personal data of somebody who asked for it. Bookings and invoices stay for the accounts, without a
 * name, address or phone number.
 */
export async function deleteAccount(userId: string): Promise<void> {
  const user = await UserModel.findById(userId);
  if (!user || user.accountStatus === 'DELETED') throw new HttpError(404, 'Account not found');
  if (!user.deletionRequestedAt) throw new HttpError(409, 'This person has not asked for the deletion');
  const busy = await ServiceRequestModel.exists({
    $or: [{ customerId: userId }, { assignedMechanicId: userId }],
    status: { $nin: ['CLOSED', 'CANCELLED', 'EXPIRED', 'REFUNDED'] },
  });
  if (busy) throw new HttpError(409, 'This person still has an open request or booking');

  await endSessions(userId);
  await Promise.all([
    StoredFileModel.deleteMany({ ownerId: userId }),
    NotificationModel.deleteMany({ userId }),
    OtpModel.deleteMany({ userId }),
    SparePartModel.updateMany({ sellerId: userId }, { isAvailable: false }),
    PartOrderModel.updateMany({ $or: [{ buyerId: userId }, { sellerId: userId }], status: 'REQUESTED' }, { status: 'CANCELLED' }),
    ChatMessageModel.updateMany({ senderId: userId }, { text: '[deleted]', $unset: { fileId: 1, coordinates: 1 } }),
    BidModel.updateMany({ mechanicId: userId }, { $unset: { note: 1 } }),
    VehicleModel.updateMany({ userId }, { licensePlate: 'DELETED', isDeleted: true, $unset: { vin: 1, photoId: 1 } }),
    ServiceRequestModel.updateMany(
      { customerId: userId },
      {
        $unset: { address: 1, landmark: 1, contactPhone: 1, location: 1 },
        attachmentIds: [],
        mediaUrls: [],
        description: '[deleted]',
      }
    ),
  ]);
  await UserModel.collection.replaceOne(
    { _id: user._id },
    {
      name: 'Deleted account',
      email: `deleted-${userId}@invalid`,
      phone: 'deleted',
      role: user.role,
      accountStatus: 'DELETED',
      isApproved: false,
      isAvailable: false,
      phoneVerified: false,
      createdAt: user.createdAt,
      updatedAt: new Date(),
    } as any
  );
}
