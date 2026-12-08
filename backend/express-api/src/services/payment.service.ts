import { IPayment, PaymentMethod, PaymentModel } from '../models/payment.model.js';
import { getSettings } from '../models/platformSettings.model.js';
import { ServiceRequestModel } from '../models/serviceRequest.model.js';
import { UserModel } from '../models/user.model.js';
import { HttpError } from '../utils/httpError.js';
import { inTransaction } from '../utils/transaction.js';
import { rupees } from '../utils/wording.js';
import { announce, carName } from './booking.service.js';
import { notify } from './notification.service.js';

const dataFor = (payment: IPayment) => ({ requestId: payment.requestId.toString(), paymentId: payment._id!.toString() });

async function announceFor(payment: IPayment) {
  const request = await ServiceRequestModel.findById(payment.requestId);
  if (request) announce(request);
  return request ? carName(request) : '';
}

/** Step 1 of a cash payment: the customer says that the money was handed over. */
export async function markPaid(customerId: string, paymentId: string, method: PaymentMethod): Promise<IPayment> {
  const settings = await getSettings();
  if (method !== 'CASH') throw new HttpError(503, 'This payment method is not connected yet. Please pay in cash.');
  if (!settings.cashEnabled) throw new HttpError(409, 'Cash payments are switched off');
  const current = await PaymentModel.findOne({ _id: paymentId, customerId });
  if (!current) throw new HttpError(404, 'Invoice not found');
  if (!(await ServiceRequestModel.exists({ _id: current.requestId, status: 'COMPLETED' }))) {
    throw new HttpError(409, 'This booking cannot be paid now');
  }
  const payment = await PaymentModel.findOneAndUpdate(
    { _id: paymentId, status: 'PENDING' },
    { status: 'AWAITING_MECHANIC', method, customerMarkedPaidAt: new Date() },
    { new: true }
  );
  if (!payment) throw new HttpError(409, 'This invoice was already paid');
  await announceFor(payment);
  await notify(payment.mechanicId, 'paymentSent', { price: rupees(payment.total) }, dataFor(payment));
  return payment;
}

/** Step 2: the mechanic, or finance staff after checking, confirms the money. Only now is the payment recorded. */
export async function confirmPayment(filter: { _id: string; mechanicId?: string }, byStaffId?: string): Promise<IPayment> {
  const payment = await inTransaction(async (session) => {
    const paid = await PaymentModel.findOneAndUpdate(
      { ...filter, status: byStaffId ? { $in: ['PENDING', 'AWAITING_MECHANIC'] } : 'AWAITING_MECHANIC' },
      { status: 'PAID', method: 'CASH', paidAt: new Date() },
      { new: true, session }
    );
    if (!paid) throw new HttpError(409, 'There is no payment to confirm');
    const closed = await ServiceRequestModel.updateOne(
      { _id: paid.requestId, status: 'COMPLETED' },
      {
        status: 'CLOSED',
        $push: { statusHistory: { status: 'CLOSED', at: new Date(), byId: byStaffId || paid.mechanicId } },
      },
      { session }
    );
    if (!closed.modifiedCount) throw new HttpError(409, 'Support is still looking at this booking');
    return paid;
  });
  const car = await announceFor(payment);
  const values = { price: rupees(payment.total), car };
  await notify(payment.customerId, 'paymentConfirmed', values, dataFor(payment));
  if (byStaffId) await notify(payment.mechanicId, 'paymentConfirmed', values, dataFor(payment));
  return payment;
}

export async function reportNotReceived(mechanicId: string, paymentId: string): Promise<IPayment> {
  const payment = await PaymentModel.findOneAndUpdate(
    { _id: paymentId, mechanicId, status: 'AWAITING_MECHANIC' },
    { status: 'PENDING', $unset: { method: 1, customerMarkedPaidAt: 1 } },
    { new: true }
  );
  if (!payment) throw new HttpError(409, 'There is no payment to confirm');
  await announceFor(payment);
  const mechanic = await UserModel.findById(mechanicId).select('name').lean();
  await notify(payment.customerId, 'paymentNotReceived', { name: mechanic!.name, price: rupees(payment.total) }, dataFor(payment));
  return payment;
}

/** Records money that was given back. The commission shrinks by the same share. */
export async function refundPayment(staffId: string, paymentId: string, amount: number, reason: string): Promise<IPayment> {
  const payment = await inTransaction(async (session) => {
    const current = await PaymentModel.findOne({ _id: paymentId, status: 'PAID' }).session(session);
    if (!current) throw new HttpError(409, 'Only a confirmed payment can be refunded, and only once');
    if (amount > current.total) throw new HttpError(400, `The refund cannot be more than ${rupees(current.total)}`);
    if (current.commissionSettledAt) {
      throw new HttpError(409, 'The commission of this job was already settled. Undo the settlement first.');
    }
    const commission = Math.round(current.commission * (1 - amount / current.total));
    current.set({
      status: 'REFUNDED',
      commission,
      mechanicNet: Math.max(0, current.total - current.serviceFee - amount - commission),
      refund: { amount, reason, byId: staffId, at: new Date() },
    });
    await current.save({ session });
    const closed = await ServiceRequestModel.updateOne(
      { _id: current.requestId, status: { $in: ['CLOSED', 'DISPUTED'] } },
      {
        status: 'REFUNDED',
        $unset: { statusBeforeDispute: 1 },
        $push: { statusHistory: { status: 'REFUNDED', at: new Date(), byId: staffId, note: reason } },
      },
      { session }
    );
    if (!closed.modifiedCount) throw new HttpError(409, 'This booking cannot be refunded now');
    return current;
  });
  const car = await announceFor(payment);
  await Promise.all(
    [payment.customerId, payment.mechanicId].map((id) =>
      notify(id, 'refunded', { price: rupees(amount), car }, dataFor(payment))
    )
  );
  return payment;
}

/** Start of today, this week (Monday) and this month in Pakistan, which has no summer time. */
export function periodStarts(now = new Date()) {
  const offset = 5 * 3_600_000;
  const local = new Date(now.getTime() + offset);
  const at = (day: number) => new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), day) - offset);
  return {
    today: at(local.getUTCDate()),
    week: at(local.getUTCDate() - ((local.getUTCDay() + 6) % 7)),
    month: at(1),
  };
}
