import mongoose from 'mongoose';
import { AuthenticatedUser, can } from '../middlewares/auth.middleware.js';
import { getSettings } from '../models/platformSettings.model.js';
import { IServiceRequest, ServiceRequestModel } from '../models/serviceRequest.model.js';
import { IUser } from '../models/user.model.js';
import { HttpError } from '../utils/httpError.js';
import { announce, carName } from './booking.service.js';
import { assertOwnFiles } from './file.service.js';
import { notify } from './notification.service.js';
import { idOf } from './requestAccess.service.js';

/** Badges a customer sees next to a mechanic. They follow from the record and are never set by hand. */
export const BADGE_RULES = {
  /** Staff checked the CNIC and the workshop. */
  VERIFIED: (m: Partial<IUser>) => m.verificationStatus === 'VERIFIED',
  /** At least 4.5 stars from at least 5 reviews. */
  TOP_RATED: (m: Partial<IUser>) => (m.avgRating ?? 0) >= 4.5 && (m.totalReviews ?? 0) >= 5,
  /** At least 50 jobs through AutoAssist. */
  JOBS_50: (m: Partial<IUser>) => (m.completedJobs ?? 0) >= 50,
  /** At least 10 years at work. */
  EXPERIENCED: (m: Partial<IUser>) => (m.experienceYears ?? 0) >= 10,
};
export type Badge = keyof typeof BADGE_RULES;

export const mechanicBadges = (mechanic?: Partial<IUser> | null): Badge[] =>
  mechanic ? (Object.keys(BADGE_RULES) as Badge[]).filter((badge) => BADGE_RULES[badge](mechanic)) : [];

/** Adds the badges to a mechanic object inside a JSON view, if there is one. */
export function withBadges<T extends Record<string, any> | null | undefined>(mechanic: T): T {
  if (!mechanic || typeof mechanic !== 'object' || !('name' in mechanic)) return mechanic;
  return { ...mechanic, badges: mechanicBadges(mechanic as Partial<IUser>) };
}

/** The last day a warranty claim can be made, or null when there is no warranty for this request. */
export function warrantyUntil(request: Pick<IServiceRequest, 'status' | 'completedAt'>, warrantyDays: number): Date | null {
  if (!warrantyDays || !request.completedAt || !['COMPLETED', 'CLOSED'].includes(request.status)) return null;
  return new Date(request.completedAt.getTime() + warrantyDays * 86_400_000);
}

/** The customer reports that the same fault came back. Only for a paid repair within the warranty days, once. */
export async function claimWarranty(requestId: string, customerId: string, description: string, photoIds: string[]) {
  const [request, settings] = await Promise.all([ServiceRequestModel.findById(requestId), getSettings()]);
  if (!request || idOf(request.customerId) !== customerId) throw new HttpError(404, 'Request not found');
  if (request.status !== 'CLOSED') throw new HttpError(409, 'A warranty claim is possible after the repair is paid');
  const until = warrantyUntil(request, settings.warrantyDays);
  if (!until) throw new HttpError(409, 'This repair has no warranty');
  if (until < new Date()) throw new HttpError(409, 'The warranty for this repair has ended');
  if (request.warrantyClaim) throw new HttpError(409, 'A warranty claim was already made for this repair');
  await assertOwnFiles(photoIds, customerId, 'COMPLAINT');

  request.warrantyClaim = { description, photoIds, status: 'OPEN', createdAt: new Date() } as any;
  await request.save();
  await notify(request.assignedMechanicId, 'warrantyClaimed', { car: carName(request) }, { requestId: request.id });
  announce(request);
  return request;
}

/** The mechanic says the fault is fixed again; staff can also turn a claim down with a reason. */
export async function answerWarranty(requestId: string, user: AuthenticatedUser, status: 'FIXED' | 'REJECTED', note?: string) {
  const request = await ServiceRequestModel.findById(requestId).populate('assignedMechanicId', 'name');
  if (!request?.warrantyClaim) throw new HttpError(404, 'There is no warranty claim for this repair');
  const isMechanic = idOf(request.assignedMechanicId) === user.id;
  const isStaff = can(user, 'requests.manage');
  if (!isMechanic && !isStaff) throw new HttpError(404, 'Request not found');
  if (status === 'REJECTED' && !isStaff) throw new HttpError(403, 'Only staff can turn a warranty claim down');
  if (status === 'REJECTED' && !note?.trim()) throw new HttpError(400, 'Please give a reason');
  if (request.warrantyClaim.status !== 'OPEN') throw new HttpError(409, 'This warranty claim is already settled');

  request.warrantyClaim.status = status;
  request.warrantyClaim.resolvedAt = new Date();
  if (note) request.warrantyClaim.note = note;
  request.markModified('warrantyClaim');
  await request.save();
  const mechanicName = (request.assignedMechanicId as unknown as IUser)?.name ?? '';
  if (status === 'FIXED') {
    await notify(request.customerId, 'warrantyFixed', { name: mechanicName, car: carName(request) }, { requestId: request.id });
  } else {
    await notify(request.customerId, 'warrantyRejected', { reason: note }, { requestId: request.id });
  }
  announce({ ...request.toObject(), assignedMechanicId: idOf(request.assignedMechanicId) } as any);
  return request;
}

/** The mechanic shows a finished job with before and after photos on their profile, or hides it again. */
export async function setShowcase(requestId: string, mechanicId: string, show: boolean) {
  const request = await ServiceRequestModel.findOne({ _id: requestId, assignedMechanicId: mechanicId });
  if (!request) throw new HttpError(404, 'Request not found');
  if (show && (!['COMPLETED', 'CLOSED'].includes(request.status) || !request.beforePhotoIds.length || !request.afterPhotoIds.length)) {
    throw new HttpError(409, 'Only a finished job with before and after photos can be shown');
  }
  request.showcase = show;
  await request.save();
  return { showcase: show };
}

/** A mechanic's shown jobs, newest first: the first before and after photo of each. */
export async function gallery(mechanicId: string | mongoose.Types.ObjectId, limit = 6) {
  const jobs = await ServiceRequestModel.find({ assignedMechanicId: mechanicId, showcase: true })
    .select('serviceCategory carModelName beforePhotoIds afterPhotoIds completedAt')
    .sort({ completedAt: -1 })
    .limit(limit)
    .lean();
  return jobs
    .filter((job) => job.beforePhotoIds?.length && job.afterPhotoIds?.length)
    .map((job) => ({
      category: job.serviceCategory,
      car: job.carModelName,
      before: job.beforePhotoIds[0],
      after: job.afterPhotoIds[0],
      completedAt: job.completedAt,
    }));
}
