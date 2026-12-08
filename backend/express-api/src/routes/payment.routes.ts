import { Response, Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { authorize, AuthenticatedRequest, can } from '../middlewares/auth.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import { PAYMENT_METHODS, PaymentModel } from '../models/payment.model.js';
import { confirmPayment, markPaid, periodStarts, reportNotReceived } from '../services/payment.service.js';
import { idOf } from '../services/requestAccess.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpError, route } from '../utils/httpError.js';

const router = Router();
const REQUEST = { path: 'requestId', select: 'requestNumber carModelName serviceCategory completedAt status' };
const HIDDEN_FROM_CUSTOMER = ['commission', 'commissionPercent', 'mechanicNet', 'commissionSettledAt'];

function forViewer(payment: any, isCustomer: boolean) {
  const json = payment.toJSON();
  if (isCustomer) for (const field of HIDDEN_FROM_CUSTOMER) delete json[field];
  return json;
}

router.get(
  '/my',
  authorize(['CUSTOMER']),
  route(async (req: AuthenticatedRequest, res: Response) => {
    const payments = await PaymentModel.find({ customerId: req.user!.id })
      .populate(REQUEST)
      .populate('mechanicId', 'name workshopName')
      .sort({ createdAt: -1 })
      .limit(100);
    return ApiResponse.success(res, 'Your invoices', payments.map((payment) => forViewer(payment, true)));
  })
);

router.get(
  '/earnings',
  authorize(['MECHANIC']),
  route(async (req: AuthenticatedRequest, res: Response) => {
    const mechanicId = new mongoose.Types.ObjectId(req.user!.id);
    const starts = periodStarts();
    const sumSince = async (since?: Date) => {
      const [sum] = await PaymentModel.aggregate([
        { $match: { mechanicId, status: 'PAID', ...(since && { paidAt: { $gte: since } }) } },
        {
          $group: {
            _id: null,
            jobs: { $sum: 1 },
            gross: { $sum: { $subtract: ['$total', '$serviceFee'] } },
            commission: { $sum: '$commission' },
            net: { $sum: '$mechanicNet' },
          },
        },
      ]);
      return { jobs: sum?.jobs || 0, gross: sum?.gross || 0, commission: sum?.commission || 0, net: sum?.net || 0 };
    };
    const total = async (match: Record<string, unknown>, field: string) =>
      (await PaymentModel.aggregate([{ $match: { mechanicId, ...match } }, { $group: { _id: null, sum: { $sum: field } } }]))[0]
        ?.sum || 0;
    const [today, week, month, all, pending, commissionDue, transactions] = await Promise.all([
      sumSince(starts.today),
      sumSince(starts.week),
      sumSince(starts.month),
      sumSince(),
      total({ status: { $in: ['PENDING', 'AWAITING_MECHANIC'] } }, '$total'),
      total({ status: { $in: ['PAID', 'REFUNDED'] }, commissionSettledAt: null }, '$commission'),
      PaymentModel.find({ mechanicId }).populate(REQUEST).sort({ createdAt: -1 }).limit(100),
    ]);
    return ApiResponse.success(res, 'Earnings', { today, week, month, all, pending, commissionDue, transactions });
  })
);

router.get(
  '/:id',
  route(async (req: AuthenticatedRequest, res: Response) => {
    const payment = await PaymentModel.findById(req.params.id)
      .populate(REQUEST)
      .populate('customerId', 'name')
      .populate('mechanicId', 'name workshopName');
    const isCustomer = idOf(payment?.customerId) === req.user!.id;
    const isMechanic = idOf(payment?.mechanicId) === req.user!.id;
    if (!payment || !(isCustomer || isMechanic || can(req.user, 'finance.read'))) {
      throw new HttpError(404, 'Invoice not found');
    }
    return ApiResponse.success(res, 'Invoice', forViewer(payment, isCustomer));
  })
);

router.post(
  '/:id/paid',
  authorize(['CUSTOMER']),
  validate(z.object({ method: z.enum(PAYMENT_METHODS) })),
  route(async (req: AuthenticatedRequest, res: Response) => {
    const payment = await markPaid(req.user!.id, req.params.id, req.body.method);
    return ApiResponse.success(res, 'The mechanic will confirm the payment', forViewer(payment, true));
  })
);
router.post(
  '/:id/confirm',
  authorize(['MECHANIC']),
  route(async (req: AuthenticatedRequest, res: Response) =>
    ApiResponse.success(res, 'Payment confirmed', await confirmPayment({ _id: req.params.id, mechanicId: req.user!.id }))
  )
);
router.post(
  '/:id/not-received',
  authorize(['MECHANIC']),
  route(async (req: AuthenticatedRequest, res: Response) =>
    ApiResponse.success(res, 'The customer will be told', await reportNotReceived(req.user!.id, req.params.id))
  )
);

export default router;
