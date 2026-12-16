import { Response, Request, Router } from 'express';
import { ENV } from '../config/environment.js';
import { getSettings } from '../models/platformSettings.model.js';
import { ServiceAreaModel } from '../models/serviceArea.model.js';
import { ServiceCategoryModel } from '../models/serviceCategory.model.js';
import { delivery } from '../services/delivery.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { route } from '../utils/httpError.js';

const router = Router();

/** Everything the apps need to know before somebody signs in. */
router.get(
  '/',
  route(async (_req: Request, res: Response) => {
    const [settings, categories, areas] = await Promise.all([
      getSettings(),
      ServiceCategoryModel.find({ isActive: true }).sort({ sortOrder: 1 }),
      ServiceAreaModel.find({ isActive: true }).select('city zone center coverageKm emergencyEnabled').sort({ city: 1 }),
    ]);
    return ApiResponse.success(res, 'Configuration', {
      categories,
      areas,
      serviceFee: settings.serviceFee,
      commissionPercent: settings.commissionPercent,
      minOfferMinutes: settings.minOfferMinutes,
      maxOfferMinutes: settings.maxOfferMinutes,
      customerCancelUntil: settings.customerCancelUntil,
      warrantyDays: settings.warrantyDays,
      requireEmailVerification: settings.requireEmailVerification,
      requirePhoneVerification: settings.requirePhoneVerification,
      requireCertificate: settings.requireCertificate,
      languages: settings.languages,
      supportPhone: settings.supportPhone,
      supportEmail: settings.supportEmail,
      maintenanceMode: settings.maintenanceMode,
      maintenanceMessage: settings.maintenanceMessage,
      googleClientId: ENV.GOOGLE_CLIENT_IDS[0] || null,
      emailCodes: delivery.emailReady || ENV.NODE_ENV !== 'production',
      smsCodes: delivery.smsReady || ENV.NODE_ENV !== 'production',
      // Easypaisa and JazzCash stay off until a merchant account exists and its integration is built
      paymentMethods: [
        { key: 'CASH', available: settings.cashEnabled },
        { key: 'EASYPAISA', available: false },
        { key: 'JAZZCASH', available: false },
      ],
    });
  })
);

export default router;
