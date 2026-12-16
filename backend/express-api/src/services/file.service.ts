import mongoose from 'mongoose';
import { AuthenticatedUser, can } from '../middlewares/auth.middleware.js';
import { ChatMessageModel } from '../models/chatMessage.model.js';
import { ServiceRequestModel } from '../models/serviceRequest.model.js';
import { FilePurpose, IStoredFile, StoredFileModel } from '../models/storedFile.model.js';
import { VehicleModel } from '../models/vehicle.model.js';
import { HttpError } from '../utils/httpError.js';
import { cleanJpeg, cleanPng, cleanVideo } from '../utils/imageMetadata.js';
import { audit } from './audit.service.js';
import { mechanicCanView } from './requestAccess.service.js';

const MB = 1024 * 1024;
export const MAX_IMAGE_BYTES = 5 * MB;
// One MongoDB document holds at most 16 MB
export const MAX_FILE_BYTES = 14 * MB;

const VIDEO_PURPOSES: FilePurpose[] = ['REQUEST', 'JOB', 'COMPLAINT'];
const PDF_PURPOSES: FilePurpose[] = ['IDENTITY', 'COMPLAINT'];

/** Goes by the file's content, not by what the sender calls it. */
function detectType(data: Buffer): string | null {
  if (data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (data.toString('latin1', 0, 5) === '%PDF-') return 'application/pdf';
  if (data.toString('latin1', 4, 8) === 'ftyp') {
    const brand = data.toString('latin1', 8, 12);
    if (brand === 'qt  ') return 'video/quicktime';
    if (/^(isom|iso\d|mp4\d|avc1|M4V |3gp\d|MSNV)$/.test(brand)) return 'video/mp4';
  }
  return null;
}

export function inspectFile(data: Buffer, purpose: FilePurpose): { contentType: string; data: Buffer } {
  const contentType = detectType(data);
  const allowed =
    contentType?.startsWith('image/') ||
    (contentType?.startsWith('video/') && VIDEO_PURPOSES.includes(purpose)) ||
    (contentType === 'application/pdf' && PDF_PURPOSES.includes(purpose));
  if (!contentType || !allowed) {
    throw new HttpError(
      415,
      VIDEO_PURPOSES.includes(purpose)
        ? 'Please choose a JPG or PNG photo, or an MP4 video'
        : PDF_PURPOSES.includes(purpose)
          ? 'Please choose a JPG or PNG photo, or a PDF'
          : 'Please choose a JPG or PNG photo'
    );
  }
  if (contentType.startsWith('image/') && data.length > MAX_IMAGE_BYTES) {
    throw new HttpError(413, 'The photo is too large. The limit is 5 MB.');
  }
  try {
    if (contentType === 'image/jpeg') return { contentType, data: cleanJpeg(data) };
    if (contentType === 'image/png') return { contentType, data: cleanPng(data) };
  } catch {
    throw new HttpError(415, 'This photo is damaged');
  }
  return { contentType, data: contentType.startsWith('video/') ? cleanVideo(data) : data };
}

export async function storeFile(ownerId: string, purpose: FilePurpose, raw: Buffer): Promise<IStoredFile> {
  const { contentType, data } = inspectFile(raw, purpose);
  return StoredFileModel.create({ ownerId, purpose, contentType, data, size: data.length });
}

/** People can only attach files that they uploaded themselves for this use. */
export async function assertOwnFiles(ids: string[] | undefined, ownerId: string, purpose: FilePurpose): Promise<void> {
  if (!ids?.length) return;
  const unique = [...new Set(ids.map(String))];
  const count = await StoredFileModel.countDocuments({ _id: { $in: unique }, ownerId, purpose });
  if (count !== unique.length) throw new HttpError(400, 'A photo could not be found. Please add it again.');
}

async function mayOpen(file: IStoredFile, user: AuthenticatedUser): Promise<boolean> {
  // Photos of parts for sale are meant to be seen
  if (file.purpose === 'AVATAR' || file.purpose === 'CATEGORY' || file.purpose === 'PART') return true;
  if (file.purpose === 'IDENTITY') return file.ownerId.toString() === user.id || can(user, 'mechanics.verify');
  if (file.ownerId.toString() === user.id) return true;

  const id = file._id as mongoose.Types.ObjectId;
  switch (file.purpose) {
    case 'REQUEST': {
      if (can(user, 'requests.read')) return true;
      if (user.role !== 'MECHANIC') return false;
      const request = await ServiceRequestModel.findOne({ attachmentIds: id });
      return !!request && mechanicCanView(user.id, request);
    }
    case 'JOB':
      return (
        can(user, 'requests.read') ||
        !!(await ServiceRequestModel.exists({
          $and: [
            { $or: [{ customerId: user.id }, { assignedMechanicId: user.id }] },
            { $or: [{ beforePhotoIds: id }, { afterPhotoIds: id }, { 'priceRevisions.photoIds': id }] },
          ],
        })) ||
        // The mechanic chose to show this job's before and after photos on their profile
        !!(await ServiceRequestModel.exists({ showcase: true, $or: [{ beforePhotoIds: id }, { afterPhotoIds: id }] }))
      );
    case 'VEHICLE': {
      if (can(user, 'customers.read')) return true;
      const vehicle = await VehicleModel.findOne({ photoId: id }).select('_id').lean();
      return !!vehicle && !!(await ServiceRequestModel.exists({ vehicleId: vehicle._id, assignedMechanicId: user.id }));
    }
    case 'CHAT':
      return (
        can(user, 'tickets.manage') ||
        !!(await ChatMessageModel.exists({ fileId: id, $or: [{ senderId: user.id }, { receiverId: user.id }] }))
      );
    case 'COMPLAINT':
      return (
        can(user, 'tickets.read') ||
        can(user, 'requests.read') ||
        // Photos of a warranty claim, for the mechanic who has to fix it again
        !!(await ServiceRequestModel.exists({ 'warrantyClaim.photoIds': id, assignedMechanicId: user.id }))
      );
    default:
      return false;
  }
}

export async function openFile(id: string, user: AuthenticatedUser): Promise<IStoredFile> {
  const file = mongoose.isValidObjectId(id) ? await StoredFileModel.findById(id).select('+data') : null;
  // The same answer in both cases, so nobody can find out which files exist
  if (!file || !(await mayOpen(file, user))) throw new HttpError(404, 'File not found');
  if (file.purpose === 'IDENTITY' && file.ownerId.toString() !== user.id) {
    await audit(user, {
      action: 'IDENTITY_DOCUMENT_VIEWED',
      targetType: 'User',
      targetId: file.ownerId.toString(),
      details: `File ${file._id}`,
    });
  }
  return file;
}
