import { BidModel } from '../models/bid.model.js';
import { ComplaintModel } from '../models/complaint.model.js';
import { PaymentModel } from '../models/payment.model.js';
import { ACTIVE_JOB_STATUSES, ServiceRequestModel } from '../models/serviceRequest.model.js';
import { UserModel } from '../models/user.model.js';

export interface Range {
  from: Date;
  to: Date;
}
const TIMEZONE = 'Asia/Karachi';

/** Counts per day, week or month, depending on how long the period is. */
function series(model: any, range: Range, dateField: string, match: object, values: Record<string, object>) {
  const days = (range.to.getTime() - range.from.getTime()) / 86_400_000;
  const format = days <= 45 ? '%Y-%m-%d' : days <= 200 ? '%G-W%V' : '%Y-%m';
  return model
    .aggregate([
      { $match: { ...match, [dateField]: { $gte: range.from, $lte: range.to } } },
      {
        $group: {
          _id: { $dateToString: { date: `$${dateField}`, format, timezone: TIMEZONE } },
          ...values,
        },
      },
      { $sort: { _id: 1 } },
    ])
    .then((rows: any[]) => rows.map(({ _id, ...rest }) => ({ period: _id, ...rest })));
}

const count = { $sum: 1 };
const countIf = (field: string, value: string) => ({ $sum: { $cond: [{ $eq: [field, value] }, 1, 0] } });

/** Numbers for the first page. "Now" figures ignore the period; everything else counts inside it. */
export async function overview(range: Range, withFinance: boolean) {
  const during = { createdAt: { $gte: range.from, $lte: range.to } };
  const people = { accountStatus: { $ne: 'DELETED' } };
  const [
    customers, mechanics, verifiedMechanics, pendingMechanics, onlineMechanics, openRequests, ongoingJobs, disputedJobs,
    openTickets, requests, bids, bookings, completedJobs, cancelledJobs, expiredRequests,
  ] = await Promise.all([
    UserModel.countDocuments({ ...people, role: 'CUSTOMER' }),
    UserModel.countDocuments({ ...people, role: 'MECHANIC' }),
    UserModel.countDocuments({ ...people, role: 'MECHANIC', isApproved: true }),
    UserModel.countDocuments({ ...people, role: 'MECHANIC', verificationStatus: 'PENDING' }),
    UserModel.countDocuments({ role: 'MECHANIC', isApproved: true, isAvailable: true, accountStatus: 'ACTIVE' }),
    ServiceRequestModel.countDocuments({ status: { $in: ['OPEN', 'BIDDING'] } }),
    ServiceRequestModel.countDocuments({ status: { $in: ACTIVE_JOB_STATUSES } }),
    ServiceRequestModel.countDocuments({ status: 'DISPUTED' }),
    ComplaintModel.countDocuments({ status: { $in: ['OPEN', 'IN_REVIEW'] } }),
    ServiceRequestModel.countDocuments(during),
    BidModel.countDocuments(during),
    ServiceRequestModel.countDocuments({ bookedAt: during.createdAt }),
    ServiceRequestModel.countDocuments({ completedAt: during.createdAt }),
    ServiceRequestModel.countDocuments({ ...during, status: 'CANCELLED' }),
    ServiceRequestModel.countDocuments({ ...during, status: 'EXPIRED' }),
  ]);

  const [requestTrend, outcomeTrend, growth, categories, areas] = await Promise.all([
    series(ServiceRequestModel, range, 'createdAt', {}, { requests: count }),
    series(ServiceRequestModel, range, 'updatedAt', { status: { $in: ['COMPLETED', 'CLOSED', 'CANCELLED'] } }, {
      completed: { $sum: { $cond: [{ $eq: ['$status', 'CANCELLED'] }, 0, 1] } },
      cancelled: countIf('$status', 'CANCELLED'),
    }),
    series(UserModel, range, 'createdAt', { role: { $in: ['CUSTOMER', 'MECHANIC'] } }, {
      customers: countIf('$role', 'CUSTOMER'),
      mechanics: countIf('$role', 'MECHANIC'),
    }),
    ServiceRequestModel.aggregate([
      { $match: during },
      { $group: { _id: '$serviceCategory', requests: count } },
      { $sort: { requests: -1 } },
      { $limit: 12 },
    ]),
    ServiceRequestModel.aggregate([
      { $match: { ...during, area: { $nin: [null, ''] } } },
      { $group: { _id: '$area', requests: count } },
      { $sort: { requests: -1 } },
      { $limit: 12 },
    ]),
  ]);

  return {
    now: {
      customers, mechanics, verifiedMechanics, pendingMechanics, onlineMechanics, openRequests, ongoingJobs,
      disputedJobs, openTickets,
    },
    period: { requests, bids, bookings, completedJobs, cancelledJobs, expiredRequests },
    charts: { requestTrend, outcomeTrend, growth, categories, areas },
    ...(withFinance && { finance: await financeSummary(range) }),
  };
}

