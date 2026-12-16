import { Router } from 'express';
import { z } from 'zod';
import { AdminController as C, areaSchema, categorySchema, reason, settingsSchema } from '../controllers/admin.controller.js';
import { authenticate, authorize, requirePermission as need } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { ADMIN_ROLES } from '../models/user.model.js';
import { objectId } from '../services/profile.service.js';
import { route } from '../utils/httpError.js';
import { phoneSchema } from '../utils/phone.js';

const router = Router();
router.use(authenticate, authorize(['ADMIN']));

router.get('/me', route(C.me));
router.get('/search', route(C.search));
router.get('/overview', need('overview.read'), route(C.overview));
router.get('/analytics', need('overview.read'), route(C.analytics));
router.get('/export/:kind', route(C.exportTable)); // the permission depends on the table

router.get('/customers', need('customers.read'), route(C.listPeople('CUSTOMER')));
router.get('/mechanics', need('mechanics.read'), route(C.listPeople('MECHANIC')));
router.get('/people/:id', route(C.person)); // the permission depends on the kind of account
router.patch(
  '/people/:id/suspension',
  need('customers.manage'),
  validate(z.object({ suspended: z.boolean(), reason })),
  route(C.setSuspension)
);
router.delete('/people/:id', need('customers.manage'), route(C.deletePerson));
router.patch(
  '/mechanics/:id/verification',
  need('mechanics.verify'),
  validate(z.object({ decision: z.enum(['APPROVE', 'REJECT', 'REQUEST_DOCUMENTS']), reason: reason.optional() })),
  route(C.decideVerification)
);

router.get('/live', need('requests.read'), route(C.live));
router.get('/suspicious', need('requests.read'), route(C.suspicious));
router.get('/requests', need('requests.read'), route(C.listRequests));
router.get('/requests/:id', need('requests.read'), route(C.request));
router.get('/warranty-claims', need('requests.read'), route(C.warrantyClaims));
router.post('/requests/:id/cancel', need('requests.manage'), validate(z.object({ reason })), route(C.cancelRequest));
router.post(
  '/requests/:id/dispute',
  need('requests.manage'),
  validate(z.object({ outcome: z.enum(['CONTINUE', 'CANCEL']), reason })),
  route(C.resolveDispute)
);

router.get('/payments', need('finance.read'), route(C.listPayments));
router.post('/payments/:id/confirm', need('finance.manage'), validate(z.object({ reason })), route(C.confirmPayment));
router.post(
  '/payments/:id/refund',
  need('finance.manage'),
  validate(z.object({ amount: z.number().int().min(1), reason })),
  route(C.refund)
);
router.post(
  '/payments/settlement',
  need('finance.manage'),
  validate(z.object({ ids: z.array(objectId).min(1).max(200), settled: z.boolean() })),
  route(C.settleCommission)
);

router.get('/tickets', need('tickets.read'), route(C.listTickets));
router.get('/tickets/officers', need('tickets.read'), route(C.listOfficers));
router.get('/tickets/:id', need('tickets.read'), route(C.ticket));
router.patch(
  '/tickets/:id',
  need('tickets.manage'),
  validate(
    z.object({
      status: z.enum(['OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED']).optional(),
      priority: z.enum(['LOW', 'NORMAL', 'HIGH']).optional(),
      assignedTo: objectId.nullable().optional(),
      answer: z.string().trim().min(3).max(2000).optional(),
      note: z.string().trim().min(1).max(2000).optional(),
    })
  ),
  route(C.updateTicket)
);

router.get('/reviews', need('reviews.manage'), route(C.listReviews));
router.patch('/reviews/:id', need('reviews.manage'), validate(z.object({ isHidden: z.boolean(), reason })), route(C.moderateReview));

router.get('/categories', need('catalog.manage'), route(C.listCategories));
router.post('/categories', need('catalog.manage'), validate(categorySchema), route(C.saveCategory));
router.patch('/categories/:id', need('catalog.manage'), validate(categorySchema.omit({ key: true }).partial()), route(C.saveCategory));
router.get('/areas', need('catalog.manage'), route(C.listAreas));
router.post('/areas', need('catalog.manage'), validate(areaSchema), route(C.saveArea));
router.put('/areas/:id', need('catalog.manage'), validate(areaSchema), route(C.saveArea));

router.get('/settings', need('settings.manage'), route(C.settings));
router.patch('/settings', need('settings.manage'), validate(settingsSchema), route(C.updateSettings));
router.post(
  '/announcements',
  need('settings.manage'),
  validate(
    z.object({
      title: z.string().trim().min(3).max(80),
      body: z.string().trim().min(3).max(500),
      audience: z.enum(['ALL', 'CUSTOMER', 'MECHANIC']),
    })
  ),
  route(C.announce)
);

router.get('/staff', need('staff.manage'), route(C.listStaff));
router.post(
  '/staff',
  need('staff.manage'),
  validate(
    z.object({
      name: z.string().trim().min(2).max(80),
      email: z.string().trim().toLowerCase().email('Enter a valid email address'),
      phone: phoneSchema,
      adminRole: z.enum(ADMIN_ROLES),
      password: z.string().min(12, 'Please choose a password with at least 12 characters').max(72),
    })
  ),
  route(C.createStaff)
);
router.patch(
  '/staff/:id',
  need('staff.manage'),
  validate(z.object({ adminRole: z.enum(ADMIN_ROLES).optional(), active: z.boolean().optional() })),
  route(C.updateStaff)
);

router.get('/logs', need('audit.read'), route(C.listLogs));
router.get('/logs/verify', need('audit.read'), route(C.verifyLogs));

export default router;
