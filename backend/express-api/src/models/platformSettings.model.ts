import mongoose, { Schema, Model } from 'mongoose';

export interface IPlatformSettings {
  _id: string;
  /** Percentage of the repair price that the mechanic owes the platform. */
  commissionPercent: number;
  /** Fixed amount in PKR added to the customer's invoice. */
  serviceFee: number;
  minOfferMinutes: number;
  maxOfferMinutes: number;
  defaultRadiusKm: number;
  maxActiveJobs: number;
  /** The customer can cancel a booking until the mechanic reaches this step. */
  customerCancelUntil: 'CONFIRMED' | 'EN_ROUTE' | 'ARRIVED';
  requireEmailVerification: boolean;
  requirePhoneVerification: boolean;
  requireCertificate: boolean;
  cashEnabled: boolean;
  /** Days after a paid repair in which the customer can claim a free fix of the same fault; 0 switches it off. */
  warrantyDays: number;
  languages: string[];
  notificationTemplates: Record<string, { title?: string; body?: string }>;
  supportPhone: string;
  supportEmail: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
}

const PlatformSettingsSchema = new Schema<IPlatformSettings>(
  {
    _id: { type: String, default: 'platform' },
    commissionPercent: { type: Number, default: 10, min: 0, max: 50 },
    serviceFee: { type: Number, default: 0, min: 0, max: 10000 },
    minOfferMinutes: { type: Number, default: 5, min: 1, max: 1440 },
    maxOfferMinutes: { type: Number, default: 120, min: 5, max: 10080 },
    defaultRadiusKm: { type: Number, default: 25, min: 1, max: 200 },
    maxActiveJobs: { type: Number, default: 3, min: 1, max: 50 },
    customerCancelUntil: { type: String, enum: ['CONFIRMED', 'EN_ROUTE', 'ARRIVED'], default: 'EN_ROUTE' },
    requireEmailVerification: { type: Boolean, default: false },
    requirePhoneVerification: { type: Boolean, default: false },
    requireCertificate: { type: Boolean, default: false },
    cashEnabled: { type: Boolean, default: true },
    warrantyDays: { type: Number, default: 7, min: 0, max: 90 },
    languages: { type: [String], default: ['en', 'ur'] },
    notificationTemplates: { type: Schema.Types.Mixed, default: {} },
    supportPhone: { type: String, default: '', trim: true },
    supportEmail: { type: String, default: '', trim: true },
    maintenanceMode: { type: Boolean, default: false },
    maintenanceMessage: { type: String, default: 'AutoAssist is being updated. Please try again soon.', trim: true },
  },
  { timestamps: true, minimize: false }
);

export const PlatformSettingsModel: Model<IPlatformSettings> =
  mongoose.models.PlatformSettings ||
  mongoose.model<IPlatformSettings>('PlatformSettings', PlatformSettingsSchema);

/** The single settings document, created with the defaults the first time. */
export async function getSettings(): Promise<IPlatformSettings> {
  const settings: any = await PlatformSettingsModel.findByIdAndUpdate(
    'platform',
    {},
    { upsert: true, new: true, setDefaultsOnInsert: true }
  ).lean();
  // A setting added in a later version is missing from an older database: it takes its default
  PlatformSettingsModel.schema.eachPath((path, type: any) => {
    if (!path.includes('.') && settings[path] === undefined && type.defaultValue !== undefined) {
      settings[path] = typeof type.defaultValue === 'function' ? type.defaultValue() : type.defaultValue;
    }
  });
  return settings as IPlatformSettings;
}