export async function financeSummary(range: Range) {
  const during = { $gte: range.from, $lte: range.to };
  const sum = async (match: object) => {
    const [row] = await PaymentModel.aggregate([
      { $match: match },
      {
        $group: {
          _id: null, payments: count, gross: { $sum: '$total' }, commission: { $sum: '$commission' },
          fees: { $sum: '$serviceFee' }, net: { $sum: '$mechanicNet' }, refunds: { $sum: '$refund.amount' },
        },
      },
    ]);
    return { payments: 0, gross: 0, commission: 0, fees: 0, net: 0, refunds: 0, ...row, _id: undefined };
  };
  const [paid, outstanding, commissionDue, trend] = await Promise.all([
    sum({ status: { $in: ['PAID', 'REFUNDED'] }, paidAt: during }),
    sum({ status: { $in: ['PENDING', 'AWAITING_MECHANIC'] } }),
    sum({ status: { $in: ['PAID', 'REFUNDED'] }, commissionSettledAt: null }),
    series(PaymentModel, range, 'paidAt', { status: { $in: ['PAID', 'REFUNDED'] } }, {
      gross: { $sum: '$total' },
      revenue: { $sum: { $add: ['$commission', '$serviceFee'] } },
    }),
  ]);
  return {
    payments: paid.payments,
    gross: paid.gross,
    refunds: paid.refunds,
    revenue: paid.commission + paid.fees,
    mechanicNet: paid.net,
    outstandingCount: outstanding.payments,
    outstanding: outstanding.gross,
    commissionDue: commissionDue.commission + commissionDue.fees,
    trend,
  };
}

/** Patterns worth a look; they are hints for staff and change nothing by themselves. */
export async function suspiciousOffers() {
  const since = new Date(Date.now() - 30 * 86_400_000);
  const [pairs, withdrawals, extras] = await Promise.all([
    ServiceRequestModel.aggregate([
      { $match: { bookedAt: { $gte: since } } },
      { $group: { _id: { customer: '$customerId', mechanic: '$assignedMechanicId' }, bookings: count } },
      { $match: { bookings: { $gte: 5 } } },
      { $sort: { bookings: -1 } },
      { $limit: 20 },
    ]),
    BidModel.aggregate([
      { $match: { updatedAt: { $gte: since } } },
      { $group: { _id: '$mechanicId', offers: count, withdrawn: countIf('$status', 'WITHDRAWN') } },
      { $match: { withdrawn: { $gte: 5 }, $expr: { $gte: ['$withdrawn', { $multiply: ['$offers', 0.4] }] } } },
      { $limit: 20 },
    ]),
    ServiceRequestModel.aggregate([
      {
        $match: {
          completedAt: { $gte: since },
          originalPrice: { $gt: 0 },
          $expr: { $gte: ['$agreedPrice', { $multiply: ['$originalPrice', 1.5] }] },
        },
      },
      { $project: { requestNumber: 1, originalPrice: 1, agreedPrice: 1, assignedMechanicId: 1 } },
      { $limit: 20 },
    ]),
  ]);
  const ids = [
    ...pairs.flatMap((row) => [row._id.customer, row._id.mechanic]),
    ...withdrawals.map((row) => row._id),
    ...extras.map((row) => row.assignedMechanicId),
  ];
  const names = new Map(
    (await UserModel.find({ _id: { $in: ids } }).select('name').lean()).map((user) => [user._id.toString(), user.name])
  );
  const name = (id: unknown) => names.get(String(id)) || '';
  return [
    ...pairs.map((row) => ({
      kind: 'SAME_PAIR', userId: row._id.mechanic,
      text: `${name(row._id.customer)} booked ${name(row._id.mechanic)} ${row.bookings} times in 30 days`,
    })),
    ...withdrawals.map((row) => ({
      kind: 'WITHDRAWALS', userId: row._id, text: `${name(row._id)} withdrew ${row.withdrawn} of ${row.offers} offers in 30 days`,
    })),
    ...extras.map((row) => ({
      kind: 'PRICE_RISE', requestId: row._id,
      text: `${row.requestNumber}: the price rose from Rs. ${row.originalPrice} to Rs. ${row.agreedPrice} (${name(row.assignedMechanicId)})`,
    })),
  ];
}
