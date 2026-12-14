import { z } from 'zod';
import { getSettings } from '../models/platformSettings.model.js';
import { ServiceCategoryModel } from '../models/serviceCategory.model.js';
import { StoredFileModel } from '../models/storedFile.model.js';
import { IUser, UserModel } from '../models/user.model.js';
import { OPTIONAL_NOTIFICATIONS } from '../models/notification.model.js';
import { HttpError } from '../utils/httpError.js';
import { phoneSchema } from '../utils/phone.js';
import { assertPhoneFree } from './auth.service.js';
import { assertOwnFiles } from './file.service.js';

export const coordinatesSchema = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]);
export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

/** What customers may see about a mechanic before booking. */
export const PUBLIC_MECHANIC_FIELDS =
  'name avatarId bio specializations serviceCategories workshopName workMode avgRating totalReviews experienceYears completedJobs isAvailable isApproved verificationStatus createdAt';

const mechanicFields = {
  bio: z.string().trim().max(500),
  specializations: z.array(z.string().trim().min(1).max(60)).max(20),
  serviceCategories: z.array(z.string()).max(50),
  workshopName: z.string().trim().max(100),
  experienceYears: z.coerce.number().int().min(0, 'Enter your years of experience').max(70),
  serviceRadiusKm: z.coerce.number().int().min(1).max(100),
  workMode: z.enum(['MOBILE', 'WORKSHOP', 'BOTH']),
  coordinates: coordinatesSchema,
};

export const profileSchema = z
  .object({
    name: z.string().trim().min(2, 'Enter your name').max(80),
    phone: phoneSchema,
    address: z.string().trim().max(250),
    avatarId: objectId.nullable(),
    language: z.enum(['en', 'ur']),
    mutedNotifications: z.array(z.enum(OPTIONAL_NOTIFICATIONS as [string, ...string[]])),
    savedAddresses: z
      .array(
        z.object({
          label: z.string().trim().min(1).max(40),
          address: z.string().trim().min(3).max(250),
          area: z.string().trim().max(120).default(''),
          coordinates: coordinatesSchema.optional(),
        })
      )
      .max(10),
    ...mechanicFields,
  })
  .partial();

const CNIC = z
  .string()
  .transform((value) => value.replace(/\D/g, ''))
  .refine((digits) => digits.length === 13, 'Enter the 13 digits of your CNIC')
  .transform((digits) => `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`);

export const verificationSchema = z
  .object({
    ...mechanicFields,
    bio: mechanicFields.bio.default(''),
    specializations: mechanicFields.specializations.default([]),
    workshopName: mechanicFields.workshopName.default(''),
    serviceCategories: mechanicFields.serviceCategories.min(1, 'Choose at least one kind of repair'),
    address: z.string().trim().min(5, 'Enter your address').max(250),
    cnic: CNIC,
    certificateNumber: z.string().trim().max(60).optional(),
    avatarId: objectId,
    documents: z
      .array(z.object({ kind: z.enum(['CNIC_FRONT', 'CNIC_BACK', 'WORKSHOP_PHOTO', 'CNIC_SELFIE', 'CERTIFICATE', 'OTHER']), fileId: objectId }))
      .max(12),
  })
  .superRefine((data, ctx) => {
    if (data.workMode !== 'MOBILE' && !data.workshopName) {
      ctx.addIssue({ code: 'custom', message: 'Enter the name of your workshop' });
    }
    for (const [kind, label] of [['CNIC_FRONT', 'front'], ['CNIC_BACK', 'back']] as const) {
      if (!data.documents.some((d) => d.kind === kind)) {
        ctx.addIssue({ code: 'custom', message: `Add a photo of the ${label} of your CNIC` });
      }
    }
    if (!data.documents.some((d) => d.kind === 'WORKSHOP_PHOTO')) {
      ctx.addIssue({ code: 'custom', message: 'Add at least one photo of your workshop' });
    }
    if (!data.documents.some((d) => d.kind === 'CNIC_SELFIE')) {
      ctx.addIssue({ code: 'custom', message: 'Add a photo of yourself in front of your workshop, holding your CNIC' });
    }
  });

async function assertCategories(keys?: string[]) {
  if (keys?.length && (await ServiceCategoryModel.countDocuments({ key: { $in: keys } })) !== new Set(keys).size) {
    throw new HttpError(400, 'Please choose the kinds of repair again');
  }
}

const toLocation = (coordinates: [number, number]) => ({ type: 'Point' as const, coordinates });

export async function updateProfile(user: { id: string; role: string }, input: z.infer<typeof profileSchema>) {
  const { coordinates, ...data } = input;
  const updates: Record<string, unknown> = { ...data };
  if (user.role !== 'MECHANIC') for (const field of Object.keys(mechanicFields)) delete updates[field];
  else if (coordinates) updates.location = toLocation(coordinates);

  if (data.phone) {
    const current = await UserModel.findById(user.id).select('phone').lean();
    if (current!.phone !== data.phone) {
      await assertPhoneFree(data.phone, user.id);
      updates.phoneVerified = false;
    }
  }
  if (data.avatarId) await assertOwnFiles([data.avatarId], user.id, 'AVATAR');
  await assertCategories(data.serviceCategories);

  const { avatarId, ...rest } = updates;
  return UserModel.findByIdAndUpdate(
    user.id,
    avatarId === null ? { ...rest, $unset: { avatarId: 1 } } : updates,
    { new: true, runValidators: true }
  );
}

export async function submitVerification(userId: string, input: z.infer<typeof verificationSchema>): Promise<IUser> {
  const user = (await UserModel.findById(userId))!;
  if (user.verificationStatus === 'VERIFIED') {
    throw new HttpError(409, 'You are already approved. Contact support to change your identity details.');
  }
  const settings = await getSettings();
  if (settings.requireCertificate && !input.documents.some((d) => d.kind === 'CERTIFICATE')) {
    throw new HttpError(400, 'Add a photo of your certificate');
  }
  if (await UserModel.exists({ cnic: input.cnic, _id: { $ne: userId }, accountStatus: { $ne: 'DELETED' } })) {
    throw new HttpError(409, 'Another account already uses this CNIC');
  }
  await assertOwnFiles([input.avatarId], userId, 'AVATAR');
  const documentIds = input.documents.map((d) => d.fileId);
  await assertOwnFiles(documentIds, userId, 'IDENTITY');
  await assertCategories(input.serviceCategories);

  const { coordinates, ...data } = input;
  user.set({ ...data, location: toLocation(coordinates), verificationStatus: 'PENDING', isApproved: false });
  user.verificationNote = undefined;
  await user.save();
  // Identity documents are not kept longer than needed
  await StoredFileModel.deleteMany({ ownerId: userId, purpose: 'IDENTITY', _id: { $nin: documentIds } });
  return user;
}

/** Applies the platform's rules before somebody sends a request or an offer. */
export async function assertContactVerified(userId: string): Promise<void> {
  const settings = await getSettings();
  if (!settings.requireEmailVerification && !settings.requirePhoneVerification) return;
  const user = await UserModel.findById(userId).select('emailVerified phoneVerified').lean();
  if (settings.requirePhoneVerification && !user?.phoneVerified) {
    throw new HttpError(403, 'Please confirm your mobile number first');
  }
  if (settings.requireEmailVerification && !user?.emailVerified) {
    throw new HttpError(403, 'Please confirm your email address first');
  }
}
